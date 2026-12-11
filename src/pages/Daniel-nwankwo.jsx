import { useEffect, useMemo, useState } from "react";
import "./Portfolio.css";
import profilePic from "../assets/portfolio/profile.webp";
import shotMemora from "../assets/portfolio/memora.webp";
import shotMemotify from "../assets/portfolio/memotify.webp";
import shotStudy from "../assets/portfolio/study.webp";
import shotAcademy from "../assets/portfolio/academy.webp";
import shotCv from "../assets/portfolio/cv.webp";
import shotAts from "../assets/portfolio/ats.webp";
import shotPilot from "../assets/portfolio/pilot.webp";
import shotTyping from "../assets/portfolio/typing.webp";
import shotPixels from "../assets/portfolio/pixels.webp";
import shotLibrary from "../assets/portfolio/library.webp";
import shotMercy from "../assets/portfolio/mercy.webp";
import shotRetire from "../assets/portfolio/retire.webp";
import shotOracle from "../assets/portfolio/oracle.webp";

/* ─────────────────────────────────────────────────────────────────────────
 * Daniel Nwankwo — personal portfolio (/daniel-nwankwo)
 *
 * Mobile first: every rule in Portfolio.css is written for a phone, and the
 * min-width queries add columns as space allows.
 *
 * Everything listed here exists in this repository or is live on the web.
 * Academy figures were counted from catalog.js (getAcademyStats and
 * getCourseStats) on 2026-12-10: 19 open courses, 377 modules, 5,744 graded
 * lessons. They are hard-coded so this page does not pull every course
 * outline into its chunk. Update them when a course opens.
 *
 * Project images are real screenshots of the live sites (1280×800, WebP),
 * kept in src/assets/portfolio/. Retake them when a product changes a lot.
 * ───────────────────────────────────────────────────────────────────────── */

const SITE = "https://www.memorasmart.com";
const NAME = "Daniel Ewezugachi Nwankwo";
const EMAIL = "danielnwankwo@memorasmart.com";
const GITHUB_URL = "https://github.com/luvdance";
const LINKEDIN_URL = "https://www.linkedin.com/in/daniel-nwankwo-baa26b149";

const NAV = [
  { id: "top", label: "Home" },
  { id: "about", label: "About" },
  { id: "work", label: "Projects" },
  { id: "courses", label: "Courses" },
  { id: "services", label: "Services" },
  { id: "contact", label: "Contact" },
];

const STATS = [
  { value: "13", label: "Products built" },
  { value: "19", label: "Courses written" },
  { value: "5,744", label: "Graded lessons" },
];

const FILTERS = [
  { id: "all", label: "All" },
  { id: "career", label: "Careers & jobs" },
  { id: "learning", label: "Learning" },
  { id: "ai", label: "AI products" },
  { id: "web", label: "Websites" },
];

