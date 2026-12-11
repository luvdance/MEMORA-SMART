// The project assistant: the student says what their supervisor asked for
// (or picks a quick action), the assistant proposes changes, and the
// student ticks the ones to keep. The engine applies them; each applied
// set is a version that Undo can take back.

import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { ask, proofread, proofScopes, proofIds, validateOps, describe, buildContext, AssistantError } from "./assistant.js";

const QUICK = [
  { id: "issues", icon: "fa-wand-magic-sparkles", title: "Fix the issues found", sub: "Goes straight to what the checks flagged" },
  { id: "proof", icon: "fa-spell-check", title: "Proofread", sub: "Spelling and grammar, chapter by chapter" },
  { id: "supervisor", icon: "fa-user-graduate", title: "Supervisor's corrections", sub: "Paste what you were asked to fix" },
  { id: "paraphrase", icon: "fa-pen-nib", title: "Paraphrase a section", sub: "New wording, same meaning and citations" },
];

const PROMPTS = {
  supervisor: "My supervisor asked me to: ",
  paraphrase: "Paraphrase section ",
};

const EXAMPLES = [
  "Change the line spacing to double and use 1.5 inch left margin",
  "Move Operational Definition of Terms to the end of Chapter One",
  "Section 2.3 should be a sub-heading under 2.2",
  "Add a Limitations of the Study section after Scope of the Study",
];

function Change({ op, d, checked, onToggle, onJump, disabled }) {
  const [open, setOpen] = useState(false);
  const target = op.id ?? op.after ?? op.from;
  return (
    <li className={`pf-ai-change ${checked ? "" : "is-off"}`}>
      <label className="pf-ai-change__check">
        <input type="checkbox" checked={checked} onChange={onToggle} disabled={disabled} />
        <span className="pf-ai-change__box" aria-hidden="true">
          <i className="fa-solid fa-check" />
        </span>
      </label>
      <div className="pf-ai-change__body">
        <div className="pf-ai-change__head">
          <span className="pf-ai-change__kind">
            <i className={`fa-solid ${d.icon}`} aria-hidden="true" /> {d.kind}
          </span>
          {target != null && op.op !== "setting" && !disabled && (
            <button type="button" className="pf-ai-change__go" onClick={() => onJump(target)} title="Show in the pages">
              <i className="fa-solid fa-location-crosshairs" aria-hidden="true" />
              <span className="pf-sr">Show in the pages</span>
            </button>
          )}
        </div>
        <p className="pf-ai-change__title">{d.title}</p>
        {d.detail && <p className="pf-ai-change__detail">{d.detail}</p>}
        {(d.before || d.after) && !d.long && (
          <p className="pf-ai-diff">
            {d.before && <del>{d.before}</del>}
            {d.before && d.after && <i className="fa-solid fa-arrow-right-long" aria-hidden="true" />}
            {d.after && <ins>{d.after}</ins>}
          </p>
        )}
        {d.long && (
          <>
            <button type="button" className="pf-ai-change__more" onClick={() => setOpen((o) => !o)}>
              {open ? "Hide the text" : "Show the text"} <i className={`fa-solid fa-chevron-${open ? "up" : "down"}`} aria-hidden="true" />
            </button>
            {open && (
              <div className="pf-ai-long">
                {d.before && (
                  <div>
                    <span>Before</span>
                    <p>{d.before}</p>
                  </div>
                )}
                <div>
                  <span>{d.before ? "After" : "New text"}</span>
                  <p>{d.after}</p>
                </div>
              </div>
            )}
          </>
        )}
        {op.why && <p className="pf-ai-change__why">{op.why}</p>}
      </div>
    </li>
  );
}

