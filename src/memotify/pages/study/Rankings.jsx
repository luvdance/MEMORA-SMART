import { Link } from "react-router-dom";
import useSEO from "../../../hooks/useSEO";
import Shell, { SiteFooter } from "../../Shell";
import {
  CHECKED_ON, DESTINATIONS, NIGERIAN_PROFILES, RANKING_NOTES, RANKING_TABLES, SUBJECT_GUIDE, fullDate,
} from "../../data/study";
import { ArrowRight, ArrowSquareOut } from "../../icons";
import { DeskHead, NewsRow } from "../../study/parts";
import { useStudyBoard } from "../../study/useStudy";

export default function Rankings() {
  useSEO({
    title: "Where Nigerian Universities Rank, and Where to Study Abroad — Memotify",
    description:
      "Nigerian universities in the THE and QS world tables, what each does well, and which countries are strongest for each subject.",
  });
  const news = useStudyBoard("study", { board: "news" });
  const latest = (news.data?.items || [])
    .filter((item) => item.topics.includes("rankings") || item.topics.includes("recognition"))
    .slice(0, 6);
  const [the] = RANKING_TABLES;

  return (
    <Shell wide>
      <DeskHead title="Where schools stand" meta={`Tables checked ${fullDate(new Date(CHECKED_ON).getTime())}`}>
        How Nigerian universities rank against the world, what each strong school does well and badly, and where
        abroad each subject is taught best.
      </DeskHead>

      <div className="st-wrap">
        <section className="st-sect st-sect--tight">
          <div className="st-tally">
            <div><b>29</b><span>Nigerian universities in the THE 2027 table</span></div>
            <div><b>801+</b><span>Best band any Nigerian school reached</span></div>
            <div><b>0</b><span>Nigerian schools in the QS top 1000</span></div>
          </div>
        </section>

        {RANKING_TABLES.map((table) => (
          <section key={table.id} className="st-sect">
            <h2>{table.name}</h2>
            <p>Published {table.published}. {table.summary}</p>
            <div className="st-table" role="table" aria-label={table.name}>
              <div className="st-table__row st-table__row--head" role="row">
                <span role="columnheader">University</span>
                <span role="columnheader">World band</span>
              </div>
              {table.rows.map(([name, band, note]) => (
                <div key={name} className="st-table__row" role="row">
                  <span role="cell">
                    {name}
                    {note && <i>{note}</i>}
                  </span>
                  <b role="cell">{band}</b>
                </div>
              ))}
            </div>
            <a className="mf-link st-src" href={table.url} target="_blank" rel="noopener noreferrer">
              See the full table <ArrowSquareOut size={14} weight="bold" />
            </a>
          </section>
        ))}

        <section className="st-sect">
          <h2>Strengths and weaknesses</h2>
          <p>What the {the.name.split(" (")[0]} scores say about the strongest Nigerian universities.</p>
          <div className="st-cards st-cards--two">
            {NIGERIAN_PROFILES.map((p) => (
              <article key={p.name} className="st-card st-sw">
                <h3>{p.name}</h3>
                <p><b className="st-sw__up">Strong</b>{p.strong}</p>
                <p><b className="st-sw__down">Weak</b>{p.weak}</p>
              </article>
            ))}
          </div>
        </section>

        <section className="st-sect st-sect--paper">
          <h2>What a ranking does not tell you</h2>
          <ol className="st-notes">
            {RANKING_NOTES.map((note) => <li key={note}>{note}</li>)}
          </ol>
        </section>

        <section className="st-sect">
          <h2>Studying abroad: where each country is strong</h2>
          <p>Based on long-standing subject strength, cost and the rules for staying on after you graduate.</p>
          <div className="st-dest">
            {DESTINATIONS.map((d) => (
              <article key={d.code} className="st-dest__item">
                <header>
                  <span className="st-code">{d.code}</span>
                  <h3>{d.country}</h3>
                  <span className={`st-cost st-cost--${d.cost.toLowerCase()}`}>{d.cost} cost</span>
                </header>
                <p><b className="st-sw__up">Strong</b>{d.strong}</p>
                <p><b className="st-sw__down">Watch</b>{d.weak}</p>
              </article>
            ))}
          </div>
        </section>

        <section className="st-sect">
          <h2>Where should I study my subject?</h2>
          <dl className="st-guide">
            {SUBJECT_GUIDE.map(([subject, answer]) => (
              <div key={subject}>
                <dt>{subject}</dt>
                <dd>{answer}</dd>
              </div>
            ))}
          </dl>
          <Link className="mf-more" to="/memotify/study/visas">
            Check the visa rules for each country <ArrowRight size={17} weight="bold" />
          </Link>
        </section>

        {latest.length > 0 && (
          <section className="st-sect">
            <h2>Latest on rankings and recognition</h2>
            <div className="st-newslist">
              {latest.map((item) => <NewsRow key={item.id} item={item} showTopic={false} />)}
            </div>
            <Link className="mf-more" to="/memotify/study/news?topic=rankings">
              All rankings news <ArrowRight size={17} weight="bold" />
            </Link>
          </section>
        )}
      </div>
      <SiteFooter />
    </Shell>
  );
}
