import { Link } from "react-router-dom";
import Shell, { SectionHead, useAccount } from "../Shell";
import Scene from "../Scene";
import { TemplateCard, VideoCard } from "../Bits";
import { TEMPLATES, VIDEOS } from "../data";
import {
  ArrowRight, CalendarBlank, Coins, Crown, Lightning, MagicWand, PlayCircle, Scroll, ShieldCheck, Sparkle,
} from "../icons";

export default function Home() {
  const { credits, planInfo, renewsOn, priority } = useAccount();
  const recent = VIDEOS.filter((v) => v.status === "ready").slice(0, 4);
  const rendering = VIDEOS.find((v) => v.status === "rendering");

  return (
    <Shell title="Dashboard">
      <section className="px-hero">
        <div className="px-hero__art" aria-hidden="true">
          <div className="px-hero__frame">
            <Scene kind="mountains" />
            <span className="px-hero__rec"><i />REC 00:08</span>
          </div>
          <span className="px-hero__chip px-hero__chip--a"><Scroll size={14} weight="bold" /> Scene 2 of 4</span>
          <span className="px-hero__chip px-hero__chip--b"><Sparkle size={14} weight="fill" /> 1080p</span>
        </div>
        <div className="px-hero__copy">
          <span className="px-kicker">AI Video Studio</span>
          <h1>Turn Ideas Into Stunning Videos</h1>
          <p>Describe what you want, or upload an image. Let Memora Pixels write the script and bring your vision to life with the power of AI.</p>
          <div className="px-hero__cta">
            <Link to="/pixels/create" className="px-btn px-btn--primary px-btn--lg">
              <Sparkle size={18} weight="fill" /> Generate a Video
            </Link>
            <Link to="/pixels/script" className="px-btn px-btn--link">
              <PlayCircle size={22} /> Write a Script
            </Link>
          </div>
        </div>
      </section>

      {rendering && (
        <Link to="/pixels/videos" className="px-live">
          <span className="px-live__thumb"><Scene kind={rendering.kind} /></span>
          <span className="px-live__text">
            <strong>{rendering.title}</strong>
            <small>Rendering · about 40 seconds left</small>
            <i className="px-bar"><b style={{ width: `${rendering.progress}%` }} /></i>
          </span>
          <span className="px-live__pct">{rendering.progress}%</span>
        </Link>
      )}

      <section className="px-stats">
        <div className="px-stat">
          <span className="px-stat__ico px-stat__ico--violet"><Coins size={28} weight="fill" /></span>
          <div className="px-stat__body">
            <small>Available Credits</small>
            <strong>{credits}</strong>
            <span className="px-stat__hint">≈ {Math.floor(credits / 2)}s draft or {Math.floor(credits / 10)}s Full HD</span>
          </div>
          <Link to="/pixels/plans#top-up" className="px-btn px-btn--ghost px-btn--sm">Buy More</Link>
        </div>
        <div className="px-stat">
          <span className="px-stat__ico px-stat__ico--gold"><Crown size={30} weight="fill" /></span>
          <div className="px-stat__body">
            <small>Your Plan</small>
            <strong>{planInfo.name}</strong>
            <span className="px-stat__hint"><CalendarBlank size={14} /> Renews on {renewsOn}</span>
          </div>
          <span className="px-badge px-badge--green">Active</span>
        </div>
        <div className="px-stat">
          <span className="px-stat__ico px-stat__ico--violet"><Lightning size={28} weight="fill" /></span>
          <div className="px-stat__body">
            <small>Priority Queue</small>
            <strong>{priority ? "Active" : "Off"} {priority && <i className="px-live-dot" />}</strong>
            <span className="px-stat__hint">Your videos get faster processing.</span>
          </div>
        </div>
      </section>

      <section className="px-perks" aria-label="Why Memora Pixels">
        <div className="px-perk">
          <MagicWand size={20} weight="duotone" />
          <span><b>Draft first, pay less.</b> Test in 480p for 2 credits a second, then finish in HD and pay only the difference.</span>
        </div>
        <div className="px-perk">
          <ShieldCheck size={20} weight="duotone" />
          <span><b>Failed render? Credits back.</b> Refunds happen on their own, within seconds.</span>
        </div>
      </section>

      <SectionHead title="Your Recent Videos" to="/pixels/videos" />
      <div className="px-rail px-rail--videos">
        {recent.map((v) => <VideoCard key={v.id} video={v} />)}
      </div>

      <SectionHead title="Popular Templates" to="/pixels/create" linkText="Browse All Templates" />
      <div className="px-rail px-rail--templates">
        {TEMPLATES.map((t) => <TemplateCard key={t.id} template={t} />)}
      </div>

      <section className="px-help">
        <Sparkle size={34} weight="fill" className="px-help__ico" />
        <div>
          <strong>Need help getting started?</strong>
          <p>Check out our quick guide or contact our support team.</p>
        </div>
        <Link to="/pixels/script" className="px-btn px-btn--primary">
          View Guide <ArrowRight size={16} weight="bold" />
        </Link>
      </section>
    </Shell>
  );
}
