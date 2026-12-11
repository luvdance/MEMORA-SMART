// Project Pilot formatter: upload a Word project, see it formatted, adjust
// the rules, let the assistant make the supervisor's corrections, download
// the Word file. The engine runs on the student's device.

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { onAuthStateChanged } from "firebase/auth";
import { auth } from "../../firebase";
import useFormatter from "./useFormatter.js";
import SettingsPanel from "./SettingsPanel.jsx";
import PagePreview from "./PagePreview.jsx";
import StructurePanel from "./StructurePanel.jsx";
import ChecksPanel from "./ChecksPanel.jsx";
import AssistantPanel from "./AssistantPanel.jsx";
import BrandMark from "./BrandMark.jsx";
import { getPreset, setPath, completeProfile } from "../engine/profiles.js";
import "./formatter.css";

const STORE = "pf.rules.v1";
const THEME = "pf.theme";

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

function loadTheme() {
  try {
    return localStorage.getItem(THEME) === "dark" ? "dark" : "light";
  } catch {
    return "light";
  }
}

function useSignedIn() {
  const dev = import.meta.env.DEV && (() => {
    try {
      return !!localStorage.getItem("memotifyDevUser");
    } catch {
      return false;
    }
  })();
  const [user, setUser] = useState(() => !!auth.currentUser);
  useEffect(() => onAuthStateChanged(auth, (u) => setUser(!!u)), []);
  return user || dev;
}

