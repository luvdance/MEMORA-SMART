import { useState } from "react";
import { Link } from "react-router-dom";
import Shell, { useAccount } from "../Shell";
import Scene from "../Scene";
import { openSupport } from "../../support/supportApi";
import { CAST, LANGUAGES } from "../data";
import {
  CaretRight, ClockCounterClockwise, CreditCard, PaintBrush, Plus, Question, Translate, UsersThree, WifiLow,
} from "../icons";

export default function Settings() {
  const { planInfo, credits } = useAccount();
  const [lowData, setLowData] = useState(true);
  const [color, setColor] = useState("#5b2ee0");

  return (
    <Shell title="Me">
      <div className="px-pagehead"><h1>Settings</h1><p>Your plan, your characters and your brand.</p></div>

      <div className="px-settings">
        <nav className="px-card px-list" aria-label="Account">
          <Link to="/pixels/plans"><CreditCard size={20} /><span>Subscription<small>{planInfo.name}</small></span><CaretRight size={16} /></Link>
          <Link to="/pixels/credits"><ClockCounterClockwise size={20} /><span>Credit history<small>{credits} credits left</small></span><CaretRight size={16} /></Link>
          <button type="button" onClick={() => openSupport({ app: "pixels" })}><Question size={20} /><span>Help &amp; Support<small>We reply within a day</small></span><CaretRight size={16} /></button>
        </nav>

        <section id="cast" className="px-card">
          <h2 className="px-card__title"><UsersThree size={20} /> Cast</h2>
          <p className="px-muted">Upload 2 to 4 photos of a person, mascot or product. Pick them in any video and they look the same every time.</p>
          <div className="px-cast px-cast--big">
            {CAST.map((c) => (
              <div key={c.id} className="px-castp is-on">
                <span className="px-castp__face"><Scene kind={c.kind} /></span>
                <span>{c.name}<small>{c.role}</small></span>
              </div>
            ))}
            <button type="button" className="px-castp px-castp--add"><span className="px-castp__face"><Plus size={22} /></span><span>Add character</span></button>
          </div>
        </section>

        <section className="px-card">
          <h2 className="px-card__title"><PaintBrush size={20} /> Brand kit</h2>
          <p className="px-muted">Your logo, colour and end card are added to every finished video.</p>
          <div className="px-brand">
            <button type="button" className="px-brand__logo"><Plus size={20} /><span>Logo</span></button>
            <label className="px-brand__color">
              <input type="color" value={color} onChange={(e) => setColor(e.target.value)} aria-label="Brand colour" />
              <span>Brand colour<small>{color.toUpperCase()}</small></span>
            </label>
            <div className="px-brand__end" style={{ background: color }}>Order today · @yourbrand</div>
          </div>
        </section>

        <section className="px-card">
          <h2 className="px-card__title"><Translate size={20} /> Preferences</h2>
          <label className="px-field">
            <span className="px-field__label">Default voice-over language</span>
            <select defaultValue="English">{LANGUAGES.map((l) => <option key={l}>{l}</option>)}</select>
          </label>
          <label className="px-switch">
            <span><WifiLow size={20} /> Low-data mode<small>Show small previews and download full videos only when you ask.</small></span>
            <input type="checkbox" checked={lowData} onChange={(e) => setLowData(e.target.checked)} />
            <i aria-hidden="true" />
          </label>
        </section>
      </div>
    </Shell>
  );
}
