/* eslint-disable react-refresh/only-export-components -- the frame and its context belong together */
import { createContext, createElement, useContext, useId, useMemo, useState } from "react";
import { Link, NavLink, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { openSupport } from "../support/supportApi";
import { ACCOUNT } from "./data";
import { PLANS } from "./plans";
import {
  ArrowRight, Bell, CaretDown, ClockCounterClockwise, Coins, CreditCard, Crown, FilmStrip, GearSix, House,
  MagnifyingGlass, Plus, Question, Scroll, Sparkle, UserCircle,
} from "./icons";
import "./pixels.css";

/** The signed-in account: plan and credit balance. Sample data until the API exists. */
const AccountContext = createContext(null);
export const useAccount = () => useContext(AccountContext);

export function AccountProvider({ children }) {
  const [account, setAccount] = useState(ACCOUNT);
  const value = useMemo(() => {
    const plan = PLANS.find((p) => p.id === account.plan) || PLANS[0];
    return {
      ...account,
      planInfo: plan,
      spend: (n) => setAccount((a) => ({ ...a, credits: Math.max(0, a.credits - n) })),
    };
  }, [account]);
  return <AccountContext.Provider value={value}>{children}</AccountContext.Provider>;
}

export function Logo({ compact = false }) {
  return (
    <Link to="/pixels" className="px-logo" aria-label="Memora Pixels home">
      <LogoMark />
      {!compact && (
        <span className="px-logo__word">
          Memora<br />Pixels
        </span>
      )}
    </Link>
  );
}

/** A play button built from a rounded triangle and three pixels. */
export function LogoMark({ size = 44 }) {
  // Unique per copy: the sidebar logo is display:none on phones, and a
  // gradient inside a hidden SVG cannot paint the visible one.
  const grad = `px-mark-${useId().replace(/:/g, "")}`;
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden="true">
      <defs>
        <linearGradient id={grad} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#8b5cf6" />
          <stop offset="1" stopColor="#4f1fd6" />
        </linearGradient>
      </defs>
      <path d="M10 9.5c0-3.4 3.7-5.5 6.6-3.8l22.6 13.6c2.9 1.7 2.9 5.9 0 7.6L16.6 40.5C13.7 42.2 10 40.1 10 36.7Z" fill={`url(#${grad})`} />
      <path d="M16 15.5 31 24 16 32.5Z" fill="#fff" opacity=".95" />
      <rect x="2" y="30" width="6" height="6" rx="1.5" fill="#a78bfa" />
      <rect x="2" y="39" width="6" height="6" rx="1.5" fill="#7c3aed" />
      <rect x="11" y="42" width="5" height="5" rx="1.3" fill="#c4b5fd" />
    </svg>
  );
}

const NAV = [
  { to: "/pixels", label: "Dashboard", icon: House, end: true },
  { to: "/pixels/create", label: "Generate Video", icon: Sparkle },
  { to: "/pixels/script", label: "Script Studio", icon: Scroll, badge: "New" },
  { to: "/pixels/videos", label: "My Videos", icon: FilmStrip },
  { to: "/pixels/plans", label: "Subscriptions", icon: CreditCard },
  { to: "/pixels/credits", label: "Credit History", icon: ClockCounterClockwise },
  { to: "/pixels/settings", label: "Settings", icon: GearSix },
];

const TABS = [
  { to: "/pixels", label: "Home", icon: House, end: true },
  { to: "/pixels/videos", label: "Videos", icon: FilmStrip },
  { to: "/pixels/create", label: "Create", icon: Plus, fab: true },
  { to: "/pixels/script", label: "Script", icon: Scroll },
  { to: "/pixels/settings", label: "Me", icon: UserCircle },
];

function NavIcon({ icon, ...rest }) {
  return createElement(icon, rest);
}

function useMe() {
  const { user } = useAuth() || {};
  const name = user?.displayName || (user?.email ? user.email.split("@")[0] : "Blessing Ibe");
  const initials = name.split(/\s+/).map((w) => w[0]).join("").slice(0, 2).toUpperCase();
  return { name, initials };
}

