// Talks to the formatting engine in its Web Worker.
//
// As soon as a file is open, every change to the profile or to a
// paragraph's role re-runs the engine (debounced), so the preview always
// shows the document as it will be downloaded.

import { useCallback, useEffect, useRef, useState } from "react";

const DEBOUNCE_MS = 220;

export default function useFormatter(profile, overrides) {
  const workerRef = useRef(null);
  const seqRef = useRef(0);
  const pending = useRef(new Map());
  const [file, setFile] = useState(null); // { name, size }
  const [status, setStatus] = useState("idle"); // idle | reading | formatting | ready | error
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);
  const [opened, setOpened] = useState(false);

  useEffect(() => {
    const worker = new Worker(new URL("../engine/worker.js", import.meta.url), { type: "module" });
    workerRef.current = worker;
    worker.onmessage = (e) => {
      const msg = e.data;
      if (msg.type === "opened") {
        setOpened(true);
        return;
      }
      if (msg.type === "formatted") {
        // Ignore answers to settings that have since changed.
        if (msg.seq !== seqRef.current) return;
        setResult(msg);
        setStatus("ready");
        setError(null);
        return;
      }
      if (msg.type === "saved" || msg.type === "error") {
        const waiter = pending.current.get(msg.seq);
        if (waiter) {
          pending.current.delete(msg.seq);
          if (msg.type === "saved") waiter.resolve(msg.bytes);
          else waiter.reject(new Error(msg.message));
          return;
        }
        if (msg.type === "error") {
          setError(msg.message);
          setStatus("error");
        }
      }
    };
    worker.onerror = (e) => {
      setError(e.message || "The formatter stopped unexpectedly. Reload the page and try again.");
      setStatus("error");
    };
    return () => worker.terminate();
  }, []);

  const openFile = useCallback(async (f) => {
    if (!f) return;
    if (!/\.docx$/i.test(f.name)) {
      setError(/\.doc$/i.test(f.name)
        ? "This is an older Word file (.doc). Open it in Word, choose Save As, and pick Word Document (.docx)."
        : /\.pdf$/i.test(f.name)
          ? "PDF files cannot be reformatted. Upload the Word (.docx) version of your project."
          : "Please choose a Word document (.docx).");
      setStatus("error");
      return;
    }
    setError(null);
    setResult(null);
    setOpened(false);
    setFile({ name: f.name, size: f.size });
    setStatus("reading");
    const buffer = await f.arrayBuffer();
    workerRef.current.postMessage({ type: "open", buffer, name: f.name }, [buffer]);
  }, []);

  // Re-format whenever the document, the profile or the roles change.
  useEffect(() => {
    if (!opened) return undefined;
    const seq = ++seqRef.current;
    setStatus((s) => (s === "reading" ? s : "formatting"));
    const t = setTimeout(() => {
      workerRef.current.postMessage({ type: "format", seq, profile, overrides });
    }, result ? DEBOUNCE_MS : 0);
    return () => clearTimeout(t);
    // result is read only to skip the delay on the first run
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [opened, profile, overrides]);

  const save = useCallback(() => {
    const seq = ++seqRef.current;
    return new Promise((resolve, reject) => {
      pending.current.set(seq, { resolve, reject });
      workerRef.current.postMessage({ type: "save", seq });
    }).finally(() => {
      // The save used up the current run; keep the preview as it is.
      seqRef.current = seq;
    });
  }, []);

  const reset = useCallback(() => {
    setFile(null);
    setResult(null);
    setOpened(false);
    setError(null);
    setStatus("idle");
  }, []);

  return { file, status, result, error, openFile, save, reset };
}