function ago(at) {
  if (!at) return "";
  const s = Math.round((Date.now() - at) / 1000);
  if (s < 45) return "just now";
  const m = Math.round(s / 60);
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} h ago`;
  return new Date(at).toLocaleDateString();
}

/** Re-render every so often so "2 min ago" stays true. */
function useTick(ms) {
  const [, setN] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setN((n) => n + 1), ms);
    return () => clearInterval(t);
  }, [ms]);
}

const FEATURES = [
  { icon: "fa-heading", title: "Headings and numbering", text: "Finds chapters and 1.1, 1.1.1 headings, even plain bold text, and fixes numbers that repeat or skip." },
  { icon: "fa-list-ol", title: "Contents and page numbers", text: "Builds the contents page and lists of tables and figures. Roman numerals for the preliminary pages." },
  { icon: "fa-table-cells", title: "Tables that fit", text: "Sizes columns to their content, centres numbers and repeats header rows on every page." },
  { icon: "fa-wand-magic-sparkles", title: "Project assistant", text: "Tell it what your supervisor asked for. It proofreads, paraphrases and rearranges, and you approve every change." },
  { icon: "fa-clock-rotate-left", title: "Undo and history", text: "Every change is a version you can go back to. Your work stays saved in this browser." },
  { icon: "fa-shield-halved", title: "Private by default", text: "Formatting runs on your device. Only the parts you ask the assistant about are sent to it." },
];

function UploadView({ onFile, error, busy, fileName }) {
  const input = useRef(null);
  const [over, setOver] = useState(false);
  return (
    <main className="pf-upload">
      <section className="pf-hero">
        <div className="pf-hero__mark">
          <BrandMark size={72} glow />
        </div>
        <p className="pf-kicker">
          <i className="fa-solid fa-graduation-cap" aria-hidden="true" /> Project Pilot formatter
        </p>
        <h1>
          Format your project the way <span className="pf-grad">your department expects.</span>
        </h1>
        <p className="pf-lead">
          Open your Word document. Fonts, spacing, margins, headings, numbering, the contents page and page numbers are set on every page, then checked.
        </p>
      </section>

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
            <span className="pf-drop__icon">
              <i className="fa-solid fa-file-word" aria-hidden="true" />
            </span>
            <p className="pf-drop__title">Drop your project here</p>
            <p className="pf-drop__sub">Word document (.docx) · any length</p>
            <button type="button" className="pf-btn pf-btn--primary pf-btn--lg" onClick={() => input.current?.click()}>
              <i className="fa-solid fa-folder-open" aria-hidden="true" /> Choose a file
            </button>
          </>
        )}
        <input ref={input} type="file" accept=".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document" hidden onChange={(e) => onFile(e.target.files?.[0])} />
      </div>
      {error && (
        <p className="pf-error" role="alert">
          <i className="fa-solid fa-circle-exclamation" aria-hidden="true" /> {error}
        </p>
      )}
      <p className="pf-privacy">
        <i className="fa-solid fa-lock" aria-hidden="true" /> Your file is formatted on this device and kept in this browser until you start a new file.
      </p>

      <ol className="pf-steps">
        <li>
          <span className="pf-steps__icon">
            <i className="fa-solid fa-upload" aria-hidden="true" />
          </span>
          <strong>Open</strong>
          <span>A 300-page project takes a few seconds.</span>
        </li>
        <li>
          <span className="pf-steps__icon">
            <i className="fa-solid fa-eye" aria-hidden="true" />
          </span>
          <strong>Review</strong>
          <span>See every page. Change a rule or ask the assistant.</span>
        </li>
        <li>
          <span className="pf-steps__icon">
            <i className="fa-solid fa-download" aria-hidden="true" />
          </span>
          <strong>Download</strong>
          <span>An ordinary Word file you can keep editing.</span>
        </li>
      </ol>

      <section className="pf-features">
        {FEATURES.map((f) => (
          <article key={f.title} className="pf-feature">
            <i className={`fa-solid ${f.icon}`} aria-hidden="true" />
            <h3>{f.title}</h3>
            <p>{f.text}</p>
          </article>
        ))}
      </section>
    </main>
  );
}

function DownloadNote({ name, onClose }) {
  return (
    <div className="pf-toast" role="status">
      <span className="pf-toast__icon">
        <i className="fa-solid fa-circle-check" aria-hidden="true" />
      </span>
      <div>
        <strong>Downloaded {name}</strong>
        <p>When Word opens the file, it may ask to update fields. Choose Yes. Word then fills in the page numbers on your contents page.</p>
        <p>For a PDF, open the file in Word and choose File, Save As, PDF.</p>
      </div>
      <button type="button" className="pf-icon-btn" onClick={onClose} aria-label="Close">
        <i className="fa-solid fa-xmark" aria-hidden="true" />
      </button>
    </div>
  );
}

function HistoryMenu({ history, onPick, onClose }) {
  const ref = useRef(null);
  useEffect(() => {
    const away = (e) => !ref.current?.contains(e.target) && onClose();
    const esc = (e) => e.key === "Escape" && onClose();
    document.addEventListener("mousedown", away);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("mousedown", away);
      document.removeEventListener("keydown", esc);
    };
  }, [onClose]);
  const list = history.history.map((h, i) => ({ ...h, i })).reverse();
  return (
    <div className="pf-menu" ref={ref} role="menu">
      <p className="pf-menu__title">Version history</p>
      <ul>
        {list.map((h) => (
          <li key={h.id}>
            <button type="button" role="menuitem" className={h.i === history.pos ? "is-on" : ""} onClick={() => onPick(h.i)}>
              <i className={`fa-solid ${h.i === 0 ? "fa-file-word" : "fa-code-commit"}`} aria-hidden="true" />
              <span>
                <strong>{h.label}</strong>
                <small>{ago(h.at)}</small>
              </span>
              {h.i === history.pos && <em>Showing</em>}
            </button>
          </li>
        ))}
      </ul>
      <p className="pf-menu__foot">Kept in this browser. Up to 20 versions.</p>
    </div>
  );
}

export default function FormatterApp() {
  const [rules, setRules] = useState(loadRules);
  const [overrides, setOverrides] = useState({});
  const [theme, setTheme] = useState(loadTheme);
  const signedIn = useSignedIn();
  const { file, status, result, error, openFile, save, reset, getTexts, applyEdits, history, busy, undo, redo, goTo, canUndo, canRedo } = useFormatter(rules.profile, overrides, {
    onRestore: useCallback((ov, profile) => {
      setOverrides(ov);
      if (profile) setRules((r) => ({ ...r, profile }));
    }, []),
  });
  const [selected, setSelected] = useState(null);
  const [tab, setTab] = useState("checks"); // right panel
  const [mobileTab, setMobileTab] = useState("preview");
  const [downloaded, setDownloaded] = useState(null);
  const [saving, setSaving] = useState(false);
  const [menu, setMenu] = useState(false);
  const previewRef = useRef(null);
  useTick(30000);

  useEffect(() => {
    localStorage.setItem(STORE, JSON.stringify(rules));
  }, [rules]);
  useEffect(() => {
    try {
      localStorage.setItem(THEME, theme);
    } catch {
      /* ignore */
    }
  }, [theme]);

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
    if (id === "checks" || id === "structure" || id === "assistant") setTab(id);
  };

  const select = useCallback((id) => {
    setSelected(id);
    setTab("structure");
    previewRef.current?.scrollToBlock(id);
  }, []);
  const selectFromPage = useCallback((id) => {
    setSelected(id);
    setTab((t) => (t === "assistant" ? t : "structure"));
  }, []);
  const jump = (r) => {
    if (r.blockId != null) {
      setSelected(r.blockId);
      previewRef.current?.scrollToBlock(r.blockId);
    } else if (r.page != null) previewRef.current?.scrollToPage(r.page);
    setMobileTab("preview");
  };
  const jumpTo = useCallback((id) => {
    setSelected(id);
    previewRef.current?.scrollToBlock(id);
  }, []);

  const download = useCallback(async () => {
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
  }, [file, saving, save]);

  // Assistant changes: settings go to the rules, the rest to the engine.
  const onApply = useCallback(
    async (ops, label) => {
      const settings = ops.filter((o) => o.op === "setting");
      const rest = ops.filter((o) => o.op !== "setting");
      let change = null;
      if (settings.length) {
        const before = rules.profile;
        const after = settings.reduce((p, o) => setPath(p, o.path, o.value), before);
        change = { before, after };
        setRules((r) => ({ ...r, profile: after }));
      }
      // One version for the whole proposal, so one undo takes it all back.
      const short = String(label || "Assistant changes").replace(/\s+/g, " ").slice(0, 56);
      const out = await applyEdits(rest, `Assistant: ${short}`, change);
      return { results: settings.map((_, i) => ({ index: i, ok: true })).concat(out.results) };
    },
    [applyEdits, rules.profile],
  );

  const hasDoc = !!file && (status === "ready" || status === "formatting") && result;
  const stats = result?.stats;
  const warnings = result ? result.report.filter((r) => r.type === "warning").length : 0;

  // Keyboard: Ctrl+Z undo, Ctrl+Y or Ctrl+Shift+Z redo, Ctrl+S download.
  useEffect(() => {
    if (!hasDoc) return undefined;
    const onKey = (e) => {
      if (!(e.ctrlKey || e.metaKey)) return;
      const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(e.target?.tagName || "");
      const k = e.key.toLowerCase();
      if (k === "s") {
        e.preventDefault();
        download();
      } else if (!typing && k === "z" && !e.shiftKey) {
        e.preventDefault();
        undo();
      } else if (!typing && (k === "y" || (k === "z" && e.shiftKey))) {
        e.preventDefault();
        redo();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [hasDoc, download, undo, redo]);

  const versionLabel = history.history[history.pos]?.label;

  return (
    <div className="pf-app" data-pf-theme={theme}>
      <header className="pf-top">
        <div className="pf-top__left">
          <Link to="/dashboard" className="pf-icon-btn" aria-label="Back to dashboard" title="Back to dashboard">
            <i className="fa-solid fa-arrow-left" aria-hidden="true" />
          </Link>
          <Link to="/dashboard/project-formatter" className="pf-brand" onClick={newFile} title="Project Pilot">
            <BrandMark size={30} />
            <span className="pf-brand__name">
              Project Pilot <em>Formatter</em>
            </span>
          </Link>
          {file && (
            <div className="pf-filebar">
              <button type="button" className="pf-file" onClick={() => setMenu((m) => !m)} aria-haspopup="menu" aria-expanded={menu} title="Version history">
                <i className="fa-solid fa-file-word" aria-hidden="true" />
                <span className="pf-file__name">{file.name}</span>
                {history.history.length > 1 && <span className="pf-file__ver">{history.pos === 0 ? "Original" : `v${history.pos + 1}`}</span>}
                <i className="fa-solid fa-chevron-down pf-file__caret" aria-hidden="true" />
              </button>
              {menu && (
                <HistoryMenu
                  history={history}
                  onClose={() => setMenu(false)}
                  onPick={(i) => {
                    setMenu(false);
                    goTo(i);
                  }}
                />
              )}
              {hasDoc && (
                <div className="pf-edit-tools" role="group" aria-label="Edit">
                  <button type="button" className="pf-icon-btn" onClick={undo} disabled={!canUndo} title={canUndo ? `Undo (Ctrl+Z)` : "Nothing to undo"} aria-label="Undo">
                    <i className="fa-solid fa-rotate-left" aria-hidden="true" />
                  </button>
                  <button type="button" className="pf-icon-btn" onClick={redo} disabled={!canRedo} title={canRedo ? "Redo (Ctrl+Y)" : "Nothing to redo"} aria-label="Redo">
                    <i className="fa-solid fa-rotate-right" aria-hidden="true" />
                  </button>
                  <button type="button" className="pf-icon-btn" onClick={() => setMenu((m) => !m)} title="Version history" aria-label="Version history">
                    <i className="fa-solid fa-clock-rotate-left" aria-hidden="true" />
                  </button>
                </div>
              )}
              <span className={`pf-saved ${busy ? "is-busy" : ""}`} title={history.savedAt ? `Saved in this browser ${ago(history.savedAt)}${versionLabel ? ` · ${versionLabel}` : ""}` : ""}>
                {busy ? (
                  <>
                    <i className="fa-solid fa-circle-notch fa-spin" aria-hidden="true" /> Saving
                  </>
                ) : (
                  <>
                    <i className="fa-solid fa-cloud-arrow-up" aria-hidden="true" /> Saved {ago(history.savedAt)}
                  </>
                )}
              </span>
            </div>
          )}
        </div>
        <div className="pf-top__right">
          {hasDoc && (
            <span className="pf-top__status">
              <span className="pf-stat">
                <i className="fa-regular fa-file-lines" aria-hidden="true" /> {stats.pages} pages
              </span>
              {warnings > 0 ? (
                <button
                  type="button"
                  className="pf-pill pf-pill--warn"
                  onClick={() => {
                    setTab("checks");
                    setMobileTab("checks");
                  }}
                >
                  <i className="fa-solid fa-triangle-exclamation" aria-hidden="true" /> {warnings} to check
                </button>
              ) : (
                <span className="pf-pill">
                  <i className="fa-solid fa-circle-check" aria-hidden="true" /> All good
                </span>
              )}
            </span>
          )}
          <button
            type="button"
            className="pf-icon-btn"
            onClick={() => setTheme((t) => (t === "dark" ? "light" : "dark"))}
            title={theme === "dark" ? "Light theme" : "Dark theme"}
            aria-label={theme === "dark" ? "Use the light theme" : "Use the dark theme"}
          >
            <i className={`fa-solid ${theme === "dark" ? "fa-sun" : "fa-moon"}`} aria-hidden="true" />
          </button>
          {hasDoc && (
            <button
              type="button"
              className={`pf-btn pf-btn--ai ${tab === "assistant" ? "is-on" : ""}`}
              onClick={() => {
                setTab("assistant");
                setMobileTab("assistant");
              }}
            >
              <i className="fa-solid fa-wand-magic-sparkles" aria-hidden="true" />
              <span>Assistant</span>
            </button>
          )}
          {file && (
            <button type="button" className="pf-btn pf-btn--ghost pf-hide-sm" onClick={newFile} title="Close this project and open another">
              <i className="fa-solid fa-plus" aria-hidden="true" />
              <span>New</span>
            </button>
          )}
          {hasDoc && (
            <button type="button" className="pf-btn pf-btn--primary" onClick={download} disabled={saving || status !== "ready"} title="Download the formatted Word file (Ctrl+S)">
              <i className={`fa-solid ${saving ? "fa-circle-notch fa-spin" : "fa-download"}`} aria-hidden="true" />
              <span>{saving ? "Preparing" : "Download"}</span>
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
              ["preview", "fa-file-lines", "Pages"],
              ["settings", "fa-sliders", "Rules"],
              ["checks", "fa-list-check", `Checks${warnings ? ` ${warnings}` : ""}`],
              ["structure", "fa-sitemap", "Structure"],
              ["assistant", "fa-wand-magic-sparkles", "Assistant"],
            ].map(([id, icon, label]) => (
              <button key={id} type="button" className={mobileTab === id ? "is-on" : ""} onClick={() => showMobile(id)}>
                <i className={`fa-solid ${icon}`} aria-hidden="true" />
                <span>{label}</span>
              </button>
            ))}
          </nav>
          <div className={`pf-work pf-work--${mobileTab}`}>
            <aside className="pf-side pf-side--left" data-panel="settings">
              <SettingsPanel profile={rules.profile} presetId={rules.presetId} customised={customised} onPreset={onPreset} onChange={onChange} />
            </aside>
            <section className="pf-center" data-panel="preview">
              {error && (
                <p className="pf-error pf-error--bar">
                  <i className="fa-solid fa-circle-exclamation" aria-hidden="true" /> {error}
                </p>
              )}
              <PagePreview ref={previewRef} preview={result.preview} busy={status === "formatting" || busy} selected={selected} onSelect={selectFromPage} />
            </section>
            <aside className="pf-side pf-side--right" data-panel={tab}>
              <div className="pf-tabs" role="tablist">
                {[
                  ["checks", "fa-list-check", "Checks", warnings || null],
                  ["structure", "fa-sitemap", "Structure", null],
                  ["assistant", "fa-wand-magic-sparkles", "Assistant", "AI"],
                ].map(([id, icon, label, badge]) => (
                  <button key={id} type="button" role="tab" aria-selected={tab === id} className={`${tab === id ? "is-on" : ""} ${id === "assistant" ? "is-ai" : ""}`} onClick={() => setTab(id)}>
                    <i className={`fa-solid ${icon}`} aria-hidden="true" />
                    {label}
                    {badge != null && <span className={`pf-tabs__badge ${id === "checks" ? "is-warn" : ""}`}>{badge}</span>}
                  </button>
                ))}
              </div>
              <div className="pf-side__body" hidden={tab === "assistant"}>
                {tab === "checks" ? (
                  <ChecksPanel report={result.report} onJump={jump} />
                ) : tab === "structure" ? (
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
                ) : null}
              </div>
              {/* Kept mounted so the conversation survives switching tabs. */}
              <div className="pf-side__body pf-side__body--ai" hidden={tab !== "assistant"}>
                <AssistantPanel
                docKey={history.history[history.pos]?.id ?? 0} file={file} result={result} profile={rules.profile} getTexts={getTexts} onApply={onApply} onJump={jumpTo} busy={busy} signedIn={signedIn} />
              </div>
            </aside>
          </div>
        </>
      )}
      {downloaded && <DownloadNote name={downloaded} onClose={() => setDownloaded(null)} />}
    </div>
  );
}
