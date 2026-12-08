// The document map: every heading, caption and front-matter page the engine
// found, with how sure it is. A wrong guess is corrected here, and the
// document re-formats at once.

import { useMemo, useState } from "react";
import { ROLES, ASSIGNABLE_ROLES } from "../engine/analyze.js";

const LEVEL = {
  doc_title: 0, prelim_heading: 0, toc_heading: 0, chapter: 0, chapter_title: 0, references_heading: 0, appendix_heading: 0,
  h1: 1, h2: 2, h3: 3, minor: 4, caption_table: 2, caption_figure: 2,
};
const SHOWN = new Set(Object.keys(LEVEL));

const SHORT = {
  doc_title: "Title", prelim_heading: "Front", toc_heading: "Contents", chapter: "Chapter", chapter_title: "Chapter title",
  references_heading: "References", appendix_heading: "Appendix", h1: "1.1", h2: "1.1.1", h3: "1.1.1.1", minor: "Minor",
  caption_table: "Table", caption_figure: "Figure", body: "Text", list_item: "List", reference: "Reference", cover: "Title page",
  preserve: "Kept", source_note: "Source", appendix: "Appendix",
};

export default function StructurePanel({ items, selected, onSelect, onRole, onClearRole, overrides }) {
  const [filter, setFilter] = useState("outline");
  const review = useMemo(() => items.filter((it) => it.role !== "empty" && it.confidence < 0.75 && !it.overridden), [items]);
  const changed = useMemo(() => items.filter((it) => overrides[it.id]), [items, overrides]);
  const list = useMemo(() => {
    if (filter === "review") return review;
    if (filter === "changed") return changed;
    return items.filter((it) => SHOWN.has(it.role));
  }, [filter, items, review, changed]);
  const sel = selected != null ? items.find((it) => it.id === selected) : null;

  return (
    <div className="pf-structure">
      <div className="pf-chips" role="tablist">
        <button type="button" role="tab" aria-selected={filter === "outline"} className={filter === "outline" ? "is-on" : ""} onClick={() => setFilter("outline")}>
          Outline
        </button>
        <button type="button" role="tab" aria-selected={filter === "review"} className={filter === "review" ? "is-on" : ""} onClick={() => setFilter("review")}>
          To check <span className="pf-count">{review.length}</span>
        </button>
        {changed.length > 0 && (
          <button type="button" role="tab" aria-selected={filter === "changed"} className={filter === "changed" ? "is-on" : ""} onClick={() => setFilter("changed")}>
            Changed <span className="pf-count">{changed.length}</span>
          </button>
        )}
      </div>

      {sel && (
        <div className="pf-detail">
          <p className="pf-detail__text">“{sel.text || (sel.kind === "table" ? "Table" : "Picture")}”</p>
          <label className="pf-field">
            <span className="pf-field__label">This line is</span>
            <select className="pf-select" value={sel.role} onChange={(e) => onRole(sel.id, e.target.value)}>
              {!ASSIGNABLE_ROLES.includes(sel.role) && <option value={sel.role}>{ROLES[sel.role]?.label || sel.role}</option>}
              {ASSIGNABLE_ROLES.map((r) => (
                <option key={r} value={r}>
                  {ROLES[r].label}
                </option>
              ))}
            </select>
          </label>
          <p className="pf-detail__why">
            {sel.overridden ? "You set this." : `Why: ${sel.reasons.join("; ")}.`}{" "}
            {!sel.overridden && <span className="pf-muted">Confidence {Math.round(sel.confidence * 100)}%</span>}
          </p>
          {overrides[sel.id] && (
            <button type="button" className="pf-link" onClick={() => onClearRole(sel.id)}>
              Use the automatic choice again
            </button>
          )}
        </div>
      )}

      {filter === "review" && review.length === 0 && <p className="pf-empty">Nothing to check. Every heading was recognised with confidence.</p>}
      {filter === "review" && review.length > 0 && <p className="pf-hint">These lines could be headings or ordinary text. Select one to confirm or change it.</p>}

      <ol className="pf-outline">
        {list.map((it) => (
          <li key={it.id}>
            <button
              type="button"
              className={`pf-outline__row ${selected === it.id ? "is-selected" : ""}`}
              style={{ paddingLeft: 10 + (LEVEL[it.role] ?? 1) * 14 }}
              onClick={() => onSelect(it.id)}
            >
              <span className={`pf-tag pf-tag--${ROLES[it.role]?.group || "text"}`}>{SHORT[it.role] || ROLES[it.role]?.label}</span>
              <span className={`pf-outline__text ${LEVEL[it.role] === 0 ? "is-strong" : ""}`}>{it.text || "(picture or table)"}</span>
              {it.confidence < 0.75 && !it.overridden && <span className="pf-dot" title="Worth a check" />}
            </button>
          </li>
        ))}
      </ol>
    </div>
  );
}