export default function Shell({ children, title }) {
  const { credits } = useAccount();
  const me = useMe();
  const navigate = useNavigate();

  return (
    <div className="px">
      <aside className="px-side">
        <div className="px-side__brand"><Logo /></div>
        <nav className="px-side__nav" aria-label="Main">
          {NAV.map(({ to, label, icon, end, badge }) => (
            <NavLink key={to} to={to} end={end} className={({ isActive }) => `px-side__link${isActive ? " is-active" : ""}`}>
              {({ isActive }) => (
                <>
                  <NavIcon icon={icon} size={22} weight={isActive ? "fill" : "regular"} />
                  <span>{label}</span>
                  {badge && <em className="px-side__badge">{badge}</em>}
                </>
              )}
            </NavLink>
          ))}
          <button type="button" className="px-side__link" onClick={() => openSupport({ app: "pixels" })}>
            <Question size={22} />
            <span>Help &amp; Support</span>
          </button>
        </nav>
        <div className="px-upgrade">
          <Crown size={30} weight="fill" className="px-crown" />
          <strong>Upgrade to Studio</strong>
          <p><b>Get more credits,</b> team seats and a shared brand kit.</p>
          <Link to="/pixels/plans" className="px-btn px-btn--primary px-btn--block">
            View Plans <ArrowRight size={16} weight="bold" />
          </Link>
        </div>
        <footer className="px-side__foot">
          <strong>Memora Smart Technologies</strong>
          <span>© 2026. All rights reserved.</span>
        </footer>
      </aside>

      <div className="px-main">
        {/* Phone header */}
        <header className="px-mhead">
          <Logo compact />
          <span className="px-mhead__title">{title || "Memora Pixels"}</span>
          <Link to="/pixels/credits" className="px-pill-credits" aria-label={`${credits} credits`}>
            <Coins size={16} weight="fill" /> {credits}
          </Link>
          <button type="button" className="px-icon-btn" aria-label="Notifications">
            <Bell size={22} /><i className="px-dot" />
          </button>
        </header>

        {/* Wide-screen header */}
        <header className="px-top">
          <form
            className="px-search"
            role="search"
            onSubmit={(e) => {
              e.preventDefault();
              navigate("/pixels/videos");
            }}
          >
            <MagnifyingGlass size={20} />
            <input type="search" placeholder="Search your videos..." aria-label="Search your videos" />
          </form>
          <button type="button" className="px-icon-btn" aria-label="Notifications">
            <Bell size={22} /><i className="px-dot" />
          </button>
          <Link to="/pixels/settings" className="px-user">
            <span className="px-avatar">{me.initials}</span>
            <span>{me.name}</span>
            <CaretDown size={14} weight="bold" />
          </Link>
        </header>

        <main className="px-page">{children}</main>
      </div>

      <nav className="px-tabs" aria-label="Main">
        {TABS.map(({ to, label, icon, end, fab }) => (
          <NavLink key={to} to={to} end={end} className={({ isActive }) => `px-tab${fab ? " px-tab--fab" : ""}${isActive ? " is-active" : ""}`}>
            {({ isActive }) => (
              <>
                <span className="px-tab__icon"><NavIcon icon={icon} size={fab ? 26 : 23} weight={fab ? "bold" : isActive ? "fill" : "regular"} /></span>
                <span className="px-tab__label">{label}</span>
              </>
            )}
          </NavLink>
        ))}
      </nav>
    </div>
  );
}

/** Section heading with an optional "View All" link, as on the dashboard. */
export function SectionHead({ title, to, linkText = "View All" }) {
  return (
    <div className="px-shead">
      <h2>{title}</h2>
      {to && (
        <Link to={to}>
          {linkText} <ArrowRight size={16} weight="bold" />
        </Link>
      )}
    </div>
  );
}
