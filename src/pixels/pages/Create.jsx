import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import Shell, { useAccount } from "../Shell";
import Scene from "../Scene";
import { Segmented } from "../Bits";
import { CAST, LANGUAGES, TEMPLATES, VIDEOS } from "../data";
import { QUALITY, creditCost } from "../plans";
import {
  ArrowRight, CheckCircle, Coins, DeviceMobile, ImageIcon, MagicWand, Microphone, Plus, Scroll, Sparkle, TextAa,
  UploadSimple, UsersThree, X,
} from "../icons";

/**
 * The prompt coach runs in the browser and costs nothing. It checks the five
 * things a video model needs and tells the user which ones are missing,
 * before they spend a credit.
 */
const COACH = [
  { id: "subject", label: "Subject", test: (t) => t.split(/\s+/).filter(Boolean).length >= 4, tip: "Say who or what is in the video." },
  { id: "action", label: "Action", test: (t) => /\b(walk|run|danc|turn|smil|pour|fl[iy]|drive|stir|throw|laugh|sing|open|cook|talk|explain|jump|spin|move|wave|ris|fall)\w*/i.test(t), tip: "Say what happens: walks, pours, turns." },
  { id: "camera", label: "Camera", test: (t) => /(close-up|close up|wide|drone|pan|zoom|tracking|push-in|push in|handheld|overhead|360|slow motion)/i.test(t), tip: "Add a camera move: close-up, slow pan, drone shot." },
  { id: "light", label: "Light", test: (t) => /(sunset|sunrise|golden|night|neon|soft light|spotlight|morning|evening|daylight|studio light|candle)/i.test(t), tip: "Name the light: golden hour, soft studio light." },
  { id: "style", label: "Style", test: (t) => /(cinematic|realistic|cartoon|3d|anime|documentary|vintage|minimal|bold|upbeat|calm)/i.test(t), tip: "Name a style: cinematic, cartoon, documentary." },
];

const RATIOS = [
  { value: "9:16", label: "9:16", sub: "Status, TikTok" },
  { value: "16:9", label: "16:9", sub: "YouTube" },
  { value: "1:1", label: "1:1", sub: "Feed" },
];

