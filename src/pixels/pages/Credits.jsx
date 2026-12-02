import { Link } from "react-router-dom";
import Shell, { useAccount } from "../Shell";
import { LEDGER } from "../data";
import { ArrowsClockwise, Coins, Crown, FilmStrip } from "../icons";

export default function Credits() {
  const { credits, planInfo, renewsOn } = useAccount();
  const used = LEDGER.filter((l) => l.amount < 0).reduce((n, l) => n - l.amount, 0);

  return (
    <Shell title="Credit History">
      <div className="px-pagehead"><h1>Credit History</h1><p>Every credit in and out, with the video it paid for.</p></div>

      <div className="px-balance">
        <div>
          <small>Balance</small>
          <strong><Coins size={26} weight="fill" /> {credits}</strong>
          <span>{planInfo.credits} more arrive on {renewsOn}</span>
        </div>
        <div className="px-balance__meter" aria-label={`${used} credits used this month`}>
          <i style={{ width: `${Math.min(100, (used / planInfo.credits) * 100)}%` }} />
        </div>
        <span className="px-balance__used">{used} of {planInfo.credits} used this month</span>
        <Link to="/pixels/plans#top-up" className="px-btn px-btn--light">Buy More</Link>
      </div>

      <ul className="px-ledger">
        {LEDGER.map((l) => (
          <li key={l.id}>
            <span className={`px-ledger__ico${l.refund ? " is-refund" : l.plan ? " is-plan" : ""}`}>
              {l.refund ? <ArrowsClockwise size={18} /> : l.plan ? <Crown size={18} weight="fill" /> : <FilmStrip size={18} />}
            </span>
            <span className="px-ledger__text"><b>{l.label}</b><small>{l.date}</small></span>
            <span className={`px-ledger__amt${l.amount > 0 ? " is-plus" : ""}`}>{l.amount > 0 ? "+" : ""}{l.amount}</span>
          </li>
        ))}
      </ul>
    </Shell>
  );
}
