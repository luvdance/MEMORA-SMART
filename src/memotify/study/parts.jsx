/* eslint-disable react-refresh/only-export-components -- small shared study helpers live with their components */
import { useState } from "react";
import { NavLink } from "react-router-dom";
import { ago } from "../format";
import { NEWS_TOPICS, SCAM_SIGNS, daysLeft, fullDate, shortDate, windowStatus } from "../data/study";
import { ArrowSquareOut, BookmarkSimple, CalendarPlus, WarningOctagon, WhatsappLogo } from "../icons";
import "./study.css";

export const STUDY_PAGES = [
  { to: "/memotify/study", label: "Overview", end: true },
  { to: "/memotify/study/scholarships", label: "Scholarships" },
  { to: "/memotify/study/admissions", label: "Admissions" },
  { to: "/memotify/study/visas", label: "Visas" },
  { to: "/memotify/study/news", label: "News" },
  { to: "/memotify/study/rankings", label: "Rankings" },
];

/** The dark band at the top of every study page, with the section tabs. */
export function DeskHead({ eyebrow = "Study desk", title, children, meta }) {
  return (
    <header className="st-head">
      <div className="st-head__in">
        <p className="mf-eyebrow">{eyebrow}</p>
        <h1>{title}</h1>
        {children && <p className="st-head__lede">{children}</p>}
        {meta && <p className="st-head__meta">{meta}</p>}
      </div>
      <nav className="st-nav" aria-label="Study desk sections">
        <div className="st-nav__in">
          {STUDY_PAGES.map((page) => (
            <NavLink key={page.to} to={page.to} end={page.end} className="st-nav__link">
              {page.label}
            </NavLink>
          ))}
        </div>
      </nav>
    </header>
  );
}

export function checkedLine(meta, extra = "") {
  if (!meta?.checkedAt) return "Running the first check. The list fills in shortly.";
  return `Checked ${ago(meta.checkedAt)}${extra ? ` · ${extra}` : ""}`;
}

/** The time when the component first rendered: stable across re-renders, as React requires. */
export function useNow() {
  const [now] = useState(() => Date.now());
  return now;
}

/** A deadline set like a ticket stub: date on top, days left below. */
export function DeadlineStub({ deadline, open }) {
  const now = useNow();
  if (deadline && deadline < now - 86400000) {
    return (
      <span className="st-stub st-stub--none">
        <b>{shortDate(deadline)}</b>
        <i>closed</i>
      </span>
    );
  }
  const left = daysLeft(deadline, now);
  if (left === null) {
    return (
      <span className="st-stub st-stub--none">
        <b>{open === "rolling" ? "Rolling" : open === "varies" ? "Varies" : "No date"}</b>
        <i>{open ? "deadline" : "given"}</i>
      </span>
    );
  }
  const tone = left <= 7 ? "hot" : left <= 21 ? "warm" : "cool";
  return (
    <span className={`st-stub st-stub--${tone}`}>
      <b>{shortDate(deadline)}</b>
      <i>{left === 0 ? "today" : left === 1 ? "1 day" : `${left} days`}</i>
    </span>
  );
}

const MONTHS = "JFMAMJJASOND";

/**
 * The next twelve months as a strip, with the window shaded and today at the
 * left edge. A window that runs past the strip is cut at the edge.
 */
export function WindowBar({ window, now = Date.now() }) {
  const status = windowStatus(window, now);
  const start = new Date(now);
  const from = Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), 1);
  const to = Date.UTC(start.getUTCFullYear() + 1, start.getUTCMonth(), 1);
  const pos = (t) => Math.min(100, Math.max(0, ((t - from) / (to - from)) * 100));
  const left = pos(status.opens || from);
  const right = pos(status.closes);
  const today = pos(now);
  const months = Array.from({ length: 12 }, (_, i) => MONTHS[(start.getUTCMonth() + i) % 12]);

  return (
    <div className="st-bar" aria-hidden="true">
      <div className="st-bar__track">
        {right > left && <span className={`st-bar__win st-bar__win--${status.state}`} style={{ left: `${left}%`, width: `${right - left}%` }} />}
        <span className="st-bar__now" style={{ left: `${today}%` }} />
      </div>
      <div className="st-bar__months">
        {months.map((m, i) => (
          <span key={i}>{m}</span>
        ))}
      </div>
    </div>
  );
}

