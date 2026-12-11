import { useState } from "react";
import { Link } from "react-router-dom";
import useSEO from "../hooks/useSEO";
import routeMeta from "../seo/routeMeta";
import { useAuth } from "../context/AuthContext";
import { authPathFor } from "../utils/authReturn";
import BrandMark from "./app/BrandMark.jsx";
import memoraLogo from "../assets/memora logo.PNG";
import "./PilotLandingPage.css";

// The app itself: signed-in users only (the dashboard is a protected route).
const APP = "/dashboard/project-pilot";
// Signed out: create an account first, then land in the app.
const SIGN_UP = `${authPathFor(APP)}&mode=signup`;
const LOG_IN = authPathFor(APP);

// Photos of students at work, dropped into src/assets/project-pilot/ by name
// (see the README there). A missing photo leaves a branded fill in its slot.
const PHOTO_FILES = import.meta.glob("../assets/project-pilot/*.{png,jpg,jpeg,webp,avif}", { eager: true, import: "default" });
const PHOTOS = Object.fromEntries(
  Object.entries(PHOTO_FILES).map(([path, url]) => [path.split("/").pop().replace(/\.[^.]+$/, "").toLowerCase(), url]),
);

function Photo({ name, alt, icon, className = "" }) {
  const src = PHOTOS[name];
  return (
    <div className={`pl-photo ${src ? "" : "pl-photo--empty"} ${className}`}>
      {src ? (
        <img src={src} alt={alt} loading={name === "hero" ? "eager" : "lazy"} decoding="async" />
      ) : (
        <span className="pl-photo__fill" aria-hidden="true">
          <i className={icon} />
        </span>
      )}
    </div>
  );
}

const STEPS = [
  {
    icon: "fas fa-file-upload",
    title: "Open your Word file",
    text: "Drop in your project as a .docx. Project Pilot reads it in your browser and finds the chapters, headings, tables and references.",
  },
  {
    icon: "fas fa-sliders-h",
    title: "Match your handbook",
    text: "Start from your department's usual style. Change the font, spacing, margins or numbering if your handbook asks for something else.",
  },
  {
    icon: "fas fa-clipboard-check",
    title: "Check every page",
    text: "See each page before you download. Fix anything the checks point out, or ask the Pilot assistant to do it.",
  },
  {
    icon: "fas fa-file-download",
    title: "Download and print",
    text: "Download the Word file. When Word asks to update fields, choose Yes, and the contents pages fill in.",
  },
];

const FEATURES = [
  {
    icon: "fas fa-heading",
    title: "Chapters and headings",
    text: "CHAPTER ONE, its title and numbered headings such as 2.3.1 each get one consistent style. Skipped or repeated numbers are put right.",
  },
  {
    icon: "fas fa-id-card",
    title: "A title page that fills the page",
    text: "The title, your name and number, the department and the date are spaced from top to bottom, with the month and year near the foot of the page.",
  },
  {
    icon: "fas fa-signature",
    title: "Certification on one page",
    text: "Declaration, certification and dedication pages stay on one page. Each signee's name, role, signature and date stay together, lined up.",
  },
  {
    icon: "fas fa-table",
    title: "Tables that stay whole",
    text: "Every table title reads “Table 3.1: Title in Title Case”, left aligned, above its table. A table that would be cut off moves to the next page whole.",
  },
  {
    icon: "fas fa-list-ol",
    title: "Contents, tables and figures",
    text: "A real Word table of contents, plus lists of tables and figures built from your captions, with page numbers that update.",
  },
  {
    icon: "fas fa-file-alt",
    title: "Page numbers done right",
    text: "Roman numerals for the preliminary pages, 1, 2, 3 from Chapter One, and no number on the title page.",
  },
  {
    icon: "fas fa-book",
    title: "References",
    text: "A hanging indent on every entry, the list in order, and a flag on any entry with no year or listed twice.",
  },
  {
    icon: "fas fa-broom",
    title: "Clean-up",
    text: "Stray blank lines, double spaces, coloured text and mixed fonts go. Pictures that run past the margins are fitted.",
  },
];

const CHECKS = [
  "Chapters out of order",
  "A heading number skipped or used twice",
  "Table and figure captions out of sequence",
  "A heading left alone at the bottom of a page",
  "A table cut across two pages",
  "Blank or nearly empty pages",
  "References with no year, or listed twice",
];

