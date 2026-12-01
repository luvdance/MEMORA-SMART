import { useMemo } from "react";
import { Link, useSearchParams } from "react-router-dom";
import useSEO from "../../../hooks/useSEO";
import Shell, { SiteFooter } from "../../Shell";
import { Notice, Spinner } from "../../Bits";
import { NEWS_TOPICS } from "../../data/study";
import { ArrowRight } from "../../icons";
import { DeskHead, NewsRow, checkedLine } from "../../study/parts";
import { useStudyBoard } from "../../study/useStudy";

const dayLabel = (time) => {
  const day = new Date(time).toDateString();
  const today = new Date();
  if (day === today.toDateString()) return "Today";
  if (day === new Date(today.getTime() - 86400000).toDateString()) return "Yesterday";
  return new Date(time).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" });
};

export default function News() {
  useSEO({
    title: "Nigerian University and Study Abroad News, Daily — Memotify",
    description:
      "University rankings, admissions, student visas, loans and scholarships: the news that changes a Nigerian student's decision, gathered every day.",
  });
  const [params, setParams] = useSearchParams();
  const topic = params.get("topic") || "";
  const { data, error, loading } = useStudyBoard("study", { board: "news" });

  const groups = useMemo(() => {
    const items = (data?.items || []).filter((item) => !topic || item.topics.includes(topic));
    const out = [];
    for (const item of items) {
      const label = dayLabel(item.postedAt);
      if (out.at(-1)?.label !== label) out.push({ label, items: [] });
      out.at(-1).items.push(item);
    }
    return out;
  }, [data, topic]);

  return (
    <Shell wide>
      <DeskHead title="Education news" meta={checkedLine(data?.meta)}>
        Headlines from Nigerian and international publishers about rankings, admissions, visas and funding. Each one
        opens on the publisher's own site.
      </DeskHead>
      <div className="st-wrap">
        <div className="st-tools">
          <div className="mf-filters" role="group" aria-label="Topic">
            {[["", "All"], ...Object.entries(NEWS_TOPICS).map(([id, t]) => [id, t.label])].map(([id, label]) => (
              <button
                key={id}
                type="button"
                className={`mf-pill ${topic === id ? "is-on" : ""}`}
                aria-pressed={topic === id}
                onClick={() => setParams(id ? { topic: id } : {}, { replace: true })}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {topic === "rankings" && (
          <Link to="/memotify/study/rankings" className="st-promo">
            <span>
              <b>Where Nigerian universities stand</b>
              The latest THE and QS tables, and what each school does well
            </span>
            <ArrowRight size={18} weight="bold" />
          </Link>
        )}

        {error && !data && <Notice tone="warn" title="The news did not load">{error.message}</Notice>}
        {loading && !data && <Spinner label="Loading the news" />}
        {data && groups.length === 0 && <Notice title="No stories on this topic yet">Check again later today.</Notice>}

        {groups.map((group) => (
          <section key={group.label} className="st-day">
            <h2 className="st-day__label">{group.label}</h2>
            <div className="st-newslist">
              {group.items.map((item) => <NewsRow key={item.id} item={item} showTopic={!topic} />)}
            </div>
          </section>
        ))}
      </div>
      <SiteFooter />
    </Shell>
  );
}
