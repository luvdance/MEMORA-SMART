import { Link } from "react-router-dom";
import useSEO from "../hooks/useSEO";
import routeMeta from "../seo/routeMeta";
import { useAuth } from "../context/AuthContext";
import { authPathFor } from "../utils/authReturn";
import "./PilotLandingPage.css";

// The app itself: signed-in users only (the dashboard is a protected route).
const APP = "/dashboard/project-pilot";
// Signed out: create an account first, then land in the app.
const SIGN_UP = `${authPathFor(APP)}&mode=signup`;
const LOG_IN = authPathFor(APP);

const STEPS = [
  {
    n: "1",
    title: "Open your .docx",
    text: "Drop in the Word file of your project. It is read in your browser and never uploaded.",
  },
  {
    n: "2",
    title: "Check the rules",
    text: "Start from your department's usual style, then change the font, spacing, margins or numbering to match your handbook.",
  },
  {
    n: "3",
    title: "Download and update",
    text: "Download the formatted Word file. When Word asks to update fields, choose Yes, and the contents pages fill in.",
  },
];

const WORK = [
  ["Chapters and headings", "Finds CHAPTER ONE, its title and numbered headings such as 2.3.1, and gives each level one consistent style."],
  ["Preliminary pages", "Recognises the title page, declaration, certification, dedication, acknowledgement and abstract."],
  ["Page numbers", "Roman numerals for the preliminary pages, 1, 2, 3 from Chapter One, and no number on the title page."],
  ["Table of contents", "Builds a real Word contents field, plus lists of tables and figures from your captions."],
  ["Tables and figures", "Centres them, fits them inside the margins and keeps each caption on the same page as its table."],
  ["References", "Sets a hanging indent, sorts the list and flags entries with no year or a duplicate."],
  ["Page breaks", "Starts each chapter on a new page and keeps a heading with the paragraph after it."],
  ["Clean-up", "Removes stray blank lines, double spaces, coloured text and mixed fonts."],
];

const CHECKS = [
  "Chapters out of order",
  "A heading number skipped or used twice",
  "Table and figure captions out of sequence",
  "A heading left alone at the bottom of a page",
  "Blank or nearly empty pages",
  "References with no year, or listed twice",
];

export default function PilotLandingPage() {
  useSEO(routeMeta["/project-pilot"]);
  const { user } = useAuth();
  const go = user ? APP : SIGN_UP;

  return (
    <div className="pl">
      <header className="pl-nav">
        <div className="pl-wrap pl-nav__inner">
          <Link to="/project-pilot" className="pl-brand">
            <span className="pl-brand__mark" aria-hidden="true">¶</span>
            <span>
              <strong>Project Pilot</strong>
              <small>by Memora Smart</small>
            </span>
          </Link>
          <nav className="pl-nav__links">
            <a href="#how">How it works</a>
            <a href="#what">What it formats</a>
            <a href="#checks">Checks</a>
          </nav>
          <Link to={go} className="pl-btn pl-btn--primary">{user ? "Open Project Pilot" : "Sign up free"}</Link>
        </div>
      </header>

      <main>
        <section className="pl-hero">
          <div className="pl-wrap pl-hero__grid">
            <div>
              <p className="pl-kicker">For final-year projects, theses and long reports</p>
              <h1>Format your project the way your department expects.</h1>
              <p className="pl-lead">
                Project Pilot reads your Word document, works out its chapters, headings,
                tables and references, and applies one consistent set of rules to every page.
                A 150-page project takes a few seconds.
              </p>
              <div className="pl-hero__actions">
                <Link to={go} className="pl-btn pl-btn--primary pl-btn--lg">{user ? "Format a document" : "Sign up and format"}</Link>
                <a href="#how" className="pl-btn pl-btn--ghost pl-btn--lg">See how it works</a>
              </div>
              <p className="pl-note">
                Works with .docx files. Your file stays on your device.
                {!user && (
                  <>
                    {" "}A free Memora Smart account is needed. Have one? <Link to={LOG_IN}>Log in</Link>.
                  </>
                )}
              </p>
            </div>

            <figure className="pl-sheet" aria-label="Example of a formatted chapter page">
              <div className="pl-sheet__page">
                <p className="pl-sheet__chapter">CHAPTER ONE</p>
                <p className="pl-sheet__title">INTRODUCTION</p>
                <p className="pl-sheet__h">1.1&nbsp;&nbsp;Background to the Study</p>
                <span className="pl-sheet__line" />
                <span className="pl-sheet__line" />
                <span className="pl-sheet__line" />
                <span className="pl-sheet__line pl-sheet__line--short" />
                <p className="pl-sheet__h">1.2&nbsp;&nbsp;Statement of the Problem</p>
                <span className="pl-sheet__line" />
                <span className="pl-sheet__line" />
                <span className="pl-sheet__line pl-sheet__line--mid" />
                <p className="pl-sheet__num">1</p>
              </div>
              <figcaption>
                <span>Times New Roman 12</span>
                <span>1.5 line spacing</span>
                <span>Left margin 1.5″</span>
              </figcaption>
            </figure>
          </div>
        </section>

        <section id="how" className="pl-section">
          <div className="pl-wrap">
            <h2>How it works</h2>
            <ol className="pl-steps">
              {STEPS.map((s) => (
                <li key={s.n}>
                  <span className="pl-steps__n">{s.n}</span>
                  <h3>{s.title}</h3>
                  <p>{s.text}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section id="what" className="pl-section pl-section--alt">
          <div className="pl-wrap">
            <h2>What it formats</h2>
            <p className="pl-section__lead">
              Project Pilot follows rules, not guesses. When it is unsure what a line is,
              it marks it for you to check, and you can correct it with one click.
            </p>
            <dl className="pl-grid">
              {WORK.map(([title, text]) => (
                <div key={title}>
                  <dt>{title}</dt>
                  <dd>{text}</dd>
                </div>
              ))}
            </dl>
          </div>
        </section>

        <section id="checks" className="pl-section">
          <div className="pl-wrap pl-checks">
            <div>
              <h2>Checks before you print</h2>
              <p className="pl-section__lead">
                After formatting, Project Pilot reads the result and lists anything a
                supervisor would notice. Each finding takes you to the page it is on.
              </p>
            </div>
            <ul className="pl-checklist">
              {CHECKS.map((c) => <li key={c}>{c}</li>)}
            </ul>
          </div>
        </section>

        <section className="pl-cta">
          <div className="pl-wrap">
            <h2>Ready to format your project?</h2>
            <p>Open your Word file and see every page before you download.</p>
            <Link to={go} className="pl-btn pl-btn--light pl-btn--lg">{user ? "Open Project Pilot" : "Sign up free"}</Link>
          </div>
        </section>
      </main>

      <footer className="pl-foot">
        <div className="pl-wrap pl-foot__inner">
          <span>© {new Date().getFullYear()} Memora Smart Technologies</span>
          <nav>
            <Link to="/">Home</Link>
            <Link to="/cv-builder">CV Builder</Link>
            <Link to="/pricing">Pricing</Link>
          </nav>
        </div>
      </footer>
    </div>
  );
}
