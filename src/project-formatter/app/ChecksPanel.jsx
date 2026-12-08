// The formatting report: what was fixed, what needs a person's eye, what
// passed. Findings that point at a paragraph or page jump there.

import { Check, Warning, Info, ArrowRight } from "@phosphor-icons/react";

const GROUPS = [
  { type: "warning", title: "Needs your attention", icon: Warning },
  { type: "info", title: "Good to know", icon: Info },
  { type: "fixed", title: "Fixed for you", icon: Check },
  { type: "passed", title: "Checks passed", icon: Check },
];

export default function ChecksPanel({ report, onJump }) {
  const by = (t) => report.filter((r) => r.type === t);
  const warnings = by("warning").length;
  return (
    <div className="pf-checks">
      <div className="pf-checks__summary">
        <div>
          <strong>{by("fixed").length}</strong>
          <span>fixed</span>
        </div>
        <div className={warnings ? "is-warn" : ""}>
          <strong>{warnings}</strong>
          <span>to check</span>
        </div>
        <div>
          <strong>{by("passed").length}</strong>
          <span>passed</span>
        </div>
      </div>
      {GROUPS.map(({ type, title, icon }) => {
        const Icon = icon;
        const list = by(type);
        if (!list.length) return null;
        return (
          <section key={type} className={`pf-checks__group pf-checks__group--${type}`}>
            <h3>{title}</h3>
            <ul>
              {list.map((r, n) => {
                const target = r.blockId != null || r.page != null;
                const body = (
                  <>
                    <Icon size={15} weight="bold" className="pf-checks__icon" />
                    <span>{r.message}</span>
                    {target && <ArrowRight size={13} className="pf-checks__go" />}
                  </>
                );
                return (
                  <li key={n}>
                    {target ? (
                      <button type="button" className="pf-checks__item is-link" onClick={() => onJump(r)}>
                        {body}
                      </button>
                    ) : (
                      <div className="pf-checks__item">{body}</div>
                    )}
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
