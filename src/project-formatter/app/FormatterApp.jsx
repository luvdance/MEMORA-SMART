// Project Formatter: upload a Word project, see it formatted, adjust the
// rules, download the Word file. The engine runs on the student's device.

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, DownloadSimple, FileArrowUp, FileDoc, X } from "@phosphor-icons/react";
import useFormatter from "./useFormatter.js";
import SettingsPanel from "./SettingsPanel.jsx";
import PagePreview from "./PagePreview.jsx";
import StructurePanel from "./StructurePanel.jsx";
import ChecksPanel from "./ChecksPanel.jsx";
import { getPreset, setPath, completeProfile } from "../engine/profiles.js";
import { saveOverrides } from "./workspaceStore.js";
import "./formatter.css";

const STORE = "pf.rules.v1";

function loadRules() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORE) || "null");
    // Settings added since the rules were saved come from the preset.
    if (saved?.presetId && saved?.profile) return { ...saved, profile: completeProfile(saved.profile, saved.presetId) };
  } catch {
    /* ignore a damaged saved value */
  }
  return { presetId: "university", profile: getPreset("university") };
}

function Mark() {
  return (
    <span className="pf-mark" aria-hidden="true">
      ¶
    </span>
  );
}

function UploadView({ onFile, error, busy, fileName }) {
  const input = useRef(null);
  const [over, setOver] = useState(false);
  return (
    <main className="pf-upload">
      <div className="pf-upload__intro">
        <p className="pf-kicker">Project Formatter</p>
        <h1>Format your project the way your department expects.</h1>
        <p className="pf-lead">
          Open your Word document. The formatter sets the fonts, spacing, margins, headings, page numbers and contents page on every page, then checks the
          result.
        </p>
      </div>

      <div
        className={`pf-drop ${over ? "is-over" : ""} ${busy ? "is-busy" : ""}`}
        onDragOver={(e) => {
          e.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setOver(false);
          onFile(e.dataTransfer.files?.[0]);
        }}
      >
        {busy ? (
          <>
            <span className="pf-spinner" aria-hidden="true" />
            <p className="pf-drop__title">Reading {fileName}</p>
            <p className="pf-drop__sub">Finding chapters, headings, tables and references.</p>
          </>
        ) : (
          <>
            <FileArrowUp size={30} weight="light" />
            <p className="pf-drop__title">Drop your project here</p>
            <p className="pf-drop__sub">Word document (.docx)</p>
            <button type="button" className="pf-btn pf-btn--primary" onClick={() => input.current?.click()}>
              Choose a file
            </button>
          </>
        )}
        <input ref={input} type="file" accept=".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document" hidden onChange={(e) => onFile(e.target.files?.[0])} />
      </div>
      {error && (
        <p className="pf-error" role="alert">
          {error}
        </p>
      )}
      <p className="pf-privacy">Your file is formatted on this device. It is not uploaded to any server.</p>

      <ol className="pf-steps">
        <li>
          <strong>Open</strong>
          <span>Any length. A 300-page project takes a few seconds.</span>
        </li>
        <li>
          <strong>Review</strong>
          <span>See every page. Change a rule and the pages update.</span>
        </li>
        <li>
          <strong>Download</strong>
          <span>An ordinary Word file you can keep editing.</span>
        </li>
      </ol>

      <section className="pf-does">
        <h2>What the formatter does</h2>
        <ul>
          <li>Finds chapters and numbered headings, even when they are plain bold text.</li>
          <li>Keeps every heading on the same page as the text under it.</li>
          <li>Numbers preliminary pages i, ii, iii and restarts at 1 for Chapter One.</li>
          <li>Builds the contents page and the lists of tables and figures from your document.</li>
          <li>Fits wide tables and pictures to the page and repeats table header rows.</li>
          <li>Gives references a hanging indent and points out repeated entries.</li>
        </ul>
      </section>
    </main>
  );
}

function DownloadNote({ name, onClose }) {
  return (
    <div className="pf-toast" role="status">
      <div>
        <strong>Downloaded {name}</strong>
        <p>When Word opens the file, it may ask to update fields. Choose Yes. Word then fills in the page numbers on your contents page.</p>
        <p>For a PDF, open the file in Word and choose File, Save As, PDF.</p>
      </div>
      <button type="button" className="pf-icon-btn" onClick={onClose} aria-label="Close">
        <X size={16} />
      </button>
    </div>
  );
}

