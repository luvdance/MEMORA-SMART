import { Link } from "react-router-dom";
import { VISAS } from "../data/study";
import { AirplaneTilt, ArrowRight, CalendarCheck, Newspaper, Student } from "../icons";
import "./study.css";

const fmt = (n) => Number(n || 0).toLocaleString("en-US");

/**
 * The four study boards as doors, each with today's figure. Used on the
 * Memotify landing page and on the Study overview.
 */
export default function Doors({ home }) {
  const paused = VISAS.filter((v) => v.status === "paused").map((v) => v.country);
  const s = home?.scholarships;
  const doors = [
    {
      to: "/memotify/study/scholarships",
      icon: Student,
      title: "Scholarships",
      figure: s ? fmt(s.total) : "–",
      unit: "open calls",
      line: s ? `${fmt(s.fullyFunded)} fully funded · ${fmt(s.closingWeek)} close this week` : "Read every morning",
    },
    {
      to: "/memotify/study/admissions",
      icon: CalendarCheck,
      title: "Admissions",
      figure: home ? fmt(home.admissions.open) : "–",
      unit: "windows open",
      line: "JAMB, UCAS, Common App, Europe and more",
    },
    {
      to: "/memotify/study/visas",
      icon: AirplaneTilt,
      title: "Visas",
      figure: String(VISAS.length),
      unit: "countries tracked",
      line: paused.length ? `Paused for Nigerians: ${paused.join(", ")}` : "Fees, money to show, work rights",
      warn: paused.length > 0,
    },
    {
      to: "/memotify/study/news",
      icon: Newspaper,
      title: "News and rankings",
      word: "Updated daily",
      line: "Where Nigerian schools stand, and what changed",
    },
  ];

  return (
    <div className="st-doors">
      {doors.map((d) => (
        <Link key={d.to} to={d.to} className="st-door">
          <span className="st-door__top">
            <d.icon size={24} weight="duotone" />
            <b>{d.title}</b>
            <ArrowRight size={16} weight="bold" className="st-door__go" />
          </span>
          {d.word ? (
            <span className="st-door__fig st-door__fig--word">{d.word}</span>
          ) : (
            <span className="st-door__fig">
              {d.figure} <small>{d.unit}</small>
            </span>
          )}
          <span className={`st-door__line ${d.warn ? "is-warn" : ""}`}>{d.line}</span>
        </Link>
      ))}
    </div>
  );
}
