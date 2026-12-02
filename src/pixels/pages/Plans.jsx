import { useState } from "react";
import Shell, { useAccount } from "../Shell";
import { PLANS, QUALITY, TOP_UPS, naira } from "../plans";
import { Check, Coins, Crown, ShieldCheck } from "../icons";

export default function Plans() {
  const { plan: current } = useAccount();
  const [yearly, setYearly] = useState(false);

  return (
    <Shell title="Subscriptions">
      <div className="px-pagehead px-pagehead--center">
        <span className="px-kicker">Plans</span>
        <h1>Pay for video, not for waiting</h1>
        <p>Every plan gives monthly credits. Drafts cost 2 credits a second, so you can test ideas cheaply before you make the final cut.</p>
        <div className="px-toggle" role="radiogroup" aria-label="Billing period">
          <button type="button" role="radio" aria-checked={!yearly} className={!yearly ? "is-on" : ""} onClick={() => setYearly(false)}>Monthly</button>
          <button type="button" role="radio" aria-checked={yearly} className={yearly ? "is-on" : ""} onClick={() => setYearly(true)}>Yearly <em>2 months free</em></button>
        </div>
      </div>

      <div className="px-plans">
        {PLANS.filter((p) => p.id !== "free").map((p) => {
          const price = yearly ? (p.priceNgn * 10) / 12 : p.priceNgn;
          const isCurrent = p.id === current;
          return (
            <article key={p.id} className={`px-plan${p.popular ? " is-popular" : ""}${isCurrent ? " is-current" : ""}`}>
              {p.popular && <span className="px-plan__flag">Most popular</span>}
              <header>
                <h2>{p.id === "pro" && <Crown size={18} weight="fill" className="px-crown" />} {p.name}</h2>
                <p>{p.tagline}</p>
              </header>
              <div className="px-plan__price">
                <strong>{naira(price)}</strong><span>/month</span>
              </div>
              <small className="px-plan__bill">{yearly ? `${naira(p.priceNgn * 10)} billed yearly` : "Billed monthly · VAT included"}</small>
              <div className="px-plan__credits">
                <Coins size={18} weight="fill" /> <b>{p.credits} credits</b>
                <span>= {p.credits / QUALITY.draft.creditsPerSec}s draft · {Math.floor(p.credits / QUALITY.hd.creditsPerSec)}s HD · {Math.floor(p.credits / QUALITY.fhd.creditsPerSec)}s Full HD</span>
              </div>
              <ul>
                {p.perks.map((perk) => <li key={perk}><Check size={16} weight="bold" /> {perk}</li>)}
              </ul>
              <button type="button" className={`px-btn px-btn--block ${isCurrent ? "px-btn--ghost" : "px-btn--primary"}`} disabled={isCurrent}>
                {isCurrent ? "Your plan" : `Choose ${p.name}`}
              </button>
            </article>
          );
        })}
      </div>

      <section id="top-up" className="px-card px-topups">
        <h2 className="px-card__title">Need more this month? Top up</h2>
        <p className="px-muted">Top-up credits never expire while you have a plan.</p>
        <div className="px-topups__row">
          {TOP_UPS.map((t) => (
            <button key={t.id} type="button" className="px-topup">
              <span><Coins size={18} weight="fill" /> {t.credits} credits</span>
              <strong>{naira(t.priceNgn)}</strong>
            </button>
          ))}
        </div>
      </section>

      <section className="px-perks px-perks--wide">
        <div className="px-perk"><ShieldCheck size={20} weight="duotone" /><span><b>Fair by design.</b> Failed or blocked renders refund on their own. You see the price before every video.</span></div>
        <div className="px-perk"><Check size={20} weight="bold" /><span><b>Pay in naira.</b> Card, bank transfer or USSD through Paystack. Cancel any time.</span></div>
      </section>
    </Shell>
  );
}
