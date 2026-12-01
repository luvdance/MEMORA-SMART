import useSEO from "../../../hooks/useSEO";
import Shell, { SiteFooter } from "../../Shell";
import { CHECKED_ON, VISAS, WORK_ROUTES, fullDate } from "../../data/study";
import { ArrowSquareOut, CaretDown } from "../../icons";
import { DeskHead, NewsRow, ScamBox } from "../../study/parts";
import { useStudyBoard } from "../../study/useStudy";

const STATUS = {
  open: "Open",
  tight: "Harder",
  paused: "Paused",
};

export default function Visas() {
  useSEO({
    title: "Student Visa Rules for Nigerians: UK, US, Canada and More — Memotify",
    description:
      "Which student visas are open to Nigerians today, what they cost, how much money you must show, and what changed recently.",
  });
  const news = useStudyBoard("study", { board: "news" });
  const visaNews = (news.data?.items || []).filter((item) => item.topics.includes("visas")).slice(0, 10);
  const checked = fullDate(new Date(CHECKED_ON).getTime());

  return (
    <Shell wide>
      <DeskHead title="Visa board" meta={`Rules checked ${checked} · news updated daily`}>
        Where each student visa stands for Nigerian applicants today, what it costs, and the mistakes that get people
        refused. Fees change, so open the official page before you pay anything.
      </DeskHead>

      <div className="st-wrap">
        <section className="st-sect st-sect--tight">
          <h2>Status today</h2>
          <div className="st-status">
            {VISAS.map((v) => (
              <a key={v.id} href={`#visa-${v.id}`} className="st-status__row">
                <span className="st-code">{v.code}</span>
                <span className="st-status__name">
                  <b>{v.country}</b>
                  <span>{v.route}</span>
                </span>
                <span className={`st-state st-state--${v.status}`}>{STATUS[v.status]}</span>
              </a>
            ))}
          </div>
        </section>

        <section className="st-sect st-sect--tight">
          <h2>Country by country</h2>
          <div className="st-visas">
            {VISAS.map((v) => (
              <details key={v.id} id={`visa-${v.id}`} className={`st-visa st-visa--${v.status}`} open={v.status === "paused"}>
                <summary>
                  <span className="st-code">{v.code}</span>
                  <span className="st-visa__sum">
                    <b>{v.headline}</b>
                    <span>{v.country} · {v.route}</span>
                  </span>
                  <CaretDown size={18} className="st-visa__caret" />
                </summary>
                <div className="st-visa__body">
                  <p>{v.summary}</p>
                  <dl className="st-facts">
                    {v.facts.map(([label, value]) => (
                      <div key={label}>
                        <dt>{label}</dt>
                        <dd>{value}</dd>
                      </div>
                    ))}
                  </dl>
                  <h3>What Nigerian applicants should know</h3>
                  <ul className="st-tips">
                    {v.tips.map((tip) => <li key={tip}>{tip}</li>)}
                  </ul>
                  <p className="st-visa__foot">
                    <a className="mf-link" href={v.url} target="_blank" rel="noopener noreferrer">
                      Official page <ArrowSquareOut size={14} weight="bold" />
                    </a>
                    <span>Checked {checked}</span>
                  </p>
                </div>
              </details>
            ))}
          </div>
        </section>

        <section className="st-sect">
          <h2>Going abroad to work instead</h2>
          <p>These routes need a job offer, a points score or proof of talent, not a university place.</p>
          <div className="st-routes">
            {WORK_ROUTES.map((r) => (
              <a key={r.id} className="st-route" href={r.url} target="_blank" rel="noopener noreferrer">
                <span className="st-route__where">{r.country}</span>
                <b>{r.route}</b>
                <span>{r.text}</span>
              </a>
            ))}
          </div>
        </section>

        {visaNews.length > 0 && (
          <section className="st-sect">
            <h2>Visa news</h2>
            <p>Rule changes and embassy notices from the last two weeks.</p>
            <div className="st-newslist">
              {visaNews.map((item) => <NewsRow key={item.id} item={item} showTopic={false} />)}
            </div>
          </section>
        )}

        <ScamBox />
      </div>
      <SiteFooter />
    </Shell>
  );
}
