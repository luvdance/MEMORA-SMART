// Talks to the formatting engine in its Web Worker.
//
// As soon as a file is open, every change to the profile or to a
// paragraph's role re-runs the engine (debounced), so the preview always
// shows the document as it will be downloaded.
//
// Text and arrangement changes (from the assistant) are applied by the
// engine and saved as a new version; undo, redo and the history menu move
// between versions. Everything is kept on this device (workspaceStore).

import { useCallback, useEffect, useRef, useState } from "react";
import { loadWorkspace, saveFile, clearWorkspace, pushVersion, moveTo, saveOverrides as storeOverrides } from "./workspaceStore.js";

const DEBOUNCE_MS = 220;

/**
 * onRestore(overrides, profile) is called when a version is opened from
 * storage (after a reload, undo, redo or a pick from the history); profile
 * is set when the move crosses an assistant change to the rules.
 */
export default function useFormatter(profile, overrides, { onRestore } = {}) {
  const restoreRef = useRef(onRestore);
  useEffect(() => {
    restoreRef.current = onRestore;
  }, [onRestore]);
  const workerRef = useRef(null);
  const seqRef = useRef(0);
  const reqRef = useRef(0);
  const pending = useRef(new Map());
  const [file, setFile] = useState(null); // { name, size }
  const [status, setStatus] = useState("idle"); // idle | reading | formatting | ready | error
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);
  const [opened, setOpened] = useState(false);
  const [docVersion, setDocVersion] = useState(0); // bumps when the source changes in the worker
  const [history, setHistory] = useState({ history: [], pos: 0, savedAt: null });
  const [busy, setBusy] = useState(false); // applying an edit or moving between versions

  /** Send a request that expects one answer (texts, edit, save). */
  const request = useCallback((msg, transfer) => {
    const seq = `r${++reqRef.current}`;
    return new Promise((resolve, reject) => {
      pending.current.set(seq, { resolve, reject });
      workerRef.current.postMessage({ ...msg, seq }, transfer || []);
    });
  }, []);

  const openBytes = useCallback((bytes, name) => {
    setOpened(false);
    setStatus((s) => (s === "idle" ? "reading" : s));
    const copy = bytes.slice(0);
    workerRef.current.postMessage({ type: "open", buffer: copy, name }, [copy]);
  }, []);

  useEffect(() => {
    const worker = new Worker(new URL("../engine/worker.js", import.meta.url), { type: "module" });
    workerRef.current = worker;
    worker.onmessage = (e) => {
      const msg = e.data;
      if (msg.type === "opened") {
        setOpened(true);
        setDocVersion((v) => v + 1);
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
      const waiter = pending.current.get(msg.seq);
      if (waiter) {
        pending.current.delete(msg.seq);
        if (msg.type === "error") waiter.reject(new Error(msg.message));
        else waiter.resolve(msg);
        return;
      }
      if (msg.type === "error") {
        setError(msg.message);
        setStatus("error");
      }
    };
    worker.onerror = (e) => {
      setError(e.message || "The formatter stopped unexpectedly. Reload the page and try again.");
      setStatus("error");
    };
    // Reopen the project kept from the last visit, with its corrections.
    let cancelled = false;
    loadWorkspace().then(async (saved) => {
      if (cancelled || !saved?.bytes || workerRef.current !== worker) return;
      restoreRef.current?.(saved.overrides || {});
      setFile({ name: saved.name, size: saved.size, restored: true });
      setStatus("reading");
      // A project kept before versions existed starts its history now.
      const h = saved.legacy ? await saveFile(saved.name, saved.size, saved.bytes.slice(0)) : saved;
      if (h) setHistory({ history: h.history, pos: h.pos, savedAt: h.savedAt });
      const copy = saved.bytes.slice(0);
      worker.postMessage({ type: "open", buffer: copy, name: saved.name }, [copy]);
    });
    return () => {
      cancelled = true;
      worker.terminate();
    };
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
    saveFile(f.name, f.size, buffer.slice(0)).then((h) => h && setHistory(h));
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
  }, [opened, profile, overrides, docVersion]);

  // Role corrections are saved with the version on screen.
  const firstSave = useRef(true);
  useEffect(() => {
    if (firstSave.current) {
      firstSave.current = false;
      return;
    }
    if (!file) return;
    storeOverrides(overrides).then((at) => at && setHistory((h) => ({ ...h, savedAt: at })));
  }, [overrides, file]);

  const save = useCallback(async () => {
    const msg = await request({ type: "save" });
    // The save used up the worker's last run; the next change re-runs it.
    return msg.bytes;
  }, [request]);

  /** Full text of some blocks, for the assistant. */
  const getTexts = useCallback(async (ids) => (await request({ type: "texts", ids })).blocks, [request]);

  /**
   * Apply operations through the engine and save the result as a new
   * version, so undo takes it back. settings ({ before, after } profiles)
   * records a change to the rules made with it. Returns { results, changed }.
   */
  const applyEdits = useCallback(
    async (ops, label, settings = null) => {
      setBusy(true);
      try {
        const msg = ops.length ? await request({ type: "edit", ops, profile, overrides }) : { bytes: null, overrides, results: [] };
        const anyOk = msg.results.some((r) => r.ok);
        if (msg.bytes || anyOk || settings) {
          const h = await pushVersion(label || "Edited", msg.bytes ? msg.bytes.buffer.slice(0) : null, msg.overrides, settings);
          if (h) setHistory(h);
        }
        if (msg.bytes) setDocVersion((v) => v + 1);
        restoreRef.current?.(msg.overrides);
        return { results: msg.results, changed: !!msg.bytes };
      } finally {
        setBusy(false);
      }
    },
    [request, profile, overrides],
  );

  const goTo = useCallback(
    async (pos) => {
      if (busy || pos === history.pos || pos < 0 || pos >= history.history.length) return;
      setBusy(true);
      try {
        const v = await moveTo(pos);
        if (!v) return;
        setHistory({ history: v.history, pos: v.pos, savedAt: v.savedAt });
        restoreRef.current?.(v.overrides, v.profile);
        openBytes(v.bytes, file?.name);
      } finally {
        setBusy(false);
      }
    },
    [busy, history, openBytes, file],
  );

  const undo = useCallback(() => goTo(history.pos - 1), [goTo, history.pos]);
  const redo = useCallback(() => goTo(history.pos + 1), [goTo, history.pos]);

  const reset = useCallback(() => {
    clearWorkspace();
    setFile(null);
    setResult(null);
    setOpened(false);
    setError(null);
    setStatus("idle");
    setHistory({ history: [], pos: 0, savedAt: null });
  }, []);

  return {
    file,
    status,
    result,
    error,
    openFile,
    save,
    reset,
    getTexts,
    applyEdits,
    history,
    busy,
    undo,
    redo,
    goTo,
    canUndo: history.pos > 0 && !busy,
    canRedo: history.pos < history.history.length - 1 && !busy,
  };
}