const PROJECTS = [
  {
    title: "Memotify",
    kind: "Job platform",
    cat: ["career", "ai"],
    img: shotMemotify,
    desc: "Current jobs Nigerian graduates can apply for, pulled daily from employer boards. Skills are backed by proof, and an AI coach runs spoken mock interviews.",
    tags: ["React", "Node.js", "Firebase", "Claude API"],
    href: `${SITE}/memotify`,
  },
  {
    title: "Memora Smart Academy",
    kind: "Learning platform",
    cat: ["learning"],
    img: shotAcademy,
    desc: "19 courses with labs that run real code in the browser: Python, C++, PostgreSQL, Node.js, React and React Native. XP levels, graded practice and certificate exams.",
    tags: ["React", "WebAssembly", "PGlite", "Web Workers"],
    href: `${SITE}/academy`,
  },
  {
    title: "Memora CV Builder",
    kind: "Document tool",
    cat: ["career", "ai"],
    img: shotCv,
    desc: "Build and style a CV from many templates, edit it with AI, share a link and download a clean PDF or Word file. Paid plans run on Paystack.",
    tags: ["React", "Puppeteer", "docx", "Paystack"],
    href: `${SITE}/cv-builder`,
  },
  {
    title: "Memotify Study",
    kind: "Study abroad desk",
    cat: ["career", "learning"],
    img: shotStudy,
    desc: "Open scholarships, admission windows, visa rules, education news and university rankings in one board, refreshed every day from trusted sources.",
    tags: ["React", "Node.js", "RSS feeds", "Cron"],
    href: `${SITE}/memotify/study`,
  },
  {
    title: "ATS Checker",
    kind: "AI tool",
    cat: ["career", "ai"],
    img: shotAts,
    desc: "Scores a CV the way applicant tracking systems read it, then rewrites it for the job. PDF and Word files are read in the browser.",
    tags: ["Claude API", "pdf.js", "mammoth", "Serverless"],
    href: `${SITE}/ats-check`,
  },
  {
    title: "Memora Pixels",
    kind: "AI video studio",
    cat: ["ai"],
    img: shotPixels,
    desc: "Turns an idea into a script, scenes and shots, then into short AI videos. Credit-based plans priced for Nigerian creators.",
    tags: ["React", "Seedance API", "Paystack"],
    href: `${SITE}/pixels`,
    status: "In development",
  },
  {
    title: "Project Pilot",
    kind: "Document formatter",
    cat: ["learning"],
    img: shotPilot,
    desc: "Formats a final-year project in Word to a department's rules: headings, contents page, margins and page numbers. The file never leaves the device.",
    tags: ["JavaScript", "Word XML", "Web Workers"],
    href: `${SITE}/project-pilot`,
  },
  {
    title: "Typing Dojo",
    kind: "Typing tutor",
    cat: ["learning"],
    img: shotTyping,
    desc: "Touch typing taught like a game, with lessons for letters, symbols and code, an XP ladder, achievements, a leaderboard and music made in the browser.",
    tags: ["React", "WebAudio", "Firestore"],
    href: `${SITE}/academy/typing`,
  },
  {
    title: "Sports Oracle",
    kind: "Sports analytics",
    cat: ["ai"],
    img: shotOracle,
    desc: "Turns match data into football predictions and compares the model's chances with bookmaker odds to find value.",
    tags: ["React", "Node.js", "Claude API", "Firebase"],
    href: "https://sports-oracle-sigma.vercel.app/",
  },
  {
    title: "Memora Smart",
    kind: "Company website",
    cat: ["web"],
    img: shotMemora,
    desc: "The home of my company. One React app holds every Memora product, with shared accounts, a dashboard, billing and a help inbox.",
    tags: ["React", "Vercel", "Firebase", "Paystack"],
    href: SITE,
  },
  {
    title: "Free Library",
    kind: "Books & guides",
    cat: ["learning", "web"],
    img: shotLibrary,
    desc: "Free books and career guides on Excel, remote work, AI side hustles and content creation, with paid titles sold through Paystack.",
    tags: ["React", "Paystack", "SEO"],
    href: `${SITE}/library`,
  },
  {
    title: "Mercy's Closet Luxe",
    kind: "Online store",
    cat: ["web"],
    img: shotMercy,
    desc: "A fashion boutique store with a product gallery, a dark mode and orders sent straight to the shop on WhatsApp.",
    tags: ["JavaScript", "Bootstrap", "Firestore", "WhatsApp API"],
    href: "https://mercyscloset.vercel.app/",
  },
  {
    title: "Pre-Retirement Portal",
    kind: "Finance tool",
    cat: ["web"],
    img: shotRetire,
    desc: "Helps workers plan for retirement with savings calculators, progress tracking and plain guides to better money decisions.",
    tags: ["JavaScript", "Bootstrap", "Firebase"],
    href: "https://pre-retirement-portal.vercel.app/",
  },
];

/** Built and running, but not a page a visitor can open on its own. */
const ALSO_BUILT = [
  ["Accounts & dashboard", "One sign-in and one dashboard for every Memora product, with security rules that stop users granting themselves paid features."],
  ["Payments & plans", "Paystack subscriptions and one-time plans, granted once per payment, whichever confirmation arrives first."],
  ["Help & support inbox", "A help button in every app. Messages land in an admin inbox with read and resolved states."],
  ["Admin console", "User, plan, CV and support management for the team, with daily AI allowances per user."],
];

