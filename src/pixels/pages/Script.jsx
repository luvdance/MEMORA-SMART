import { useState } from "react";
import { Link } from "react-router-dom";
import Shell, { useAccount } from "../Shell";
import Scene from "../Scene";
import { Segmented } from "../Bits";
import { LANGUAGES, sampleScript } from "../data";
import { QUALITY } from "../plans";
import { ArrowsClockwise, Coins, FilmSlate, Megaphone, Microphone, GraduationCap, Scroll, Sparkle, UsersThree } from "../icons";

const GOALS = [
  { value: "advert", label: "Advert", icon: <Megaphone size={18} /> },
  { value: "explainer", label: "Explainer", icon: <GraduationCap size={18} /> },
  { value: "story", label: "Story", icon: <FilmSlate size={18} /> },
  { value: "testimonial", label: "Testimony", icon: <UsersThree size={18} /> },
];

/**
 * Script Studio. The idea becomes a script, the script becomes scenes, and
 * each scene becomes one shot. Writing is free; only the shots cost credits.
 * The real script call is /api/pixels?action=script (a small, cheap model).
 */
export default function Script() {
  const { credits, spend } = useAccount();
  const [idea, setIdea] = useState("");
  const [goal, setGoal] = useState("advert");
  const [count, setCount] = useState(4);
  const [lang, setLang] = useState("English");
  const [scenes, setScenes] = useState(null);
  const [busy, setBusy] = useState(false);
  const [made, setMade] = useState(false);

  function write() {
    setBusy(true);
    setMade(false);
    setTimeout(() => {
      setScenes(sampleScript(idea, count));
      setBusy(false);
    }, 900);
  }

  const edit = (id, key, value) => setScenes((xs) => xs.map((s) => (s.id === id ? { ...s, [key]: value } : s)));
  const total = scenes ? scenes.reduce((n, s) => n + s.seconds, 0) : 0;
  const draftCost = total * QUALITY.draft.creditsPerSec;
  const hdCost = total * QUALITY.hd.creditsPerSec;

  return (
    <Shell title="Script Studio">
      <div className="px-pagehead">
        <span className="px-kicker">Script Studio</span>
        <h1>From an idea to a shot list</h1>
        <p>Tell us the idea. We write the script, split it into scenes, and plan the camera for each one. Writing is free.</p>
      </div>

      <div className="px-script">
        <div className="px-card px-script__brief">
          <label className="px-field">
            <span className="px-field__label">Your idea</span>
            <textarea rows={3} value={idea} onChange={(e) => setIdea(e.target.value)} placeholder="An advert for my small chops business in Lekki. Fast delivery is our main selling point." />
          </label>
          <span className="px-field__label">What is it for?</span>
          <Segmented wrap label="Goal" value={goal} onChange={setGoal} options={GOALS} />
          <div className="px-two">
            <label className="px-field">
              <span className="px-field__label">Scenes</span>
              <select value={count} onChange={(e) => setCount(Number(e.target.value))}>
                {[3, 4, 5].map((n) => <option key={n} value={n}>{n} scenes</option>)}
              </select>
            </label>
            <label className="px-field">
              <span className="px-field__label"><Microphone size={15} /> Language</span>
              <select value={lang} onChange={(e) => setLang(e.target.value)}>
                {LANGUAGES.map((l) => <option key={l}>{l}</option>)}
              </select>
            </label>
          </div>
          <button type="button" className="px-btn px-btn--primary px-btn--block px-btn--lg" onClick={write} disabled={busy}>
            <Scroll size={18} weight="fill" /> {busy ? "Writing…" : scenes ? "Write again" : "Write my script"}
          </button>
        </div>

        <div className="px-script__out">
          {!scenes && !busy && (
            <div className="px-empty">
              <Scroll size={36} weight="duotone" />
              <strong>Your storyboard appears here</strong>
              <p>Each scene shows the shot, the spoken line and its length. Change any of them before you spend a credit.</p>
            </div>
          )}
          {busy && <div className="px-skel">{Array.from({ length: count }, (_, i) => <i key={i} />)}</div>}
          {scenes && !busy && (
            <>
              <ol className="px-board">
                {scenes.map((s, i) => (
                  <li key={s.id} className="px-shot">
                    <div className="px-shot__thumb">
                      <Scene kind={s.kind} />
                      <span className="px-shot__n">{i + 1}</span>
                      <span className="px-time">{s.seconds}s</span>
                    </div>
                    <div className="px-shot__body">
                      <div className="px-shot__head">
                        <strong>{s.title}</strong>
                        <button type="button" className="px-sq" aria-label={`Rewrite scene ${i + 1}`} title="Rewrite this scene only" onClick={() => edit(s.id, "line", s.line.endsWith("!") ? s.line.slice(0, -1) + "." : s.line.replace(/\.$/, "!"))}>
                          <ArrowsClockwise size={16} />
                        </button>
                      </div>
                      <label className="px-mini"><span>Shot</span><input value={s.shot} onChange={(e) => edit(s.id, "shot", e.target.value)} /></label>
                      <label className="px-mini"><span>Voice ({lang})</span><textarea rows={2} value={s.line} onChange={(e) => edit(s.id, "line", e.target.value)} /></label>
                      <div className="px-shot__len">
                        {[3, 4, 5, 6].map((n) => (
                          <button key={n} type="button" className={s.seconds === n ? "is-on" : ""} onClick={() => edit(s.id, "seconds", n)}>{n}s</button>
                        ))}
                      </div>
                    </div>
                  </li>
                ))}
              </ol>

              <div className="px-card px-checkout">
                <div className="px-checkout__row"><span>{scenes.length} scenes · {total} seconds</span><b>Script free</b></div>
                <div className="px-checkout__row"><span>All scenes as drafts (480p)</span><b>{draftCost} credits</b></div>
                <div className="px-checkout__row"><span>Then finish in HD (720p)</span><b>+{hdCost - draftCost} credits</b></div>
                {made ? (
                  <Link to="/pixels/videos" className="px-btn px-btn--primary px-btn--block px-btn--lg">See drafts in My Videos</Link>
                ) : (
                  <button type="button" className="px-btn px-btn--primary px-btn--block px-btn--lg" disabled={draftCost > credits} onClick={() => { spend(draftCost); setMade(true); }}>
                    <Sparkle size={18} weight="fill" /> Make all scenes · <Coins size={16} weight="fill" /> {draftCost}
                  </button>
                )}
                <p className="px-fineprint">Scenes join into one video with your voice-over and captions. Fix any single scene later without redoing the rest.</p>
              </div>
            </>
          )}
        </div>
      </div>
    </Shell>
  );
}
