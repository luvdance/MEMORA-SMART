import { Link } from "react-router-dom";
import Scene from "./Scene";
import * as Icons from "./icons";
import { DotsThree, DownloadSimple, MagicWand } from "./icons";

const clock = (s) => `00:${String(s).padStart(2, "0")}`;

export function VideoCard({ video }) {
  const { title, kind, length, date, res, status, progress } = video;
  return (
    <article className="px-vcard">
      <div className="px-vcard__thumb">
        <Scene kind={kind} alt="" />
        {status === "rendering" ? (
          <div className="px-vcard__render">
            <span>Rendering {progress}%</span>
            <i style={{ "--p": `${progress}%` }} />
          </div>
        ) : (
          <span className="px-time">{clock(length)}</span>
        )}
        {status === "draft" && <span className="px-tag px-tag--draft">Draft</span>}
      </div>
      <div className="px-vcard__row">
        <div className="px-vcard__meta">
          <h3>{title}</h3>
          <p>{date} • {res}</p>
        </div>
        {status === "draft" ? (
          <Link to="/pixels/create?finish=v5" className="px-sq px-sq--accent" aria-label={`Finish ${title} in HD`} title="Finish in HD">
            <MagicWand size={18} />
          </Link>
        ) : (
          <button type="button" className="px-sq" aria-label={`Download ${title}`} disabled={status === "rendering"}>
            <DownloadSimple size={18} />
          </button>
        )}
        <button type="button" className="px-sq" aria-label={`More options for ${title}`}>
          <DotsThree size={20} weight="bold" />
        </button>
      </div>
    </article>
  );
}

export function TemplateCard({ template }) {
  const Icon = Icons[template.icon] || Icons.Sparkle;
  return (
    <Link to={`/pixels/create?template=${template.id}`} className="px-tcard">
      <Scene kind={template.kind} alt="" />
      <span className="px-tcard__veil" />
      <span className="px-tcard__label">
        <Icon size={34} />
        {template.title}
      </span>
    </Link>
  );
}

export function Segmented({ value, onChange, options, label, wrap = false }) {
  return (
    <div className={`px-seg${wrap ? " px-seg--wrap" : ""}`} role="radiogroup" aria-label={label}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={value === o.value}
          className={value === o.value ? "is-on" : ""}
          onClick={() => onChange(o.value)}
        >
          {o.icon}
          <span>{o.label}</span>
          {o.sub && <small>{o.sub}</small>}
        </button>
      ))}
    </div>
  );
}
