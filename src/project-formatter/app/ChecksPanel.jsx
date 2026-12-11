// The formatting report: what was fixed, what needs a person's eye, what
// passed. Findings that point at a paragraph or page jump there.


const GROUPS = [
  { type: "warning", title: "Needs your attention", icon: "fa-triangle-exclamation" },
  { type: "info", title: "Good to know", icon: "fa-circle-info" },
  { type: "fixed", title: "Fixed for you", icon: "fa-check" },
  { type: "passed", title: "Checks passed", icon: "fa-circle-check" },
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
                    <i className={`fa-solid ${icon} pf-checks__icon`} aria-hidden="true" />
                    <span>{r.message}</span>
                    {target && <i className="fa-solid fa-arrow-right pf-checks__go" aria-hidden="true" />}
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
