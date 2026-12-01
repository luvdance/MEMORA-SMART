import { useState } from "react";
import { FUNDING, STUDY_LEVELS, fullDate } from "../data/study";
import { ago, isNew } from "../format";
import { CaretDown, MapPin, Warning } from "../icons";
import { DeadlineStub, StudyActions } from "./parts";

/**
 * One scholarship call. A row that opens in place: people scan forty of these
 * on a phone, and leaving the list to read one loses their place.
 */
export default function ScholarshipRow({ item, saved, onSave, busy }) {
  const [open, setOpen] = useState(false);
  const panel = `sc-${item.id}`;

  return (
    <article className={`st-row ${open ? "is-open" : ""}`}>
      <button type="button" className="st-row__main" aria-expanded={open} aria-controls={panel} onClick={() => setOpen(!open)}>
        <DeadlineStub deadline={item.deadline} open={item.open} />
        <span className="st-row__body">
          <span className="st-row__title">{item.title}</span>
          <span className="st-row__facts">
            {item.place && (
              <span className="st-row__place">
                <MapPin size={13} weight="fill" /> {item.place}
              </span>
            )}
            {item.levels.map((level) => (
              <span key={level} className="st-level">{STUDY_LEVELS[level]?.short}</span>
            ))}
            {item.funding !== "unknown" && <span className={`st-fund st-fund--${item.funding}`}>{FUNDING[item.funding].label}</span>}
          </span>
          <span className="st-row__src">
            {isNew(item.firstSeen) && <b>New</b>}
            {item.site ? `via ${item.site}` : ""}
            {item.postedAt ? ` · posted ${ago(item.postedAt)}` : ""}
          </span>
        </span>
        <CaretDown size={18} className="st-row__caret" />
      </button>

      {open && (
        <div className="st-row__more" id={panel}>
          {item.fee && (
            <p className="st-row__warn">
              <Warning size={17} weight="fill" /> This call mentions a fee to apply. Real scholarships rarely charge one, so check the official site before you pay.
            </p>
          )}
          {item.summary && <p className="st-row__sum">{item.summary}</p>}
          <dl className="st-row__dl">
            <div>
              <dt>Deadline</dt>
              <dd>{item.deadline ? fullDate(item.deadline) : item.open === "rolling" ? "Open until filled" : item.open === "varies" ? "Differs by course" : "Not stated in the call"}</dd>
            </div>
            <div>
              <dt>Funding</dt>
              <dd>{FUNDING[item.funding].label}</dd>
            </div>
          </dl>
          <p className="st-row__note">
            We read this call from {item.site || "a scholarship site"}. Confirm the deadline and who can apply on the provider's own page before you start.
          </p>
          <StudyActions id={item.id} title={item.title} deadline={item.deadline} url={item.url} saved={saved} onSave={onSave} busy={busy} />
        </div>
      )}
    </article>
  );
}
