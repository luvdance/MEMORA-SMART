import { useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import useSEO from "../../../hooks/useSEO";
import Shell, { SiteFooter } from "../../Shell";
import { Notice, Spinner } from "../../Bits";
import { RECURRING, STUDY_LEVELS, windowStatus } from "../../data/study";
import { MagnifyingGlass, X } from "../../icons";
import ScholarshipRow from "../../study/ScholarshipRow";
import { DeskHead, ScamBox, StudyActions, WindowBar, checkedLine, statusText, useNow } from "../../study/parts";
import { useSavedDeadlines, useStudyBoard } from "../../study/useStudy";

const DAY = 86400000;
const LEVEL_TABS = [
  ["", "All"],
  ["postgraduate", "Postgraduate"],
  ["undergraduate", "Undergraduate"],
  ["secondary", "Secondary"],
  ["programme", "Fellowships"],
];

export default function Scholarships() {
  useSEO({
    title: "Scholarships Open to Nigerians, Updated Daily — Memotify",
    description:
      "Postgraduate, undergraduate and secondary school scholarships that Nigerians can apply for now, sorted by deadline and checked every day.",
  });
  const [params, setParams] = useSearchParams();
  const level = params.get("level") || "";
  const full = params.get("funded") === "1";
  const soon = params.get("soon") === "1";
  const place = params.get("place") || "";
  const [q, setQ] = useState("");
  const now = useNow();

  const { data, error, loading } = useStudyBoard("study", { board: "scholarships" });
  const saves = useSavedDeadlines();

  const set = (key, value) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    setParams(next, { replace: true });
  };

  const items = useMemo(() => data?.items || [], [data]);
  const places = useMemo(
    () => [...new Set(items.map((item) => item.place).filter(Boolean))].sort(),
    [items]
  );
  const shown = useMemo(() => {
    const words = q.toLowerCase().split(/\s+/).filter(Boolean);
    return items.filter((item) => {
      if (level && !item.levels.includes(level)) return false;
      if (full && item.funding !== "full") return false;
      if (soon && !(item.deadline && item.deadline - now <= 14 * DAY)) return false;
      if (place && item.place !== place) return false;
      const hay = `${item.title} ${item.place} ${item.summary}`.toLowerCase();
      return words.every((word) => hay.includes(word));
    });
  }, [items, level, full, soon, place, q, now]);

  const filtered = Boolean(level || full || soon || place || q);
  const plan = RECURRING.filter((p) => !level || p.level === level || level === "programme");

  return (
    <Shell wide>
      <DeskHead title="Scholarships" meta={checkedLine(data?.meta, data ? `${items.length} open calls` : "")}>
        Calls that Nigerians can apply for today, with the closest deadline first. We drop a call when its deadline passes
        or when it is only for citizens of another country.
      </DeskHead>

      <div className="st-wrap">
        <div className="st-tools">
          <label className="mf-search">
            <MagnifyingGlass size={19} />
            <input
              type="search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search a course, country or university"
              aria-label="Search scholarships"
            />
          </label>
          <div className="mf-filters" role="group" aria-label="Level of study">
            {LEVEL_TABS.map(([id, label]) => (
              <button key={id} type="button" className={`mf-pill ${level === id ? "is-on" : ""}`} onClick={() => set("level", id)} aria-pressed={level === id}>
                {label}
              </button>
            ))}
          </div>
          <div className="mf-filters">
            <button type="button" className={`mf-pill ${full ? "is-on" : ""}`} onClick={() => set("funded", full ? "" : "1")} aria-pressed={full}>
              Fully funded
            </button>
            <button type="button" className={`mf-pill ${soon ? "is-on" : ""}`} onClick={() => set("soon", soon ? "" : "1")} aria-pressed={soon}>
              Closing in 14 days
            </button>
            <select className="mf-pill mf-pill--select" value={place} onChange={(e) => set("place", e.target.value)} aria-label="Where you will study">
              <option value="">Any country</option>
              {places.map((name) => (
                <option key={name} value={name}>{name}</option>
              ))}
            </select>
          </div>
          {filtered && (
            <button
              type="button"
              className="mf-clear"
              onClick={() => {
                setQ("");
                setParams(new URLSearchParams(), { replace: true });
              }}
            >
              <X size={14} weight="bold" /> Clear filters
            </button>
          )}
        </div>

        {saves.error && <Notice tone="warn">{saves.error}</Notice>}
        {error && !data && <Notice tone="warn" title="The scholarships did not load">{error.message}</Notice>}
        {loading && !data && <Spinner label="Loading scholarships" />}

        {data && (
          <>
            <p className="mf-count">
              <span>
                {shown.length} {shown.length === 1 ? "call" : "calls"}
                {filtered ? ` of ${items.length}` : ""}
              </span>
              <span className="mf-count__checked">Closest deadline first</span>
            </p>
            {shown.length > 0 ? (
              <div className="st-list">
                {shown.map((item) => (
                  <ScholarshipRow key={item.id} item={item} saved={saves.ids.has(item.id)} onSave={saves.toggle} busy={saves.busy === item.id} />
                ))}
              </div>
            ) : (
              <EmptyBoard level={level} />
            )}
          </>
        )}

        <section className="st-sect">
          <h2>Programmes that open every year</h2>
          <p>
            Big awards follow the same calendar each year. Save one and the Tracker reminds you when it is close. The
            dates below are the usual window, so confirm them on the official page.
          </p>
          <div className="st-cards">
            {plan.map((p) => {
              const st = statusText(p);
              return (
                <article key={p.id} className="st-card">
                  <header className="st-card__head">
                    <div>
                      <h3>{p.name}</h3>
                      <p>{p.where} · {STUDY_LEVELS[p.level].label}</p>
                    </div>
                    <span className={`st-state st-state--${st.tone}`}>{st.label}</span>
                  </header>
                  <WindowBar window={p} />
                  <p className="st-card__when">{st.text}</p>
                  <p className="st-card__text">{p.text}</p>
                  <StudyActions
                    id={p.id}
                    title={p.name}
                    deadline={windowStatus(p).closes}
                    url={p.url}
                    linkLabel="Official page"
                    saved={saves.ids.has(p.id)}
                    onSave={saves.toggle}
                    busy={saves.busy === p.id}
                  />
                </article>
              );
            })}
          </div>
        </section>

        <ScamBox />
      </div>
      <SiteFooter />
    </Shell>
  );
}

function EmptyBoard({ level }) {
  if (level === "secondary") {
    return (
      <Notice title="No secondary school calls are open today">
        Most secondary school scholarships in Nigeria come from state governments, oil companies and banks, and they open
        for a few weeks at a time. We add each one the day it appears. Meanwhile, the{" "}
        <Link className="mf-link" to="/memotify/study/news?topic=funding">funding news</Link> often reports them first.
      </Notice>
    );
  }
  return <Notice title="Nothing matches these filters">Try fewer filters, or check back tomorrow: the board is read again every day.</Notice>;
}