function Proposal({ msg, onApply, onDiscard, onJump, busy }) {
  const [on, setOn] = useState(() => msg.ops.map(() => true));
  // Described when proposed: after applying, ids and values have moved on.
  const ds = msg.views;
  const count = on.filter(Boolean).length;
  const settled = msg.state !== "pending";
  return (
    <div className="pf-ai-proposal">
      <div className="pf-ai-proposal__bar">
        <strong>
          {msg.ops.length} change{msg.ops.length === 1 ? "" : "s"}
        </strong>
        {!settled && msg.ops.length > 1 && (
          <button type="button" className="pf-link" onClick={() => setOn(on.map(() => count !== msg.ops.length))}>
            {count === msg.ops.length ? "Untick all" : "Tick all"}
          </button>
        )}
      </div>
      <ul className="pf-ai-changes">
        {msg.ops.map((op, i) => (
          <Change
            key={i}
            op={op}
            d={ds[i]}
            checked={on[i]}
            disabled={settled}
            onToggle={() => setOn(on.map((v, j) => (j === i ? !v : v)))}
            onJump={onJump}
          />
        ))}
      </ul>
      {msg.state === "pending" ? (
        <div className="pf-ai-proposal__actions">
          <button type="button" className="pf-btn pf-btn--primary" disabled={!count || busy} onClick={() => onApply(msg.ops.filter((_, i) => on[i]))}>
            <i className="fa-solid fa-check-double" aria-hidden="true" />
            {busy ? "Applying" : `Apply ${count} change${count === 1 ? "" : "s"}`}
          </button>
          <button type="button" className="pf-btn pf-btn--ghost" onClick={onDiscard} disabled={busy}>
            Discard
          </button>
        </div>
      ) : (
        <p className={`pf-ai-proposal__done ${msg.state === "discarded" ? "is-muted" : msg.state === "stale" ? "is-warn" : ""}`}>
          {msg.state === "applied" ? (
            <>
              <i className="fa-solid fa-circle-check" aria-hidden="true" /> {msg.summary}
            </>
          ) : msg.state === "stale" ? (
            <>
              <i className="fa-solid fa-clock-rotate-left" aria-hidden="true" /> The project has changed since this answer, so it was not applied. Ask again.
            </>
          ) : (
            "Discarded. Nothing was changed."
          )}
        </p>
      )}
      {msg.skipped?.length > 0 && (
        <ul className="pf-ai-skipped">
          {msg.skipped.map((s, i) => (
            <li key={i}>
              <i className="fa-solid fa-triangle-exclamation" aria-hidden="true" /> {s}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export default function AssistantPanel({ file, result, profile, docKey, getTexts, onApply, onJump, busy, signedIn }) {
  const [thread, setThread] = useState([]);
  const [input, setInput] = useState("");
  const [working, setWorking] = useState(null); // progress text while asking
  const [quota, setQuota] = useState(null);
  const [proofOpen, setProofOpen] = useState(false);
  const [scope, setScope] = useState("all");
  const box = useRef(null);
  const end = useRef(null);
  const items = result.items;
  const scopes = useMemo(() => proofScopes(items), [items]);

  useEffect(() => {
    end.current?.scrollIntoView({ block: "end", behavior: "smooth" });
  }, [thread, working]);

  // A new project starts a new conversation.
  useEffect(() => {
    setThread([]);
  }, [file?.name]);

  const update = (id, patch) => setThread((t) => t.map((m) => (m.id === id ? { ...m, ...patch } : m)));
  const lastExchange = () => {
    const a = [...thread].reverse().find((m) => m.role === "assistant" && m.text);
    const u = [...thread].reverse().find((m) => m.role === "user");
    return u && a ? { instruction: u.text, reply: a.text } : null;
  };

  const run = async (label, job) => {
    const uid = Date.now();
    const docKeyAt = docKey; // the version this answer is about
    setThread((t) => [...t, { id: uid, role: "user", text: label }]);
    setWorking("Starting");
    try {
      const out = await job();
      if (out.quota) setQuota(out.quota);
      const ops = validateOps(out.ops, items);
      const views = ops.map((op) => describe(op, items, profile));
      setThread((t) => [...t, { id: uid + 1, role: "assistant", text: out.reply, ops, views, docKey: docKeyAt, state: ops.length ? "pending" : "none", label }]);
    } catch (err) {
      const e = err instanceof AssistantError ? err : new AssistantError(err.message);
      if (e.quota) setQuota(e.quota);
      setThread((t) => [...t, { id: uid + 1, role: "error", text: e.message, reason: e.reason }]);
    } finally {
      setWorking(null);
    }
  };

  const send = (text) => {
    const instruction = (text ?? input).trim();
    if (!instruction || working) return;
    setInput("");
    const previous = lastExchange();
    const context = buildContext({ file, result, profile });
    run(instruction, () => ask({ instruction, context, previous, getTexts, onStep: setWorking }));
  };

  const startProof = () => {
    const ids = proofIds(items, scope);
    const label = `Proofread: ${scopes.find((s) => s.id === scope)?.label || "project"}`;
    setProofOpen(false);
    if (!ids.length) {
      setThread((t) => [...t, { id: Date.now(), role: "error", text: "There is no text to proofread in that part." }]);
      return;
    }
    const context = buildContext({ file, result, profile });
    run(label, async () => proofread({ blocks: await getTexts(ids), context, onStep: setWorking }));
  };

  const quick = (id) => {
    if (id === "issues") send("Fix the problems the checks found, where they can be fixed. Explain anything I must fix myself.");
    else if (id === "proof") setProofOpen((o) => !o);
    else {
      setInput(PROMPTS[id]);
      requestAnimationFrame(() => {
        box.current?.focus();
        box.current?.setSelectionRange(PROMPTS[id].length, PROMPTS[id].length);
      });
    }
  };

  const apply = async (msg, ops) => {
    if (msg.docKey !== docKey) {
      update(msg.id, { state: "stale" });
      return;
    }
    let out;
    try {
      out = await onApply(ops, msg.label);
    } catch (err) {
      setThread((t) => [...t, { id: Date.now(), role: "error", text: `The changes could not be applied: ${err.message || "unknown error"}. Your project is unchanged.` }]);
      return;
    }
    const ok = out.results.filter((r) => r.ok).length;
    update(msg.id, {
      state: "applied",
      summary: ok === ops.length ? `Applied ${ok} change${ok === 1 ? "" : "s"}. Undo in the top bar takes them back.` : `Applied ${ok} of ${ops.length} changes.`,
      skipped: out.results.filter((r) => !r.ok && r.message).map((r) => r.message),
    });
  };

  const proofWords = useMemo(() => {
    if (!proofOpen) return 0;
    const ids = new Set(proofIds(items, scope));
    return items.reduce((n, it) => (ids.has(it.id) ? n + (it.text || "").split(/\s+/).length : n), 0);
  }, [proofOpen, items, scope]);
  const proofCost = Math.max(1, Math.ceil((proofWords * 6.2) / 40000));

  if (!signedIn) {
    return (
      <div className="pf-ai pf-ai--empty">
        <div className="pf-ai-hero">
          <span className="pf-ai-hero__icon">
            <i className="fa-solid fa-wand-magic-sparkles" aria-hidden="true" />
          </span>
          <h3>Sign in to use the assistant</h3>
          <p>The assistant makes your supervisor's corrections, proofreads and paraphrases. Formatting works without signing in.</p>
          <Link className="pf-btn pf-btn--primary" to="/auth">
            Sign in
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="pf-ai">
      <div className="pf-ai__scroll">
        <div className="pf-ai-intro">
          <div className="pf-ai-intro__head">
            <span className="pf-ai-hero__icon is-small">
              <i className="fa-solid fa-wand-magic-sparkles" aria-hidden="true" />
            </span>
            <div>
              <h3>Project assistant</h3>
              <p>Tell it what your supervisor asked for. It finds the right places and Project Pilot makes the changes after you check them.</p>
            </div>
          </div>
          {quota && quota.limit != null && (
            <p className="pf-ai-quota">
              <i className="fa-solid fa-bolt" aria-hidden="true" /> {quota.left} of {quota.limit} requests left today
            </p>
          )}
        </div>

        {thread.length === 0 && (
          <>
            <div className="pf-ai-quick">
              {QUICK.map((q) => (
                <button key={q.id} type="button" className={`pf-ai-quick__item ${q.id === "proof" && proofOpen ? "is-on" : ""}`} onClick={() => quick(q.id)} disabled={!!working}>
                  <i className={`fa-solid ${q.icon}`} aria-hidden="true" />
                  <strong>{q.title}</strong>
                  <small>{q.sub}</small>
                </button>
              ))}
            </div>
            {!proofOpen && (
              <div className="pf-ai-examples">
                <p>Try asking</p>
                {EXAMPLES.map((ex) => (
                  <button key={ex} type="button" onClick={() => send(ex)} disabled={!!working}>
                    <i className="fa-regular fa-comment" aria-hidden="true" /> {ex}
                  </button>
                ))}
              </div>
            )}
          </>
        )}

        {proofOpen && (
          <div className="pf-ai-proof">
            <label className="pf-field">
              <span className="pf-field__label">Which part?</span>
              <select className="pf-select" value={scope} onChange={(e) => setScope(e.target.value)}>
                {scopes.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.label}
                  </option>
                ))}
              </select>
            </label>
            <p className="pf-ai-proof__note">
              About {proofWords.toLocaleString()} words · uses {proofCost} request{proofCost === 1 ? "" : "s"}. References and tables are left alone.
            </p>
            <div className="pf-ai-proposal__actions">
              <button type="button" className="pf-btn pf-btn--primary" onClick={startProof} disabled={!!working || !proofWords}>
                <i className="fa-solid fa-spell-check" aria-hidden="true" /> Proofread
              </button>
              <button type="button" className="pf-btn pf-btn--ghost" onClick={() => setProofOpen(false)}>
                Cancel
              </button>
            </div>
          </div>
        )}

        <ol className="pf-ai-thread">
          {thread.map((m) => (
            <li key={m.id} className={`pf-ai-msg pf-ai-msg--${m.role}`}>
              {m.role === "user" && <p>{m.text}</p>}
              {m.role === "error" && (
                <p>
                  <i className="fa-solid fa-circle-exclamation" aria-hidden="true" /> {m.text}
                  {m.reason === "ai_limit" && (
                    <>
                      {" "}
                      <Link to="/dashboard/payments">See plans</Link>
                    </>
                  )}
                </p>
              )}
              {m.role === "assistant" && (
                <>
                  <div className="pf-ai-msg__who">
                    <i className="fa-solid fa-wand-magic-sparkles" aria-hidden="true" /> Assistant
                  </div>
                  {m.text && <p>{m.text}</p>}
                  {m.ops?.length > 0 && (
                    <Proposal
                      msg={m}
                      busy={busy}
                      onJump={onJump}
                      onApply={(ops) => apply(m, ops)}
                      onDiscard={() => update(m.id, { state: "discarded" })}
                    />
                  )}
                </>
              )}
            </li>
          ))}
          {working && (
            <li className="pf-ai-msg pf-ai-msg--assistant is-working">
              <span className="pf-ai-dots" aria-hidden="true">
                <i />
                <i />
                <i />
              </span>
              {working}…
            </li>
          )}
        </ol>
        <div ref={end} />
      </div>

      <form
        className="pf-ai-composer"
        onSubmit={(e) => {
          e.preventDefault();
          send();
        }}
      >
        {thread.length > 0 && !working && (
          <div className="pf-ai-composer__tools">
            <button type="button" onClick={() => setProofOpen((o) => !o)}>
              <i className="fa-solid fa-spell-check" aria-hidden="true" /> Proofread
            </button>
            <button type="button" onClick={() => send("Fix the problems the checks found, where they can be fixed. Explain anything I must fix myself.")}>
              <i className="fa-solid fa-wand-magic-sparkles" aria-hidden="true" /> Fix issues
            </button>
            <button type="button" onClick={() => setThread([])}>
              <i className="fa-solid fa-rotate-left" aria-hidden="true" /> New chat
            </button>
          </div>
        )}
        <div className="pf-ai-composer__box">
          <textarea
            ref={box}
            value={input}
            rows={2}
            maxLength={3000}
            placeholder="What did your supervisor ask you to fix?"
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                send();
              }
            }}
            disabled={!!working}
            aria-label="Message the assistant"
          />
          <button type="submit" className="pf-ai-send" disabled={!input.trim() || !!working} aria-label="Send">
            <i className="fa-solid fa-paper-plane" aria-hidden="true" />
          </button>
        </div>
        <p className="pf-ai-composer__hint">Enter to send · Shift+Enter for a new line · Nothing changes until you apply it</p>
      </form>
    </div>
  );
}