const COURSES = [
  ["DA-101", "Data Analysis"],
  ["PY-101", "Python Programming"],
  ["WD-101", "Responsive Web Development"],
  ["WD-201", "React Development"],
  ["BE-101", "Backend Engineering with Node.js"],
  ["DB-101", "Relational Databases & SQL"],
  ["MD-101", "Mobile App Development"],
  ["ML-101", "Machine Learning & AI"],
  ["CP-101", "C++ Programming"],
  ["JS-101", "OOP with JavaScript"],
  ["AL-101", "Algorithms"],
  ["CE-101", "Codebase Engineering"],
  ["CS-101", "Cybersecurity"],
  ["NW-101", "Computer Networking"],
  ["UX-101", "UI/UX Design"],
  ["CW-101", "Content Writing & Copywriting"],
  ["VA-101", "Virtual Assistance"],
  ["MA-101", "Mathematics"],
  ["FX-101", "Forex Trading"],
];
const COURSES_SHOWN = 8;

const SERVICES = [
  {
    icon: "code",
    title: "Web development",
    text: "Fast, responsive websites and landing pages that work well on any phone.",
  },
  {
    icon: "app",
    title: "Web & mobile apps",
    text: "Full products with accounts, dashboards, databases and payments.",
  },
  {
    icon: "spark",
    title: "AI features",
    text: "AI writing, scoring and chat added to a product, with limits that control cost.",
  },
  {
    icon: "compass",
    title: "Technical consulting",
    text: "Planning, code reviews and help rescuing a project that has stalled.",
  },
];

/* ── icons ─────────────────────────────────────────────────────────────── */

function Icon({ name, size = 20 }) {
  const p = { width: size, height: size, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": true };
  switch (name) {
    case "arrow-ur":
      return <svg {...p}><path d="M7 17 17 7M8 7h9v9" /></svg>;
    case "arrow-r":
      return <svg {...p}><path d="M5 12h14M13 6l6 6-6 6" /></svg>;
    case "code":
      return <svg {...p}><path d="m8 7-5 5 5 5M16 7l5 5-5 5M14 4l-4 16" /></svg>;
    case "app":
      return <svg {...p}><rect x="6" y="2.5" width="12" height="19" rx="2.5" /><path d="M11 18.5h2" /></svg>;
    case "spark":
      return <svg {...p}><path d="M12 3v4M12 17v4M3 12h4M17 12h4M6.3 6.3l2.5 2.5M15.2 15.2l2.5 2.5M6.3 17.7l2.5-2.5M15.2 8.8l2.5-2.5" /></svg>;
    case "compass":
      return <svg {...p}><circle cx="12" cy="12" r="9" /><path d="m15.5 8.5-2 5-5 2 2-5z" /></svg>;
    case "mail":
      return <svg {...p}><rect x="3" y="5" width="18" height="14" rx="2" /><path d="m3.5 6.5 8.5 6 8.5-6" /></svg>;
    case "menu":
      return <svg {...p}><path d="M4 8h16M4 16h16" /></svg>;
    case "close":
      return <svg {...p}><path d="M6 6l12 12M18 6 6 18" /></svg>;
    case "github":
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
          <path d="M12 2a10 10 0 0 0-3.16 19.49c.5.09.68-.22.68-.48v-1.7c-2.78.6-3.37-1.34-3.37-1.34-.45-1.16-1.11-1.47-1.11-1.47-.91-.62.07-.6.07-.6 1 .07 1.53 1.03 1.53 1.03.9 1.52 2.34 1.08 2.91.83.09-.65.35-1.09.63-1.34-2.22-.25-4.56-1.11-4.56-4.94 0-1.09.39-1.98 1.03-2.68-.1-.25-.45-1.27.1-2.64 0 0 .84-.27 2.75 1.02a9.6 9.6 0 0 1 5 0c1.91-1.29 2.75-1.02 2.75-1.02.55 1.37.2 2.39.1 2.64.64.7 1.03 1.59 1.03 2.68 0 3.84-2.34 4.69-4.57 4.93.36.31.68.92.68 1.85v2.75c0 .27.18.58.69.48A10 10 0 0 0 12 2Z" />
        </svg>
      );
    case "linkedin":
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
          <path d="M20.45 20.45h-3.56v-5.57c0-1.33-.02-3.04-1.85-3.04-1.86 0-2.14 1.45-2.14 2.94v5.67H9.34V9h3.42v1.56h.05c.48-.9 1.64-1.85 3.37-1.85 3.6 0 4.27 2.37 4.27 5.46v6.28ZM5.34 7.43a2.06 2.06 0 1 1 0-4.13 2.06 2.06 0 0 1 0 4.13ZM7.12 20.45H3.56V9h3.56v11.45ZM22.22 0H1.77C.79 0 0 .77 0 1.73v20.54C0 23.23.79 24 1.77 24h20.45c.98 0 1.78-.77 1.78-1.73V1.73C24 .77 23.2 0 22.22 0Z" />
        </svg>
      );
    default:
      return null;
  }
}