const ASKS = [
  "My supervisor wants all table titles in bold and the abstract under 300 words.",
  "Proofread Chapter Two and fix the spelling.",
  "Move the questionnaire to Appendix A.",
];

const FAQ = [
  {
    q: "Is my project uploaded anywhere?",
    a: "Formatting happens in your browser, so your file is not uploaded to be formatted. If you ask the Pilot assistant for help, it is sent the parts of your text it needs for that request.",
  },
  {
    q: "Will it change my words?",
    a: "No. Formatting changes how the document looks, not what it says. The Pilot assistant only changes text when you ask it to, and you see each change before it is applied.",
  },
  {
    q: "What if it reads a line wrongly?",
    a: "Project Pilot marks any line it is unsure about. You can correct it with one click, and the formatting follows your correction.",
  },
  {
    q: "Can I undo a change?",
    a: "Yes. Every change is saved as a version. You can go back to any earlier version and forward again.",
  },
  {
    q: "What does it cost?",
    a: "Formatting needs a free Memora Smart account. The Pilot assistant has a daily allowance. Paid plans give more.",
  },
];

export default function PilotLandingPage() {
  useSEO(routeMeta["/project-pilot"]);
  const { user } = useAuth();
  const go = user ? APP : SIGN_UP;
  const [open, setOpen] = useState(0);

  return (
    <div className="pl">
      <header className="pl-nav">
        <div className="pl-wrap pl-nav__inner">
          <Link to="/project-pilot" className="pl-brand" aria-label="Project Pilot home">
            <BrandMark size={34} />
            <span className="pl-brand__text">
              <strong>Project Pilot</strong>
              <small>
                by <img src={memoraLogo} alt="" /> Memora Smart
              </small>
            </span>
          </Link>
          <nav className="pl-nav__links" aria-label="Sections">
            <a href="#how">How it works</a>
            <a href="#features">What it does</a>
            <a href="#assistant">Pilot assistant</a>
            <a href="#faq">Questions</a>
          </nav>
          <div className="pl-nav__actions">
            {!user && <Link to={LOG_IN} className="pl-link">Log in</Link>}
            <Link to={go} className="pl-btn pl-btn--grad">{user ? "Open Project Pilot" : "Sign up free"}</Link>
          </div>
        </div>
      </header>

      <main>
        {/* ── Hero ─────────────────────────────────────────────── */}
        <section className="pl-hero">
          <div className="pl-glow" aria-hidden="true" />
          <div className="pl-wrap pl-hero__grid">
            <div className="pl-hero__copy">
              <p className="pl-kicker">
                <i className="fas fa-graduation-cap" aria-hidden="true" /> For final-year projects, theses and long reports
              </p>
              <h1>
                Your research, formatted <span className="pl-grad">the way your department expects.</span>
              </h1>
              <p className="pl-lead">
                You did the research. Project Pilot does the formatting. It reads your Word document, works out its
                chapters, headings, tables and references, and applies one set of rules to every page. Then it checks
                the result before you print.
              </p>
              <div className="pl-hero__actions">
                <Link to={go} className="pl-btn pl-btn--grad pl-btn--lg">
                  {user ? "Format a document" : "Sign up and format"} <i className="fas fa-arrow-right" aria-hidden="true" />
                </Link>
                <a href="#how" className="pl-btn pl-btn--glass pl-btn--lg">See how it works</a>
              </div>
              <ul className="pl-hero__facts">
                <li><i className="fas fa-lock" aria-hidden="true" /> Formatting runs on your device</li>
                <li><i className="fas fa-file-word" aria-hidden="true" /> Works with .docx</li>
                <li><i className="fas fa-undo" aria-hidden="true" /> Every change can be undone</li>
              </ul>
              {!user && (
                <p className="pl-hero__note">
                  A free Memora Smart account is needed. Have one? <Link to={LOG_IN}>Log in</Link>.
                </p>
              )}
            </div>

            <div className="pl-hero__visual">
              <Photo name="hero" alt="A student working on a research project" icon="fas fa-user-graduate" className="pl-photo--hero" />
              <div className="pl-float pl-float--page" aria-hidden="true">
                <p className="pl-float__chapter">CHAPTER FOUR</p>
                <p className="pl-float__title">RESULTS AND DISCUSSION</p>
                <p className="pl-float__cap">Table 4.1: Distribution of Respondents by Age and Sex</p>
                <div className="pl-float__table">
                  <span /><span /><span /><span /><span /><span /><span /><span /><span />
                </div>
                <span className="pl-float__line" />
                <span className="pl-float__line pl-float__line--short" />
              </div>
              <div className="pl-float pl-float--check" aria-hidden="true">
                <i className="fas fa-check-circle" />
                <span>
                  <strong>All checks passed</strong>
                  <small>No table cut across pages</small>
                </span>
              </div>
            </div>
          </div>
        </section>

        {/* ── How it works ─────────────────────────────────────── */}
        <section id="how" className="pl-section">
          <div className="pl-wrap">
            <p className="pl-eyebrow">How it works</p>
            <h2>From your draft to a printed copy in four steps</h2>
            <ol className="pl-steps">
              {STEPS.map((s, i) => (
                <li key={s.title}>
                  <span className="pl-steps__icon"><i className={s.icon} aria-hidden="true" /></span>
                  <span className="pl-steps__n">Step {i + 1}</span>
                  <h3>{s.title}</h3>
                  <p>{s.text}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* ── Features ─────────────────────────────────────────── */}
        <section id="features" className="pl-section pl-section--tint">
          <div className="pl-wrap">
            <p className="pl-eyebrow">What it does</p>
            <h2>Every page, set by the same rules</h2>
            <p className="pl-section__lead">
              Project Pilot follows rules, not guesses. When it is unsure what a line is, it marks the line for you to
              check.
            </p>
            <div className="pl-features">
              {FEATURES.map((f) => (
                <article key={f.title} className="pl-feature">
                  <span className="pl-feature__icon"><i className={f.icon} aria-hidden="true" /></span>
                  <h3>{f.title}</h3>
                  <p>{f.text}</p>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* ── Tables: before and after ─────────────────────────── */}
        <section className="pl-section">
          <div className="pl-wrap pl-split">
            <div>
              <p className="pl-eyebrow">Tables</p>
              <h2>One table, seen from beginning to end</h2>
              <p className="pl-section__lead">
                A table that starts at the foot of a page and ends on the next is hard to read. Project Pilot keeps each
                title with its table, and moves a table that would be cut to a new page. A table only a little too long
                is made slightly smaller so it fits.
              </p>
            </div>
            <div className="pl-compare" aria-hidden="true">
              <figure className="pl-compare__side">
                <figcaption><i className="fas fa-times-circle" /> Before</figcaption>
                <div className="pl-mini">
                  <span className="pl-mini__line" />
                  <span className="pl-mini__line" />
                  <span className="pl-mini__line pl-mini__line--short" />
                  <span className="pl-mini__cap">TABLE 3.1 - children's age prevalence</span>
                  <div className="pl-mini__table"><span /><span /><span /><span /><span /><span /></div>
                  <span className="pl-mini__cut">page break</span>
                </div>
              </figure>
              <figure className="pl-compare__side pl-compare__side--good">
                <figcaption><i className="fas fa-check-circle" /> After</figcaption>
                <div className="pl-mini">
                  <span className="pl-mini__cap pl-mini__cap--good">Table 3.1: Children's Age Prevalence in Nigeria</span>
                  <div className="pl-mini__table">
                    <span /><span /><span /><span /><span /><span /><span /><span /><span /><span /><span /><span />
                  </div>
                  <span className="pl-mini__line" />
                  <span className="pl-mini__line pl-mini__line--short" />
                </div>
              </figure>
            </div>
          </div>
        </section>

        {/* ── Pilot assistant ──────────────────────────────────── */}
        <section id="assistant" className="pl-section pl-section--night">
          <div className="pl-glow pl-glow--soft" aria-hidden="true" />
          <div className="pl-wrap pl-split pl-split--media">
            <div>
              <p className="pl-eyebrow pl-eyebrow--light">Pilot assistant</p>
              <h2>Tell it what your supervisor asked for</h2>
              <p className="pl-section__lead">
                Type your corrections in plain words. The assistant reads your work, finds the right places and shows
                you each change. Nothing is applied until you say so, and every change is saved as a version you can
                undo.
              </p>
              <div className="pl-chat" aria-label="Examples of requests">
                {ASKS.map((a) => (
                  <p key={a} className="pl-chat__bubble">{a}</p>
                ))}
                <p className="pl-chat__reply">
                  <BrandMark size={18} />
                  <span>Found 6 table titles and 1 long abstract. Review 7 changes before applying.</span>
                </p>
              </div>
            </div>
            <Photo name="supervisor" alt="A student going through corrections with a supervisor" icon="fas fa-chalkboard-teacher" className="pl-photo--wide" />
          </div>
        </section>

        {/* ── Students at work ─────────────────────────────────── */}
        <section className="pl-section">
          <div className="pl-wrap">
            <p className="pl-eyebrow">Made for real research</p>
            <h2>Your time belongs to the research, not the margins</h2>
            <p className="pl-section__lead">
              Months go into reading, lab work and fieldwork. Formatting the write-up should take minutes, not the last
              week before submission.
            </p>
            <div className="pl-gallery">
              <figure>
                <Photo name="library" alt="A student reading in a library" icon="fas fa-book-reader" className="pl-photo--land" />
                <figcaption>Reading and literature review</figcaption>
              </figure>
              <figure className="pl-gallery__tall">
                <Photo name="lab" alt="A student at a laboratory bench" icon="fas fa-flask" className="pl-photo--tall" />
                <figcaption>Laboratory work</figcaption>
              </figure>
              <figure>
                <Photo name="fieldwork" alt="A student collecting data in the field" icon="fas fa-clipboard-list" className="pl-photo--land" />
                <figcaption>Fieldwork and questionnaires</figcaption>
              </figure>
            </div>
          </div>
        </section>

        {/* ── Checks ───────────────────────────────────────────── */}
        <section className="pl-section pl-section--tint">
          <div className="pl-wrap pl-split">
            <div>
              <p className="pl-eyebrow">Checks</p>
              <h2>Checked before you print</h2>
              <p className="pl-section__lead">
                After formatting, Project Pilot reads the result and lists anything a supervisor would notice. Each
                finding takes you to the page it is on.
              </p>
            </div>
            <ul className="pl-checklist">
              {CHECKS.map((c) => (
                <li key={c}><i className="fas fa-check" aria-hidden="true" /> {c}</li>
              ))}
            </ul>
          </div>
        </section>

        {/* ── Questions ────────────────────────────────────────── */}
        <section id="faq" className="pl-section">
          <div className="pl-wrap pl-split">
            <div>
              <p className="pl-eyebrow">Questions</p>
              <h2>Before you start</h2>
              <p className="pl-section__lead">Something else? Use the Help button at the bottom of the page.</p>
            </div>
            <div className="pl-faq">
              {FAQ.map((f, i) => (
                <div key={f.q} className={`pl-faq__item ${open === i ? "is-open" : ""}`}>
                  <button type="button" aria-expanded={open === i} onClick={() => setOpen(open === i ? -1 : i)}>
                    <span>{f.q}</span>
                    <i className="fas fa-chevron-down" aria-hidden="true" />
                  </button>
                  {open === i && <p>{f.a}</p>}
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* ── Call to action ───────────────────────────────────── */}
        <section className="pl-cta">
          <div className="pl-glow pl-glow--soft" aria-hidden="true" />
          <div className="pl-wrap pl-cta__inner">
            <span className="pl-cta__mark"><BrandMark size={60} /></span>
            <h2>Ready to format your project?</h2>
            <p>Open your Word file and see every page before you download.</p>
            <Link to={go} className="pl-btn pl-btn--light pl-btn--lg">
              {user ? "Open Project Pilot" : "Sign up free"} <i className="fas fa-arrow-right" aria-hidden="true" />
            </Link>
          </div>
        </section>
      </main>

      <footer className="pl-foot">
        <div className="pl-wrap pl-foot__inner">
          <Link to="/" className="pl-foot__brand">
            <img src={memoraLogo} alt="Memora Smart" />
            <span>© {new Date().getFullYear()} Memora Smart Technologies</span>
          </Link>
          <nav aria-label="Memora Smart">
            <Link to="/">Home</Link>
            <Link to="/academy">Academy</Link>
            <Link to="/cv-builder">CV Builder</Link>
            <Link to="/memotify">Memotify</Link>
            <Link to="/pricing">Pricing</Link>
          </nav>
        </div>
      </footer>
    </div>
  );
}