export default function FormatterApp() {
  const [rules, setRules] = useState(loadRules);
  const [overrides, setOverrides] = useState({});
  const { file, status, result, error, openFile, save, reset } = useFormatter(rules.profile, overrides, { onRestore: setOverrides });

  // Corrections made in the Structure panel survive a reload with the file.
  const firstOverrides = useRef(true);
  useEffect(() => {
    if (firstOverrides.current) {
      firstOverrides.current = false;
      return;
    }
    if (file) saveOverrides(overrides);
  }, [overrides, file]);
  const [selected, setSelected] = useState(null);
  const [tab, setTab] = useState("checks"); // right panel
  const [mobileTab, setMobileTab] = useState("preview");
  const [downloaded, setDownloaded] = useState(null);
  const [saving, setSaving] = useState(false);
  const previewRef = useRef(null);

  useEffect(() => {
    localStorage.setItem(STORE, JSON.stringify(rules));
  }, [rules]);

  const customised = useMemo(() => JSON.stringify(rules.profile) !== JSON.stringify(getPreset(rules.presetId)), [rules]);

  const onPreset = (id) => setRules({ presetId: id, profile: getPreset(id) });
  const onChange = (path, value) => setRules((r) => ({ ...r, profile: setPath(r.profile, path, value) }));

  const onFile = (f) => {
    setOverrides({});
    setSelected(null);
    setDownloaded(null);
    openFile(f);
  };

  const newFile = () => {
    setOverrides({});
    setSelected(null);
    setDownloaded(null);
    reset();
  };
  const showMobile = (id) => {
    setMobileTab(id);
    if (id === "checks" || id === "structure") setTab(id);
  };

  const select = useCallback((id) => {
    setSelected(id);
    setTab("structure");
    previewRef.current?.scrollToBlock(id);
  }, []);
  const selectFromPage = useCallback((id) => {
    setSelected(id);
    setTab("structure");
  }, []);
  const jump = (r) => {
    if (r.blockId != null) {
      setSelected(r.blockId);
      previewRef.current?.scrollToBlock(r.blockId);
    } else if (r.page != null) previewRef.current?.scrollToPage(r.page);
    setMobileTab("preview");
  };

  const download = async () => {
    if (!file || saving) return;
    setSaving(true);
    try {
      const bytes = await save();
      const name = file.name.replace(/\.docx$/i, "") + " (formatted).docx";
      const url = URL.createObjectURL(new Blob([bytes], { type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" }));
      const a = document.createElement("a");
      a.href = url;
      a.download = name;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10000);
      setDownloaded(name);
    } catch (e) {
      alert(e.message);
    } finally {
      setSaving(false);
    }
  };

  const hasDoc = !!file && (status === "ready" || status === "formatting") && result;
  const stats = result?.stats;
  const warnings = result ? result.report.filter((r) => r.type === "warning").length : 0;

  return (
    <div className="pf-app">
      <header className="pf-top">
        <div className="pf-top__left">
          <Link to="/dashboard" className="pf-icon-btn" aria-label="Back to dashboard">
            <ArrowLeft size={18} />
          </Link>
          <Link to="/dashboard/project-formatter" className="pf-brand" onClick={newFile}>
            <Mark />
            <span>Project Formatter</span>
          </Link>
          {file && (
            <span className="pf-file">
              <FileDoc size={16} />
              <span className="pf-file__name">{file.name}</span>
            </span>
          )}
        </div>
        {hasDoc && (
          <div className="pf-top__status">
            {stats.pages} pages · {stats.headings} headings
            {warnings > 0 ? (
              <button type="button" className="pf-pill pf-pill--warn" onClick={() => setTab("checks")}>
                {warnings} to check
              </button>
            ) : (
              <span className="pf-pill">No problems found</span>
            )}
          </div>
        )}
        <div className="pf-top__right">
          {file && (
            <button type="button" className="pf-btn" onClick={newFile}>
              New file
            </button>
          )}
          {hasDoc && (
            <button type="button" className="pf-btn pf-btn--primary" onClick={download} disabled={saving || status !== "ready"}>
              <DownloadSimple size={16} weight="bold" />
              {saving ? "Preparing" : "Download .docx"}
            </button>
          )}
        </div>
      </header>

      {!hasDoc ? (
        <UploadView onFile={onFile} error={error} busy={status === "reading" || (status === "formatting" && !result)} fileName={file?.name} />
      ) : (
        <>
          <nav className="pf-mtabs" aria-label="Workspace">
            {[
              ["preview", "Pages"],
              ["settings", "Rules"],
              ["checks", `Checks${warnings ? ` (${warnings})` : ""}`],
              ["structure", "Structure"],
            ].map(([id, label]) => (
              <button key={id} type="button" className={mobileTab === id ? "is-on" : ""} onClick={() => showMobile(id)}>
                {label}
              </button>
            ))}
          </nav>
          <div className={`pf-work pf-work--${mobileTab}`}>
            <aside className="pf-side pf-side--left" data-panel="settings">
              <SettingsPanel profile={rules.profile} presetId={rules.presetId} customised={customised} onPreset={onPreset} onChange={onChange} />
            </aside>
            <section className="pf-center" data-panel="preview">
              {error && <p className="pf-error pf-error--bar">{error}</p>}
              <PagePreview ref={previewRef} preview={result.preview} busy={status === "formatting"} selected={selected} onSelect={selectFromPage} />
            </section>
            <aside className="pf-side pf-side--right" data-panel={tab}>
              <div className="pf-tabs" role="tablist">
                <button type="button" role="tab" aria-selected={tab === "checks"} className={tab === "checks" ? "is-on" : ""} onClick={() => setTab("checks")}>
                  Checks
                </button>
                <button type="button" role="tab" aria-selected={tab === "structure"} className={tab === "structure" ? "is-on" : ""} onClick={() => setTab("structure")}>
                  Structure
                </button>
              </div>
              <div className="pf-side__body">
                {tab === "checks" ? (
                  <ChecksPanel report={result.report} onJump={jump} />
                ) : (
                  <StructurePanel
                    items={result.items}
                    selected={selected}
                    overrides={overrides}
                    onSelect={select}
                    onRole={(id, role) => setOverrides((o) => ({ ...o, [id]: role }))}
                    onClearRole={(id) =>
                      setOverrides((o) => {
                        const next = { ...o };
                        delete next[id];
                        return next;
                      })
                    }
                  />
                )}
              </div>
            </aside>
          </div>
        </>
      )}
      {downloaded && <DownloadNote name={downloaded} onClose={() => setDownloaded(null)} />}
    </div>
  );
}