/** Small marks for the hero's tool row. Drawn by hand, one colour. */
function ToolMark({ name }) {
  const common = { width: 26, height: 26, viewBox: "0 0 32 32", "aria-hidden": true };
  switch (name) {
    case "React":
      return (
        <svg {...common} fill="none" stroke="currentColor" strokeWidth="1.6">
          <ellipse cx="16" cy="16" rx="13" ry="5" />
          <ellipse cx="16" cy="16" rx="13" ry="5" transform="rotate(60 16 16)" />
          <ellipse cx="16" cy="16" rx="13" ry="5" transform="rotate(120 16 16)" />
          <circle cx="16" cy="16" r="2.2" fill="currentColor" stroke="none" />
        </svg>
      );
    case "Node.js":
      return (
        <svg {...common} fill="none" stroke="currentColor" strokeWidth="1.6">
          <path d="M16 3 27 9.5v13L16 29 5 22.5v-13z" />
          <text x="16" y="20" textAnchor="middle" fontSize="9" fontWeight="700" fill="currentColor" stroke="none" fontFamily="inherit">JS</text>
        </svg>
      );
    case "TypeScript":
      return (
        <svg {...common}>
          <rect x="3" y="3" width="26" height="26" rx="4" fill="currentColor" />
          <text x="22" y="25" textAnchor="end" fontSize="11" fontWeight="800" fill="var(--dn-hero)" fontFamily="inherit">TS</text>
        </svg>
      );
    case "PostgreSQL":
      return (
        <svg {...common} fill="none" stroke="currentColor" strokeWidth="1.6">
          <ellipse cx="16" cy="7.5" rx="10" ry="3.5" />
          <path d="M6 7.5v17c0 1.9 4.5 3.5 10 3.5s10-1.6 10-3.5v-17M6 16c0 1.9 4.5 3.5 10 3.5s10-1.6 10-3.5" />
        </svg>
      );
    case "Python":
      return (
        <svg {...common} fill="none" stroke="currentColor" strokeWidth="1.6">
          <path d="M16 4c-5 0-6 2-6 4v3h7v1.5H8C5.5 12.5 4 14.5 4 18s1.5 5 4 5h2v-3.5c0-2 1.6-3.5 3.5-3.5h6c1.6 0 3-1.4 3-3V8c0-2-2-4-6.5-4z" />
          <path d="M16 28c5 0 6-2 6-4v-3h-7v-1.5h9c2.5 0 4-2 4-5.5s-1.5-5-4-5h-2v3.5c0 2-1.6 3.5-3.5 3.5h-6c-1.6 0-3 1.4-3 3V24c0 2 2 4 6.5 4z" />
          <circle cx="13" cy="7.5" r="1" fill="currentColor" stroke="none" />
          <circle cx="19" cy="24.5" r="1" fill="currentColor" stroke="none" />
        </svg>
      );
    default:
      return null;
  }
}

