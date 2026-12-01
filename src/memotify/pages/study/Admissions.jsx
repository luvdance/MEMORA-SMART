import { useMemo } from "react";
import { useSearchParams } from "react-router-dom";
import useSEO from "../../../hooks/useSEO";
import Shell, { SiteFooter } from "../../Shell";
import { Notice } from "../../Bits";
import { ADMISSIONS, CHECKED_ON, fullDate, windowStatus } from "../../data/study";
import { Warning } from "../../icons";
import { DeskHead, NewsRow, StudyActions, WindowBar, statusText, useNow } from "../../study/parts";
import { useSavedDeadlines, useStudyBoard } from "../../study/useStudy";

const LEVELS = [
  ["", "All"],
  ["ug", "Undergraduate"],
  ["pg", "Postgraduate"],
];

const GROUPS = [
  ["open", "Open now", "Sorted by the closing date."],
  ["soon", "Opening in the next 60 days", "Get your documents ready before these open."],
  ["later", "Later in the year", "Plan for these now. Transcripts and English tests take weeks."],
];

export default function Admissions() {
  useSEO({
    title: "Admission Windows: JAMB, UCAS, Common App and More — Memotify",
    description:
      "Which university application windows are open today, in Nigeria and abroad, and how many days are left on each.",
  });
  const [params, setParams] = useSearchParams();
  const level = params.get("level") || "";
  const country = params.get("country") || "";
  const saves = useSavedDeadlines();
  const news = useStudyBoard("study", { board: "news" });

  const set = (key, value) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    setParams(next, { replace: true });
  };

  const now = useNow();
  const countries = [...new Set(ADMISSIONS.map((w) => w.country))];
  const windows = useMemo(
    () =>
      ADMISSIONS.filter((w) => (!level || w.level === level || w.level === "both") && (!country || w.country === country))
        .map((w) => ({ ...w, status: windowStatus(w, now) }))
        .sort((a, b) => (a.status.state === "open" ? a.status.closes - b.status.closes : a.status.opens - b.status.opens)),
    [level, country, now]
  );
  const openCount = windows.filter((w) => w.status.state === "open").length;
  const nigeriaNews = (news.data?.items || []).filter((item) => item.topics.includes("admissions")).slice(0, 8);

  return (
    <Shell wide>
      <DeskHead title="Admission windows" meta={`${openCount} open today · dates checked ${fullDate(new Date(CHECKED_ON).getTime())}`}>
        When each application opens and closes, in Nigeria and in the countries Nigerians apply to most. Exact dates
        are for this cycle. A usual window repeats every year, so confirm it on the official page.
      </DeskHead>

      <div className="st-wrap">
        <div className="st-tools">
          <div className="mf-filters" role="group" aria-label="Level">
            {LEVELS.map(([id, label]) => (
              <button key={id} type="button" className={`mf-pill ${level === id ? "is-on" : ""}`} onClick={() => set("level", id)} aria-pressed={level === id}>
                {label}
              </button>
            ))}
            <select className="mf-pill mf-pill--select" value={country} onChange={(e) => set("country", e.target.value)} aria-label="Country">
              <option value="">Every country</option>
              {countries.map((name) => (
                <option key={name} value={name}>{name}</option>
              ))}
            </select>
          </div>
        </div>
        {saves.error && <Notice tone="warn">{saves.error}</Notice>}

        {GROUPS.map(([state, title, hint]) => {
          const list = windows.filter((w) => w.status.state === state);
          if (!list.length) return null;
          return (
            <section key={state} className="st-sect st-sect--tight">
              <h2>{title} <span className="st-sect__n">{list.length}</span></h2>
              <p>{hint}</p>
              <div className="st-cards">
                {list.map((w) => <WindowCard key={w.id} w={w} saves={saves} />)}
              </div>
            </section>
          );
        })}

        {nigeriaNews.length > 0 && (
          <section className="st-sect">
            <h2>Admission news from Nigerian schools</h2>
            <p>Admission lists, screening dates and JAMB notices, newest first.</p>
            <div className="st-newslist">
              {nigeriaNews.map((item) => <NewsRow key={item.id} item={item} showTopic={false} />)}
            </div>
          </section>
        )}
      </div>
      <SiteFooter />
    </Shell>
  );
}

function WindowCard({ w, saves }) {
  const st = statusText(w);
  return (
    <article className="st-card">
      <header className="st-card__head">
        <span className="st-code">{w.code}</span>
        <div>
          <h3>{w.title}</h3>
          <p>{w.country} · {w.body}</p>
        </div>
        <span className={`st-state st-state--${st.tone}`}>{st.label}</span>
      </header>
      <WindowBar window={w} />
      <p className="st-card__when">{st.text}</p>
      {w.alert && (
        <p className="st-card__alert">
          <Warning size={16} weight="fill" /> {w.alert}
        </p>
      )}
      <p className="st-card__text">{w.note}</p>
      <StudyActions
        id={w.id}
        title={w.title}
        deadline={w.status.closes}
        url={w.url}
        linkLabel="Official page"
        saved={saves.ids.has(w.id)}
        onSave={saves.toggle}
        busy={saves.busy === w.id}
      />
    </article>
  );
}
