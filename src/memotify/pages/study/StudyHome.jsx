import { Link } from "react-router-dom";
import useSEO from "../../../hooks/useSEO";
import Shell, { SiteFooter } from "../../Shell";
import { Notice, Spinner } from "../../Bits";
import { ADMISSIONS, windowStatus } from "../../data/study";
import { useLoad } from "../../api";
import { ArrowRight } from "../../icons";
import Doors from "../../study/Doors";
import ScholarshipRow from "../../study/ScholarshipRow";
import { DeskHead, NewsRow, ScamBox, WindowBar, checkedLine, statusText, useNow } from "../../study/parts";
import { useSavedDeadlines, useStaleRefresh } from "../../study/useStudy";

/** /memotify/study: today's study desk on one screen. */
export default function StudyHome() {
  useSEO({
    title: "Study Desk: Scholarships, Admissions and Visas for Nigerians — Memotify",
    description:
      "Scholarships open to Nigerians, admission windows, student visa rules and education news, checked every day.",
  });
  const { data, error, loading, reload } = useLoad("study-home");
  useStaleRefresh(data?.meta, reload);
  const saves = useSavedDeadlines();

  const now = useNow();
  const openWindows = ADMISSIONS.map((w) => ({ ...w, status: windowStatus(w, now) }))
    .filter((w) => w.status.state === "open")
    .sort((a, b) => a.status.closes - b.status.closes)
    .slice(0, 3);

  return (
    <Shell wide>
      <DeskHead title="Study, at home or abroad" meta={checkedLine(data?.meta)}>
        Scholarships you can apply for, admission windows that are open, the visa rules that apply to Nigerians, and
        the news that should change your plans. Read again every day.
      </DeskHead>

      <div className="st-wrap">
        {error && !data && <Notice tone="warn" title="The study desk did not load">{error.message}</Notice>}
        {loading && !data && <Spinner label="Loading the study desk" />}
        <Doors home={data} />

        {data?.scholarships?.closingSoon?.length > 0 && (
          <section className="st-sect">
            <h2>Scholarships closing soonest</h2>
            <div className="st-list">
              {data.scholarships.closingSoon.map((item) => (
                <ScholarshipRow key={item.id} item={item} saved={saves.ids.has(item.id)} onSave={saves.toggle} busy={saves.busy === item.id} />
              ))}
            </div>
            <Link className="mf-more" to="/memotify/study/scholarships">
              All {data.scholarships.total} scholarships <ArrowRight size={17} weight="bold" />
            </Link>
          </section>
        )}

        {openWindows.length > 0 && (
          <section className="st-sect">
            <h2>Admission windows closing next</h2>
            <div className="st-cards">
              {openWindows.map((w) => {
                const st = statusText(w);
                return (
                  <Link key={w.id} to="/memotify/study/admissions" className="st-card st-card--link">
                    <header className="st-card__head">
                      <span className="st-code">{w.code}</span>
                      <div>
                        <h3>{w.title}</h3>
                        <p>{w.country}</p>
                      </div>
                      <span className={`st-state st-state--${st.tone}`}>{st.label}</span>
                    </header>
                    <WindowBar window={w} />
                    <p className="st-card__when">{st.text}</p>
                  </Link>
                );
              })}
            </div>
          </section>
        )}

        {data?.news?.length > 0 && (
          <section className="st-sect">
            <h2>In the news</h2>
            <div className="st-newslist">
              {data.news.map((item) => <NewsRow key={item.id} item={item} />)}
            </div>
            <Link className="mf-more" to="/memotify/study/news">
              All education news <ArrowRight size={17} weight="bold" />
            </Link>
          </section>
        )}

        <ScamBox />
      </div>
      <SiteFooter />
    </Shell>
  );
}