const HERO_TOOLS = ["React", "Node.js", "TypeScript", "PostgreSQL", "Python"];

/* ── hooks ─────────────────────────────────────────────────────────────── */

/** Which section is on screen, so the nav can mark it. */
function useActiveSection(ids) {
  const [active, setActive] = useState(ids[0]);
  useEffect(() => {
    if (!("IntersectionObserver" in window)) return;
    const io = new IntersectionObserver(
      (entries) => {
        const seen = entries.filter((e) => e.isIntersecting);
        if (seen.length) setActive(seen[0].target.id);
      },
      { rootMargin: "-45% 0px -50% 0px" }
    );
    ids.forEach((id) => {
      const el = document.getElementById(id);
      if (el) io.observe(el);
    });
    return () => io.disconnect();
  }, [ids]);
  return active;
}

/**
 * Wide cards so the grid never ends on a lone card.
 * Tablet (2 columns): an odd count makes the first card full width.
 * Desktop (6-track grid, normal card = 2 tracks, wide = 3):
 * count % 3 == 1 → first two and last two are wide; == 2 → last two are wide.
 */
function wideClass(i, n) {
  const cls = [];
  if (n % 2 === 1 && i === 0) cls.push("dn-wide-md");
  const r = n % 3;
  if ((r === 1 && n >= 4 && (i < 2 || i >= n - 2)) || (r === 2 && i >= n - 2)) cls.push("dn-wide-lg");
  return cls.join(" ") || undefined;
}

/* ── page ──────────────────────────────────────────────────────────────── */

const NAV_IDS = NAV.map((n) => n.id);