/** "Open · closes 13 Jan 2027 · 43 days left", in words a phone can fit. */
export function statusText(window, now = Date.now()) {
  const s = windowStatus(window, now);
  const usual = window.usual ? "Usual window. " : "";
  if (s.state === "open") return { tone: s.days <= 14 ? "hot" : "open", label: "Open", text: `${usual}Closes ${fullDate(s.closes)}, ${s.days === 1 ? "1 day" : `${s.days} days`} left` };
  if (s.state === "closed") return { tone: "closed", label: "Closed", text: `${usual}Closed on ${fullDate(s.closes)}` };
  return { tone: s.state, label: s.state === "soon" ? "Opens soon" : "Later", text: `${usual}Opens ${fullDate(s.opens)}, closes ${fullDate(s.closes)}` };
}

/* ── Actions ─────────────────────────────────────────────────────────── */

const icsDate = (t) => new Date(t).toISOString().slice(0, 10).replace(/-/g, "");
const icsText = (text) => String(text).replace(/[\\,;]/g, (c) => `\\${c}`).replace(/\n/g, "\\n");

/** A calendar file with an all-day event on the deadline and a reminder a week before. */
export function downloadIcs({ title, deadline, url }) {
  const day = icsDate(deadline);
  const next = icsDate(deadline + 86400000);
  const body = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Memotify//Study desk//EN",
    "BEGIN:VEVENT",
    `UID:${day}-${Math.random().toString(36).slice(2)}@memotify`,
    `DTSTAMP:${new Date().toISOString().replace(/[-:]/g, "").slice(0, 15)}Z`,
    `DTSTART;VALUE=DATE:${day}`,
    `DTEND;VALUE=DATE:${next}`,
    `SUMMARY:${icsText(`Deadline: ${title}`)}`,
    `DESCRIPTION:${icsText(`Check the exact closing time on the official page.\n${url}`)}`,
    `URL:${url}`,
    "BEGIN:VALARM",
    "TRIGGER:-P7D",
    "ACTION:DISPLAY",
    `DESCRIPTION:${icsText(`One week left: ${title}`)}`,
    "END:VALARM",
    "END:VEVENT",
    "END:VCALENDAR",
  ].join("\r\n");
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([body], { type: "text/calendar" }));
  link.download = `${title.slice(0, 40).replace(/[^a-z0-9]+/gi, "-")}.ics`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

export function whatsappLink(title, deadline, url) {
  const when = deadline ? ` Deadline: ${fullDate(deadline)}.` : "";
  return `https://wa.me/?text=${encodeURIComponent(`${title}.${when} ${url}`)}`;
}

/** Save, calendar, share and the official link, in one row that wraps on a phone. */
export function StudyActions({ id, title, deadline, url, saved, onSave, busy, linkLabel = "Read the full call" }) {
  return (
    <div className="st-acts">
      <a className="mf-btn mf-btn--small" href={url} target="_blank" rel="noopener noreferrer">
        {linkLabel} <ArrowSquareOut size={15} weight="bold" />
      </a>
      {onSave && (
        <button type="button" className={`st-act ${saved ? "is-on" : ""}`} onClick={() => onSave(id)} disabled={busy} aria-pressed={saved}>
          <BookmarkSimple size={17} weight={saved ? "fill" : "regular"} /> {saved ? "Saved to Tracker" : "Save deadline"}
        </button>
      )}
      {deadline && (
        <button type="button" className="st-act" onClick={() => downloadIcs({ title, deadline, url })}>
          <CalendarPlus size={17} /> Add to calendar
        </button>
      )}
      <a className="st-act" href={whatsappLink(title, deadline, url)} target="_blank" rel="noopener noreferrer">
        <WhatsappLogo size={17} /> Share
      </a>
    </div>
  );
}

export function ScamBox() {
  return (
    <aside className="st-scam">
      <WarningOctagon size={24} weight="duotone" />
      <div>
        <strong>Three rules that keep your money safe</strong>
        <ul>
          {SCAM_SIGNS.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
      </div>
    </aside>
  );
}

/** One headline. Opens the publisher's page; the story is theirs, not ours. */
export function NewsRow({ item, showTopic = true }) {
  return (
    <a className="st-news" href={item.url} target="_blank" rel="noopener noreferrer">
      <span className="st-news__meta">
        {item.publisher && <b>{item.publisher}</b>}
        <span>{ago(item.postedAt)}</span>
        {showTopic && item.topics?.[0] && <span className="st-news__topic">{NEWS_TOPICS[item.topics[0]]?.label}</span>}
      </span>
      <span className="st-news__head">{item.headline}</span>
    </a>
  );
}
