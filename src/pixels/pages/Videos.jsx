import { useState } from "react";
import { Link } from "react-router-dom";
import Shell from "../Shell";
import { VideoCard } from "../Bits";
import { VIDEOS } from "../data";
import { Plus } from "../icons";

const FILTERS = [
  { id: "all", label: "All" },
  { id: "ready", label: "Ready" },
  { id: "draft", label: "Drafts" },
  { id: "rendering", label: "Rendering" },
];

export default function Videos() {
  const [filter, setFilter] = useState("all");
  const list = filter === "all" ? VIDEOS : VIDEOS.filter((v) => v.status === filter);

  return (
    <Shell title="My Videos">
      <div className="px-pagehead px-pagehead--row">
        <div>
          <h1>My Videos</h1>
          <p>{VIDEOS.length} videos. Drafts stay for 30 days.</p>
        </div>
        <Link to="/pixels/create" className="px-btn px-btn--primary"><Plus size={16} weight="bold" /> New video</Link>
      </div>
      <div className="px-filters" role="tablist" aria-label="Filter videos">
        {FILTERS.map((f) => (
          <button key={f.id} type="button" role="tab" aria-selected={filter === f.id} className={filter === f.id ? "is-on" : ""} onClick={() => setFilter(f.id)}>
            {f.label}
            <small>{f.id === "all" ? VIDEOS.length : VIDEOS.filter((v) => v.status === f.id).length}</small>
          </button>
        ))}
      </div>
      <div className="px-grid">
        {list.map((v) => <VideoCard key={v.id} video={v} />)}
      </div>
    </Shell>
  );
}