export default function Portfolio() {
  const [menuOpen, setMenuOpen] = useState(false);
  const [filter, setFilter] = useState("all");
  const [allCourses, setAllCourses] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const active = useActiveSection(NAV_IDS);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  // Close the phone menu with Escape, and stop the page scrolling under it.
  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (e) => e.key === "Escape" && setMenuOpen(false);
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [menuOpen]);

  const shown = useMemo(
    () => (filter === "all" ? PROJECTS : PROJECTS.filter((p) => p.cat.includes(filter))),
    [filter]
  );
  const courses = allCourses ? COURSES : COURSES.slice(0, COURSES_SHOWN);
  const year = new Date().getFullYear();
  const closeMenu = () => setMenuOpen(false);

  return (
    <div className="dn-page">
      <a className="dn-skip" href="#work">Skip to projects</a>

      {/* NAV */}
      <header className={`dn-nav${scrolled ? " is-scrolled" : ""}${menuOpen ? " is-open" : ""}`}>
        <div className="dn-wrap dn-nav-bar">
          <a href="#top" className="dn-brand" onClick={closeMenu}>
            <span className="dn-brand-mark" aria-hidden="true">DN</span>
            <span className="dn-brand-name">Daniel Nwankwo</span>
          </a>

          <nav className="dn-nav-links" aria-label="Sections">
            {NAV.slice(0, -1).map((n) => (
              <a key={n.id} href={`#${n.id}`} className={active === n.id ? "is-active" : undefined} aria-current={active === n.id ? "true" : undefined}>
                {n.label}
              </a>
            ))}
          </nav>

          <a href="#contact" className="dn-btn dn-btn-primary dn-nav-cta">
            Let's talk <Icon name="arrow-r" size={16} />
          </a>

          <button
            type="button"
            className="dn-menu-btn"
            aria-expanded={menuOpen}
            aria-controls="dn-sheet"
            aria-label={menuOpen ? "Close menu" : "Open menu"}
            onClick={() => setMenuOpen((v) => !v)}
          >
            <Icon name={menuOpen ? "close" : "menu"} size={22} />
          </button>
        </div>

        <div id="dn-sheet" className="dn-sheet" hidden={!menuOpen}>
          <nav aria-label="Sections">
            {NAV.map((n) => (
              <a key={n.id} href={`#${n.id}`} onClick={closeMenu} className={active === n.id ? "is-active" : undefined}>
                {n.label}
              </a>
            ))}
          </nav>
          <a href={`mailto:${EMAIL}`} className="dn-btn dn-btn-primary dn-btn-block" onClick={closeMenu}>
            Email me <Icon name="arrow-r" size={16} />
          </a>
        </div>
      </header>

      <main>
        {/* HERO */}
        <section id="top" className="dn-hero">
          <div className="dn-wrap dn-hero-grid">
            <div className="dn-hero-copy">
              <p className="dn-status">
                <span className="dn-status-dot" aria-hidden="true" /> Available for work
              </p>
              <h1 className="dn-hero-title">
                Hi, I'm
                <span>Daniel Nwankwo</span>
              </h1>
              <p className="dn-hero-role">Full-stack developer &amp; founder of Memora Smart</p>
              <p className="dn-hero-text">
                I design and build web apps, AI tools and online courses that people in
                Nigeria use every day. I take a product from the first sketch to a live,
                paid service.
              </p>
              <div className="dn-hero-actions">
                <a href="#work" className="dn-btn dn-btn-primary dn-btn-lg">
                  View my work <Icon name="arrow-ur" size={18} />
                </a>
                <a href="#contact" className="dn-btn dn-btn-outline dn-btn-lg">
                  Get in touch
                </a>
              </div>
              <ul className="dn-tools" aria-label="Main tools">
                {HERO_TOOLS.map((t) => (
                  <li key={t} title={t}>
                    <ToolMark name={t} />
                    <span className="dn-sr">{t}</span>
                  </li>
                ))}
              </ul>
            </div>

            <figure className="dn-portrait">
              <img src={profilePic} alt={NAME} width="720" height="682" fetchPriority="high" />
              <figcaption>
                <strong>Founder &amp; lead developer</strong>
                <span>Memora Smart Technologies, Nigeria</span>
              </figcaption>
            </figure>
          </div>
        </section>

        {/* ABOUT */}
        <section id="about" className="dn-section dn-about">
          <div className="dn-wrap dn-about-grid">
            <div>
              <p className="dn-eyebrow">About me</p>
              <h2 className="dn-h2">A developer who builds whole products, front to back.</h2>
            </div>
            <div>
              <p className="dn-body">
                I write the interface, the server, the database and the payment flow
                myself. I started Memora Smart Technologies to give Nigerians the career
                tools and tech skills that employers expect. I also wrote every course on
                Memora Smart Academy, and built the in-browser labs that run real code.
              </p>
              <dl className="dn-stats">
                {STATS.map((s) => (
                  <div key={s.label}>
                    <dt>{s.label}</dt>
                    <dd>{s.value}</dd>
                  </div>
                ))}
              </dl>
            </div>
          </div>
        </section>

        {/* PROJECTS */}
        <section id="work" className="dn-section dn-work">
          <div className="dn-wrap">
            <div className="dn-head-row">
              <div>
                <p className="dn-eyebrow">Projects</p>
                <h2 className="dn-h2">Everything I have built</h2>
              </div>
              <p className="dn-count" aria-live="polite">
                {shown.length} of {PROJECTS.length} projects
              </p>
            </div>

            <div className="dn-filters" role="group" aria-label="Filter projects">
              {FILTERS.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  className={filter === f.id ? "is-on" : undefined}
                  aria-pressed={filter === f.id}
                  onClick={() => setFilter(f.id)}
                >
                  {f.label}
                </button>
              ))}
            </div>

            <ul className="dn-projects">
              {shown.map((p, i) => (
                <li key={p.title} className={wideClass(i, shown.length)}>
                  <a className="dn-card" href={p.href} target="_blank" rel="noopener noreferrer">
                    <span className="dn-card-shot">
                      <img src={p.img} alt="" loading="lazy" decoding="async" width="1280" height="800" />
                      <span className="dn-card-go" aria-hidden="true">
                        <Icon name="arrow-ur" size={16} />
                      </span>
                    </span>
                    <span className="dn-card-body">
                      <span className="dn-card-kind">
                        {p.kind}
                        {p.status && <em>{p.status}</em>}
                      </span>
                      <span className="dn-card-title">
                        {p.title}
                        <span className="dn-sr"> (opens in a new tab)</span>
                      </span>
                      <span className="dn-card-desc">{p.desc}</span>
                      <span className="dn-tags">
                        {p.tags.map((t) => (
                          <span key={t}>{t}</span>
                        ))}
                      </span>
                    </span>
                  </a>
                </li>
              ))}
            </ul>

            <div className="dn-also">
              <h3 className="dn-h3">Also built, behind the scenes</h3>
              <ul>
                {ALSO_BUILT.map(([title, text]) => (
                  <li key={title}>
                    <strong>{title}</strong>
                    <span>{text}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>

        {/* COURSES */}
        <section id="courses" className="dn-section dn-courses">
          <div className="dn-wrap">
            <div className="dn-head-row">
              <div>
                <p className="dn-eyebrow">Courses I wrote</p>
                <h2 className="dn-h2">19 courses on Memora Smart Academy</h2>
              </div>
              <a className="dn-link" href={`${SITE}/academy/courses`} target="_blank" rel="noopener noreferrer">
                Browse the academy <Icon name="arrow-r" size={16} />
              </a>
            </div>
            <p className="dn-body dn-courses-lede">
              377 modules and 5,744 graded lessons, from outline to final exam. The labs
              run Python, C++, PostgreSQL, Node.js and React in the browser, so students
              practise on the real tools.
            </p>
            <ul className="dn-course-list">
              {courses.map(([code, title]) => (
                <li key={code}>
                  <span className="dn-course-code">{code}</span>
                  <span>{title}</span>
                </li>
              ))}
            </ul>
            {COURSES.length > COURSES_SHOWN && (
              <button type="button" className="dn-btn dn-btn-outline dn-more" onClick={() => setAllCourses((v) => !v)} aria-expanded={allCourses}>
                {allCourses ? "Show fewer" : `Show all ${COURSES.length} courses`}
              </button>
            )}
          </div>
        </section>

        {/* SERVICES */}
        <section id="services" className="dn-section dn-services">
          <div className="dn-wrap">
            <p className="dn-eyebrow">What I do</p>
            <h2 className="dn-h2">Services I offer</h2>
            <ul className="dn-service-grid">
              {SERVICES.map((s) => (
                <li key={s.title}>
                  <span className="dn-service-icon">
                    <Icon name={s.icon} size={24} />
                  </span>
                  <h3>{s.title}</h3>
                  <p>{s.text}</p>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* CONTACT */}
        <section id="contact" className="dn-section dn-contact">
          <div className="dn-wrap">
            <div className="dn-cta">
              <div>
                <h2 className="dn-cta-title">
                  Let's build something <span>great together.</span>
                </h2>
                <p>I'm open to freelance work, partnerships and full-time roles.</p>
              </div>
              <div className="dn-cta-side">
                <a href={`mailto:${EMAIL}`} className="dn-btn dn-btn-primary dn-btn-lg">
                  Get in touch <Icon name="arrow-r" size={18} />
                </a>
                <ul className="dn-social" aria-label="Find me online">
                  <li>
                    <a href={GITHUB_URL} target="_blank" rel="noopener noreferrer" aria-label="GitHub">
                      <Icon name="github" size={22} />
                    </a>
                  </li>
                  <li>
                    <a href={LINKEDIN_URL} target="_blank" rel="noopener noreferrer" aria-label="LinkedIn">
                      <Icon name="linkedin" size={20} />
                    </a>
                  </li>
                  <li>
                    <a href={`mailto:${EMAIL}`} aria-label={`Email ${EMAIL}`}>
                      <Icon name="mail" size={22} />
                    </a>
                  </li>
                </ul>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="dn-footer">
        <div className="dn-wrap">
          <span>© {year} {NAME}</span>
          <a href={SITE}>memorasmart.com</a>
        </div>
      </footer>
    </div>
  );
}