export default function Create() {
  const [params] = useSearchParams();
  const { credits, spend } = useAccount();
  const template = TEMPLATES.find((t) => t.id === params.get("template"));
  const finishing = VIDEOS.find((v) => v.id === params.get("finish"));

  const [mode, setMode] = useState("text");
  const [prompt, setPrompt] = useState(template?.prompt || (finishing ? "Night drive over Third Mainland Bridge, cinematic, slow tracking shot, city lights" : ""));
  const [ratio, setRatio] = useState(finishing?.ratio || "9:16");
  const [seconds, setSeconds] = useState(finishing?.length || 5);
  const [quality, setQuality] = useState(finishing ? "hd" : "draft");
  const [cast, setCast] = useState([]);
  const [voice, setVoice] = useState("");
  const [image, setImage] = useState(null);
  const [job, setJob] = useState(null);
  const timer = useRef(null);

  useEffect(() => () => clearInterval(timer.current), []);
  useEffect(() => () => image && URL.revokeObjectURL(image.url), [image]);

  const checks = useMemo(() => COACH.map((c) => ({ ...c, ok: c.test(prompt) })), [prompt]);
  const score = checks.filter((c) => c.ok).length;
  const cost = creditCost({ quality, seconds, finishingDraftOf: finishing ? "draft" : null });
  const short = cost > credits;
  const ready = (prompt.trim().length >= 8 || image) && !short && !job?.running;

  function generate() {
    if (!ready) return;
    spend(cost);
    setJob({ running: true, progress: 2, quality, seconds, ratio });
    clearInterval(timer.current);
    timer.current = setInterval(() => {
      setJob((j) => {
        if (!j) return j;
        const progress = Math.min(100, j.progress + 7 + Math.random() * 9);
        if (progress >= 100) clearInterval(timer.current);
        return { ...j, progress, running: progress < 100 };
      });
    }, 450);
  }

  return (
    <Shell title={finishing ? "Finish in HD" : "Generate Video"}>
      <div className="px-pagehead">
        <span className="px-kicker">{finishing ? "Finish your draft" : "Seedance 2.5"}</span>
        <h1>{finishing ? `Finish “${finishing.title}”` : "Generate a video"}</h1>
        <p>{finishing ? "Same prompt, same seed, sharper picture. You pay only the difference from the draft." : "Describe the video, pick a size, and see the exact price before you start."}</p>
      </div>

      <div className="px-create">
        <div className="px-create__form">
          <div className="px-card">
            <Segmented
              label="Start from"
              value={mode}
              onChange={setMode}
              options={[
                { value: "text", label: "Text", icon: <TextAa size={18} /> },
                { value: "image", label: "Image", icon: <ImageIcon size={18} /> },
                { value: "script", label: "Script", icon: <Scroll size={18} /> },
              ]}
            />

            {mode === "script" ? (
              <div className="px-empty px-empty--inline">
                <Scroll size={30} weight="duotone" />
                <p>Script Studio writes the scenes for you, then makes each one as a shot.</p>
                <Link to="/pixels/script" className="px-btn px-btn--primary">Open Script Studio <ArrowRight size={16} weight="bold" /></Link>
              </div>
            ) : (
              <>
                {mode === "image" && (
                  <label className={`px-drop${image ? " has-file" : ""}`}>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) setImage({ name: f.name, url: URL.createObjectURL(f) });
                      }}
                    />
                    {image ? (
                      <>
                        <img src={image.url} alt="" />
                        <span>{image.name}</span>
                        <button type="button" className="px-sq" aria-label="Remove image" onClick={(e) => { e.preventDefault(); setImage(null); }}><X size={16} /></button>
                      </>
                    ) : (
                      <>
                        <UploadSimple size={28} />
                        <strong>Upload a photo</strong>
                        <small>It becomes the first frame. JPG or PNG, up to 10 MB.</small>
                      </>
                    )}
                  </label>
                )}

                <label className="px-field">
                  <span className="px-field__label">{mode === "image" ? "What should move?" : "Describe your video"}</span>
                  <textarea
                    rows={4}
                    value={prompt}
                    onChange={(e) => setPrompt(e.target.value)}
                    placeholder="A young chef in Lagos flips jollof rice in a big pot, close-up, golden evening light, cinematic"
                  />
                </label>

                <div className="px-coach" aria-live="polite">
                  <div className="px-coach__head">
                    <MagicWand size={18} weight="duotone" />
                    <strong>Prompt coach</strong>
                    <span className={`px-coach__score s${score}`}>{score}/5</span>
                  </div>
                  <div className="px-coach__chips">
                    {checks.map((c) => (
                      <span key={c.id} className={`px-chip${c.ok ? " is-ok" : ""}`}>
                        {c.ok ? <CheckCircle size={14} weight="fill" /> : <Plus size={12} weight="bold" />} {c.label}
                      </span>
                    ))}
                  </div>
                  {score < 5 && prompt.length > 0 && (
                    <p className="px-coach__tip">{checks.find((c) => !c.ok).tip}</p>
                  )}
                </div>
              </>
            )}
          </div>

          {mode !== "script" && (
            <div className="px-card">
              <h2 className="px-card__title">Size and length</h2>
              <Segmented label="Shape" value={ratio} onChange={setRatio} options={RATIOS} />

              <div className="px-field">
                <span className="px-field__label">Length <b>{seconds} seconds</b></span>
                <input type="range" min="4" max="15" step="1" value={seconds} onChange={(e) => setSeconds(Number(e.target.value))} className="px-range" style={{ "--v": `${((seconds - 4) / 11) * 100}%` }} />
                <div className="px-range__ticks"><span>4s</span><span>15s</span></div>
              </div>

              <span className="px-field__label">Quality</span>
              <div className="px-quality">
                {Object.values(QUALITY).map((q) => (
                  <button key={q.id} type="button" className={`px-qopt${quality === q.id ? " is-on" : ""}`} onClick={() => setQuality(q.id)} disabled={finishing && q.id === "draft"}>
                    <span className="px-qopt__top"><strong>{q.label}</strong><em>{q.res}</em></span>
                    <span className="px-qopt__cost"><Coins size={13} weight="fill" /> {q.creditsPerSec} credits / sec</span>
                    <small>{q.note}</small>
                  </button>
                ))}
              </div>
            </div>
          )}

          {mode !== "script" && (
            <div className="px-card">
              <h2 className="px-card__title">Extras <small>free</small></h2>
              <span className="px-field__label"><UsersThree size={16} /> Cast: keep the same character in every video</span>
              <div className="px-cast">
                {CAST.map((c) => {
                  const on = cast.includes(c.id);
                  return (
                    <button key={c.id} type="button" className={`px-castp${on ? " is-on" : ""}`} onClick={() => setCast((xs) => (on ? xs.filter((x) => x !== c.id) : [...xs, c.id]))} aria-pressed={on}>
                      <span className="px-castp__face"><Scene kind={c.kind} /></span>
                      <span>{c.name}</span>
                    </button>
                  );
                })}
                <Link to="/pixels/settings#cast" className="px-castp px-castp--add"><span className="px-castp__face"><Plus size={20} /></span><span>Add</span></Link>
              </div>

              <label className="px-field">
                <span className="px-field__label"><Microphone size={16} /> Voice-over language</span>
                <select value={voice} onChange={(e) => setVoice(e.target.value)}>
                  <option value="">No voice-over</option>
                  {LANGUAGES.map((l) => <option key={l}>{l}</option>)}
                </select>
              </label>
            </div>
          )}
        </div>

        {mode !== "script" && (
          <aside className="px-create__side">
            <div className="px-card px-preview">
              <div className={`px-preview__frame r-${ratio.replace(":", "x")}`}>
                {job ? (
                  <>
                    <Scene kind={template?.kind || "mountains"} className={job.running ? "is-blur" : ""} />
                    {job.running ? (
                      <div className="px-preview__over">
                        <span>Making your {QUALITY[job.quality].label.toLowerCase()}…</span>
                        <i className="px-bar px-bar--light"><b style={{ width: `${job.progress}%` }} /></i>
                        <small>{Math.round(job.progress)}%</small>
                      </div>
                    ) : (
                      <span className="px-time">{`00:${String(job.seconds).padStart(2, "0")}`}</span>
                    )}
                  </>
                ) : image ? (
                  <img src={image.url} alt="" />
                ) : (
                  <div className="px-preview__empty"><DeviceMobile size={28} /><span>{ratio} preview</span></div>
                )}
              </div>
              {job && !job.running && (
                <div className="px-done">
                  <CheckCircle size={20} weight="fill" />
                  <span>Ready. {job.quality === "draft" ? "Like it? Finish it in HD." : "Saved to My Videos."}</span>
                  {job.quality === "draft" && (
                    <button type="button" className="px-btn px-btn--ghost px-btn--sm" onClick={() => { setQuality("hd"); setJob(null); }}>Finish in HD</button>
                  )}
                </div>
              )}
            </div>

            <div className="px-card px-checkout">
              <div className="px-checkout__row"><span>{QUALITY[quality].label} · {QUALITY[quality].res} · {seconds}s</span><b>{QUALITY[quality].creditsPerSec * seconds}</b></div>
              {finishing && <div className="px-checkout__row px-checkout__row--save"><span>Draft already paid</span><b>−{QUALITY.draft.creditsPerSec * seconds}</b></div>}
              <div className="px-checkout__row"><span>Script, cast and voice-over</span><b>Free</b></div>
              <div className="px-checkout__total"><span>Total</span><strong><Coins size={18} weight="fill" /> {cost} credits</strong></div>
              <p className="px-checkout__bal">You have {credits} credits.{short && " Not enough for this video."}</p>
              {short ? (
                <Link to="/pixels/plans#top-up" className="px-btn px-btn--primary px-btn--block px-btn--lg">Buy credits</Link>
              ) : (
                <button type="button" className="px-btn px-btn--primary px-btn--block px-btn--lg" disabled={!ready} onClick={generate}>
                  <Sparkle size={18} weight="fill" /> {job?.running ? "Making…" : quality === "draft" ? "Make a draft" : "Generate video"}
                </button>
              )}
              <p className="px-fineprint">If a render fails, your credits come back on their own.</p>
            </div>
          </aside>
        )}
      </div>

      {/* Phones: price and button stay at the thumb while the form scrolls. */}
      {mode !== "script" && (
        <div className="px-mbar">
          <span className="px-mbar__cost"><Coins size={18} weight="fill" /> {cost}<small> of {credits} credits</small></span>
          {short ? (
            <Link to="/pixels/plans#top-up" className="px-btn px-btn--primary">Buy credits</Link>
          ) : (
            <button type="button" className="px-btn px-btn--primary" disabled={!ready} onClick={generate}>
              <Sparkle size={16} weight="fill" /> {job?.running ? `${Math.round(job.progress)}%` : quality === "draft" ? "Make a draft" : "Generate"}
            </button>
          )}
        </div>
      )}
    </Shell>
  );
}
