/**
 * /api/cv/* route handlers. SERVER ONLY.
 *
 * Plan decisions use the same pure functions as the browser
 * (src/cv-builder/utils/plans.js), applied here inside Firestore transactions
 * with the user identified from their Firebase ID token — so a free user can't
 * hand themselves downloads or Premium features from the browser.
 */
import { FieldValue } from "firebase-admin/firestore";
import { db, identify, verifyCaller, adminStatus } from "./admin.js";
import { computeEntitlement, decideDownload, PLANS } from "../../src/cv-builder/utils/plans.js";
import { grantTransaction, fetchPaystackTransaction, findUserRef } from "./billing.js";
import { scoreCv, optimizeCv, assistCv } from "./ai.js";
import { writeField, FIELD_KINDS, siteSearch, importCv } from "./writing.js";
import { spendAi, spendSearch, visitorKey } from "./quota.js";
import { summarizeAi } from "../../src/cv-builder/utils/aiQuota.js";
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { plan as pfPlan, edit as pfEdit, proofread as pfProofread, cleanOps, costLine as pfCostLine, LIMITS as PF_LIMITS } from "../formatter/assistant.js";

const MIN_CV_TEXT = 100;

function send(res, status, body) {
  return res.status(status).json(body);
}

function body(req) {
  if (req.body && typeof req.body === "object") return req.body;
  try { return JSON.parse(req.body || "{}"); } catch { return {}; }
}

/**
 * Spend one AI call from the user's daily allowance (aiUsage/{uid} in
 * Firestore, so it survives cold starts). Returns the spend, or null after
 * answering 429.
 */
async function spendOrRefuse(res, who, kind, premium) {
  const spend = await spendAi(db(), who, kind, premium);
  if (spend.ok) return spend;
  send(res, 429, { success: false, reason: "ai_limit", error: spend.message, quota: spend.quota });
  return null;
}

async function requireUser(req, res) {
  const who = await verifyCaller(req);
  if (who.uid) return who;
  if (who.error === "not_configured") {
    // A server setup problem, not the user's: say so instead of "please log in".
    send(res, 503, { success: false, reason: "server_config", error: `Server setup problem: ${who.detail}` });
    return null;
  }
  send(res, 401, {
    success: false,
    reason: "auth_required",
    error: who.error === "invalid_token"
      ? `Your sign-in couldn't be verified (${who.detail}).`
      : "Please sign in to continue.",
  });
  return null;
}

// ── GET /api/cv/health ── setup check (no secrets): open it in a browser.
async function health(req, res) {
  const status = adminStatus();
  return send(res, status.ok ? 200 : 503, {
    firebaseAdmin: status.ok ? "ok" : status.error,
    firebaseProjectId: status.projectId,
    paystackSecretKey: process.env.PAYSTACK_SECRET_KEY ? "set" : "MISSING",
    paystackPlanMonthly: process.env.PAYSTACK_PLAN_MONTHLY ? "set" : "missing (Monthly will be one-time, no auto-renew)",
    paystackPlanYearly: process.env.PAYSTACK_PLAN_YEARLY ? "set" : "missing (Yearly will be one-time, no auto-renew)",
    anthropicApiKey: process.env.ANTHROPIC_API_KEY ? "set" : "MISSING",
  });
}

async function loadUser(uid) {
  const snap = await db().collection("users").doc(uid).get();
  return snap.exists ? snap.data() : {};
}

/** Premium-only gate for the AI features. Returns the user, or null after responding. */
async function requirePremium(req, res) {
  const who = await requireUser(req, res);
  if (!who) return null;
  if (who.admin) return who;
  const ent = computeEntitlement(await loadUser(who.uid));
  if (!ent.premium) {
    send(res, 402, {
      success: false,
      reason: "premium_feature",
      error: "ATS checks and AI optimization are Premium features.",
      entitlement: ent,
    });
    return null;
  }
  return who;
}

// ── GET /api/cv/access ── the caller's current plan and allowance
// Also returns today's AI use, which only the server can read (aiUsage is
// closed to the browser), for the Plan & payments page.
async function access(req, res) {
  const who = await requireUser(req, res);
  if (!who) return;
  const [user, usage] = await Promise.all([
    loadUser(who.uid),
    db().collection("aiUsage").doc(who.uid).get(),
  ]);
  const entitlement = computeEntitlement(user);
  const ai = summarizeAi(usage.exists ? usage.data() : {}, entitlement.premium || who.admin);
  return send(res, 200, { success: true, entitlement, ai });
}

// ── POST /api/cv/download { template, cvId? } ── spend one download
async function download(req, res) {
  if (req.method !== "POST") return send(res, 405, { error: "Method not allowed" });
  const who = await requireUser(req, res);
  if (!who) return;
  const { template, cvId } = body(req);

  const userRef = db().collection("users").doc(who.uid);
  const decision = await db().runTransaction(async (t) => {
    const snap = await t.get(userRef);
    const d = decideDownload(snap.exists ? snap.data() : {}, { template: Number(template) });
    if (d.ok && Object.keys(d.update).length) {
      t.set(userRef, { ...d.update, updatedAt: new Date() }, { merge: true });
    }
    return d;
  });

  if (!decision.ok) {
    return send(res, 402, { success: false, reason: decision.reason, entitlement: decision.entitlement });
  }

  // Best effort: per-CV download count for the admin panel.
  if (cvId && typeof cvId === "string") {
    try {
      const cvRef = db().collection("cvs").doc(cvId);
      const cvSnap = await cvRef.get();
      if (cvSnap.exists && cvSnap.data().ownerId === who.uid) {
        await cvRef.update({ downloadCount: FieldValue.increment(1), lastDownloadedAt: new Date() });
      }
    } catch (err) {
      console.error("download count update failed:", err.message);
    }
  }

  return send(res, 200, { success: true, kind: decision.kind, entitlement: decision.entitlement });
}

// ── POST /api/cv/ats-score { cvText, jobDescription } ── Premium
async function atsScore(req, res) {
  if (req.method !== "POST") return send(res, 405, { error: "Method not allowed" });
  const who = await requirePremium(req, res);
  if (!who) return;
  const { cvText, jobDescription } = body(req);
  if (!cvText || cvText.trim().length < MIN_CV_TEXT) {
    return send(res, 400, {
      success: false,
      error: "CV text is too short. Please provide a complete CV (at least 100 characters).",
    });
  }
  const spend = await spendOrRefuse(res, who, "ats", true);
  if (!spend) return;
  try {
    const result = await scoreCv({ cvText: String(cvText).slice(0, 20000), jobDescription: String(jobDescription || "").slice(0, 8000) });
    return send(res, 200, { success: true, ...result, quota: spend.quota });
  } catch (err) {
    await spend.refund();
    console.error("ATS scoring error:", err);
    return send(res, 500, { success: false, error: err.message || "Could not analyze CV" });
  }
}

// ── POST /api/cv/optimize { cvText, improvements, atsScore, jobDescription } ── Premium
async function optimize(req, res) {
  if (req.method !== "POST") return send(res, 405, { error: "Method not allowed" });
  const who = await requirePremium(req, res);
  if (!who) return;
  const { cvText, improvements, atsScore: score, jobDescription } = body(req);
  if (!cvText || cvText.trim().length < MIN_CV_TEXT) {
    return send(res, 400, { success: false, error: "CV text required (at least 100 characters)" });
  }
  const spend = await spendOrRefuse(res, who, "optimize", true);
  if (!spend) return;
  try {
    const cv = await optimizeCv({
      cvText: String(cvText).slice(0, 20000),
      improvements: Array.isArray(improvements) ? improvements.slice(0, 10) : [],
      atsScore: score,
      jobDescription: String(jobDescription || "").slice(0, 8000),
    });
    return send(res, 200, { success: true, cv, quota: spend.quota });
  } catch (err) {
    await spend.refund();
    console.error("CV optimization error:", err);
    return send(res, 500, { success: false, error: err.message || "Could not optimize CV" });
  }
}

// ── POST /api/cv/assist { cv, instruction, documentText, previous } ──
// The builder's quick-edit box. Open to every signed-in user; the daily
// allowance (src/cv-builder/utils/aiQuota.js) is smaller on Free.
const ASSIST_MAX = { cv: 24000, instruction: 4000, document: 15000 };

async function assist(req, res) {
  if (req.method !== "POST") return send(res, 405, { error: "Method not allowed" });
  const who = await requireUser(req, res);
  if (!who) return;
  const premium = who.admin || computeEntitlement(await loadUser(who.uid)).premium;
  const { cv, instruction, documentText, previous } = body(req);
  const ask = String(instruction || "").trim().slice(0, ASSIST_MAX.instruction);
  const doc = String(documentText || "").trim().slice(0, ASSIST_MAX.document);
  if (!ask && !doc) return send(res, 400, { success: false, error: "Tell me what to change." });
  if (!cv || typeof cv !== "object" || JSON.stringify(cv).length > ASSIST_MAX.cv) {
    return send(res, 400, { success: false, error: "This CV is too large to edit here. Please use the form." });
  }
  const spend = await spendOrRefuse(res, who, "assist", premium);
  if (!spend) return;
  try {
    const result = await assistCv({
      cv,
      instruction: ask || "Fill in my CV from this document.",
      documentText: doc,
      previous: previous && typeof previous === "object"
        ? { instruction: String(previous.instruction || "").slice(0, 500), note: String(previous.note || "").slice(0, 400) }
        : null,
    });
    return send(res, 200, { success: true, ...result, quota: spend.quota });
  } catch (err) {
    await spend.refund();
    console.error("CV assist error:", err);
    return send(res, 500, { success: false, error: err.message || "Could not make that change" });
  }
}

// ── POST /api/cv/import { documentText, instruction } ──
// Fill the builder from an uploaded CV. The browser has already read the file
// without AI; this sorts the text into fields. Counts as one quick edit.
const IMPORT_MAX = { document: 20000, instruction: 1000 };

async function importRoute(req, res) {
  if (req.method !== "POST") return send(res, 405, { error: "Method not allowed" });
  const who = await requireUser(req, res);
  if (!who) return;
  const input = body(req);
  const documentText = String(input.documentText || "").trim().slice(0, IMPORT_MAX.document);
  const instruction = String(input.instruction || "").trim().slice(0, IMPORT_MAX.instruction);
  if (documentText.length < 30) {
    return send(res, 400, { success: false, error: "We couldn't find enough text in that file." });
  }
  const premium = who.admin || computeEntitlement(await loadUser(who.uid)).premium;
  const spend = await spendOrRefuse(res, who, "assist", premium);
  if (!spend) return;
  try {
    const { fields, note } = await importCv({ documentText, instruction });
    return send(res, 200, { success: true, fields, note, quota: spend.quota });
  } catch (err) {
    await spend.refund();
    console.error("CV import error:", err.message);
    const friendly = /too long/.test(err.message) ? err.message : "We couldn't fill in your CV from that file. Nothing was used, so please try again.";
    return send(res, 502, { success: false, error: friendly });
  }
}

// ── POST /api/cv/write { kind, context } ──
// The builder's "suggest" buttons (summary, skills, responsibilities...).
// Replaces /api/claude, which took any prompt from anyone: the server now
// builds the prompt from a few named facts, and each call is counted.
async function write(req, res) {
  if (req.method !== "POST") return send(res, 405, { error: "Method not allowed" });
  const input = body(req);
  if (input.prompt && !input.kind) {
    return send(res, 400, { success: false, error: "Please refresh the page to use suggestions." });
  }
  const who = await requireUser(req, res);
  if (!who) return;
  const kind = String(input.kind || "");
  if (!FIELD_KINDS.includes(kind)) return send(res, 400, { success: false, error: "Unknown suggestion." });
  const premium = who.admin || computeEntitlement(await loadUser(who.uid)).premium;
  const spend = await spendOrRefuse(res, who, "write", premium);
  if (!spend) return;
  try {
    const text = await writeField(kind, input.context && typeof input.context === "object" ? input.context : {});
    return send(res, 200, { success: true, text, quota: spend.quota });
  } catch (err) {
    await spend.refund();
    console.error("CV write error:", err.message);
    return send(res, 502, { success: false, error: "The suggestion didn't finish. Please try again." });
  }
}

// ── POST /api/cv/site-search { query } ──
// The homepage search box, for signed-out visitors. Used to call Anthropic
// from the browser with a VITE_ key, which put the key in the public bundle.
async function siteSearchRoute(req, res) {
  if (req.method !== "POST") return send(res, 405, { error: "Method not allowed" });
  const query = String(body(req).query || "").trim().slice(0, 80);
  if (query.length < 3) return send(res, 400, { success: false, error: "Type a few more letters." });
  let allowed = false;
  try {
    allowed = await spendSearch(db(), visitorKey(req));
  } catch (err) {
    console.error("site search allowance failed:", err.message);
  }
  // A quiet empty answer: the page still shows its own matches.
  if (!allowed) return send(res, 200, { success: true, text: "" });
  try {
    return send(res, 200, { success: true, text: await siteSearch(query) });
  } catch (err) {
    console.error("site search failed:", err.message);
    return send(res, 200, { success: true, text: "" });
  }
}

// ── POST /api/cv/start-checkout { plan } ──
// Creates the Paystack transaction on the server, so plan codes (server-only
// env vars) and the price never come from the browser. The browser only gets
// a one-time access code to open the popup, plus the reference to verify.
async function startCheckout(req, res) {
  if (req.method !== "POST") return send(res, 405, { error: "Method not allowed" });
  const who = await requireUser(req, res);
  if (!who) return;

  const { plan } = body(req);
  const info = PLANS[plan];
  if (!info) return send(res, 400, { success: false, error: "Unknown plan" });

  const email = who.email || (await loadUser(who.uid)).email;
  if (!email) return send(res, 400, { success: false, error: "Your account has no email address for the receipt." });

  // Monthly/Yearly become auto-renewing subscriptions when their plan code is set.
  const planCode = plan === "monthly" ? process.env.PAYSTACK_PLAN_MONTHLY
    : plan === "yearly" ? process.env.PAYSTACK_PLAN_YEARLY
    : null;
  const host = req.headers["x-forwarded-host"] || req.headers.host;
  const reference = `cv_${plan}_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;

  try {
    const out = await fetch("https://api.paystack.co/transaction/initialize", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${process.env.PAYSTACK_SECRET_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        email,
        amount: info.price * 100,
        currency: "NGN",
        reference,
        ...(planCode ? { plan: planCode } : {}),
        // Used only if the popup can't open and we fall back to Paystack's page.
        ...(host ? { callback_url: `https://${host}/dashboard/payments` } : {}),
        metadata: {
          purchase_type: "cv_plan",
          plan,
          uid: who.uid,
          custom_fields: [{ display_name: "Plan", variable_name: "plan", value: info.name }],
        },
      }),
    }).then(r => r.json());

    if (!out.status || !out.data?.access_code) {
      console.error("Paystack initialize failed:", out.message);
      return send(res, 502, { success: false, error: out.message || "Could not start payment. Please try again." });
    }
    return send(res, 200, {
      success: true,
      reference: out.data.reference,
      accessCode: out.data.access_code,
      authorizationUrl: out.data.authorization_url,
    });
  } catch (err) {
    console.error("start-checkout error:", err);
    return send(res, 500, { success: false, error: "Could not reach Paystack. Please try again." });
  }
}

// ── POST /api/cv/verify-payment { reference } ──
// Called by the browser right after Paystack's popup succeeds. Also serves
// book purchases (old /api/verify-paystack-payment), which it only verifies.
async function verifyPayment(req, res) {
  if (req.method !== "POST") return send(res, 405, { error: "Method not allowed" });
  const { reference } = body(req);
  if (!reference) return send(res, 400, { error: "Reference required" });

  try {
    const { tx, message } = await fetchPaystackTransaction(reference);
    if (!tx || tx.status !== "success") {
      return send(res, 400, { verified: false, message: message || "Payment not successful" });
    }

    let grant = { status: "skipped" };
    try {
      grant = await grantTransaction(db(), tx, { source: "verify" });
    } catch (err) {
      // The webhook will still grant; the browser falls back to polling/requery.
      console.error("grant on verify failed:", err);
    }

    let meta = tx.metadata || {};
    if (typeof meta === "string") { try { meta = JSON.parse(meta); } catch { meta = {}; } }
    return send(res, 200, {
      verified: true,
      amount: tx.amount / 100,
      currency: tx.currency,
      email: tx.customer?.email,
      reference: tx.reference,
      purchaseType: meta.purchase_type || "single_cv",
      plan: grant.plan || meta.plan || null,
      grant: grant.status,
    });
  } catch (err) {
    console.error("Verification error:", err);
    return send(res, 500, { error: "Verification failed" });
  }
}

// ── POST /api/cv/requery { reference, userId? } ── "I paid but have no access"
async function requery(req, res) {
  if (req.method !== "POST") return send(res, 405, { error: "Method not allowed" });
  const { reference, userId: bodyUserId } = body(req);
  if (!reference) return send(res, 400, { success: false, message: "Payment reference required" });

  try {
    const who = await identify(req);
    const callerUid = who?.uid || bodyUserId || null;

    const { tx, message } = await fetchPaystackTransaction(String(reference).trim());
    if (!tx || tx.status !== "success") {
      return send(res, 400, {
        success: false,
        message: message || "Payment was not successful",
        paystackStatus: tx?.status,
      });
    }

    const owner = await findUserRef(db(), tx);
    if (!owner) {
      return send(res, 404, { success: false, message: "No user account found with that payment's email" });
    }
    if (callerUid && owner.id !== callerUid) {
      return send(res, 403, { success: false, message: "Payment email does not match logged-in user" });
    }

    const grant = await grantTransaction(db(), tx, { source: "requery" });
    const amount = tx.amount / 100;
    if (grant.status === "already_processed") {
      return send(res, 200, { success: true, alreadyProcessed: true, message: "Payment already verified and credited", amount, plan: grant.plan });
    }
    if (grant.status === "underpaid") {
      return send(res, 400, { success: false, message: "The amount paid doesn't cover this plan. Please contact support." });
    }
    return send(res, 200, {
      success: true,
      message: "Payment verified and access granted",
      amount,
      plan: grant.plan || null,
      purchaseType: grant.plan === "credit" ? "single_cv" : "cv_plan",
    });
  } catch (err) {
    console.error("Requery error:", err);
    return send(res, 500, { success: false, message: "Server error during verification: " + err.message });
  }
}

// ── POST /api/cv/cancel-subscription ── stop auto-renew (access runs to the paid-through date)
async function cancelSubscription(req, res) {
  if (req.method !== "POST") return send(res, 405, { error: "Method not allowed" });
  const who = await requireUser(req, res);
  if (!who) return;

  const userRef = db().collection("users").doc(who.uid);
  const user = await loadUser(who.uid);
  const secret = process.env.PAYSTACK_SECRET_KEY;
  const headers = { Authorization: `Bearer ${secret}`, "Content-Type": "application/json" };

  let code = user.paystackSubscriptionCode || null;
  let token = user.paystackEmailToken || null;

  try {
    if (!code && user.paystackCustomerId != null) {
      const list = await fetch(`https://api.paystack.co/subscription?customer=${user.paystackCustomerId}`, { headers }).then(r => r.json());
      const active = (list.data || []).find(s => s.status === "active" || s.status === "non-renewing");
      if (active) { code = active.subscription_code; token = active.email_token; }
    }
    if (code && !token) {
      const one = await fetch(`https://api.paystack.co/subscription/${code}`, { headers }).then(r => r.json());
      token = one.data?.email_token || null;
    }
    if (!code || !token) {
      await userRef.set({ autoRenew: false, updatedAt: new Date() }, { merge: true });
      return send(res, 200, { success: true, message: "Your plan won't renew. There's no active auto-renewal on this account." });
    }

    const out = await fetch("https://api.paystack.co/subscription/disable", {
      method: "POST",
      headers,
      body: JSON.stringify({ code, token }),
    }).then(r => r.json());
    if (!out.status) {
      return send(res, 400, { success: false, message: out.message || "Paystack could not cancel the subscription." });
    }
    await userRef.set({ autoRenew: false, updatedAt: new Date() }, { merge: true });
    return send(res, 200, { success: true, message: "Auto-renew is off. You keep Premium until the end of the period you paid for." });
  } catch (err) {
    console.error("cancel-subscription error:", err);
    return send(res, 500, { success: false, message: "Could not reach Paystack. Please try again." });
  }
}

// ── POST /api/cv/formatter-ai ── the Project Pilot assistant ──
// { mode: "plan" | "edit" | "proofread", instruction, context, previous, blocks, ticket, planReply }
// The browser sends what the formatter engine found (outline, issues,
// settings), never the whole project. "plan" spends one assistant request;
// when the model needs some paragraphs it gets a signed ticket for one
// "edit" call with just those blocks (no second charge). Each "proofread"
// call (one batch of paragraphs) spends one request.
const TICKET_MS = 15 * 60 * 1000;
const ticketSecret = () => process.env.PF_TICKET_SECRET || process.env.ANTHROPIC_API_KEY || "pf-dev-secret";
const signTicket = (data) => {
  const body = Buffer.from(JSON.stringify(data)).toString("base64url");
  return body + "." + createHmac("sha256", ticketSecret()).update(body).digest("base64url");
};
function readTicket(ticket) {
  const [body, sig] = String(ticket || "").split(".");
  if (!body || !sig) return null;
  const want = createHmac("sha256", ticketSecret()).update(body).digest();
  const got = Buffer.from(sig, "base64url");
  if (got.length !== want.length || !timingSafeEqual(got, want)) return null;
  try {
    return JSON.parse(Buffer.from(body, "base64url").toString());
  } catch {
    return null;
  }
}

/** Use a ticket once: its nonce is recorded on the user's aiUsage document. */
async function spendTicket(uid, nonce) {
  const ref = db().collection("aiUsage").doc(uid);
  return db().runTransaction(async (t) => {
    const snap = await t.get(ref);
    const used = (snap.exists ? snap.data()?.pfTickets : null) || [];
    if (used.includes(nonce)) return false;
    t.set(ref, { pfTickets: [...used.slice(-30), nonce] }, { merge: true });
    return true;
  });
}

const cleanBlocks = (blocks, allowed) =>
  (Array.isArray(blocks) ? blocks : [])
    .filter((b) => b && Number.isInteger(b.id) && (!allowed || allowed(b.id)))
    .map((b) => ({ id: b.id, role: String(b.role || "body").slice(0, 30), text: String(b.text || "").slice(0, 8000) }));

async function formatterAi(req, res) {
  if (req.method !== "POST") return send(res, 405, { error: "Method not allowed" });
  const who = await requireUser(req, res);
  if (!who) return;
  const input = body(req);
  const mode = ["plan", "edit", "proofread"].includes(input.mode) ? input.mode : "plan";
  const context = input.context && typeof input.context === "object" ? input.context : {};
  const maxId = Math.max(0, Math.min(100000, Number(context.maxId) || 0));
  const instruction = String(input.instruction || "").trim().slice(0, PF_LIMITS.instruction);
  const previous = input.previous && typeof input.previous === "object" ? input.previous : null;
  if (mode !== "proofread" && !instruction) return send(res, 400, { success: false, error: "Tell the assistant what to change." });
  if (JSON.stringify(context).length > PF_LIMITS.context + 30000) return send(res, 413, { success: false, error: "This project is too large for the assistant. Ask about one chapter at a time." });

  try {
    if (mode === "edit") {
      const t = readTicket(input.ticket);
      if (!t || t.uid !== who.uid || t.exp < Date.now()) return send(res, 403, { success: false, error: "This step has expired. Please ask again." });
      const inRange = (id) => t.ranges.some(([a, b]) => id >= a && id <= b);
      const blocks = cleanBlocks(input.blocks, inRange);
      if (!blocks.length) return send(res, 400, { success: false, error: "No paragraphs were sent." });
      if (blocks.reduce((n, b) => n + b.text.length, 0) > PF_LIMITS.blocks + 5000) return send(res, 413, { success: false, error: "That part is too long to read at once. Ask about a smaller part." });
      if (!(await spendTicket(who.uid, t.n))) return send(res, 409, { success: false, error: "This step was already used. Please ask again." });
      const planOps = (Array.isArray(input.planOps) ? input.planOps : []).slice(0, 60);
      const out = await pfEdit({ context, instruction, previous, blocks, planReply: String(input.planReply || ""), planOps });
      console.log(pfCostLine("edit", out));
      const ops = cleanOps(out.ops, { textIds: new Set(blocks.map((b) => b.id)), maxId });
      return send(res, 200, { success: true, reply: out.reply, ops });
    }

    const premium = who.admin || computeEntitlement(await loadUser(who.uid)).premium;
    const spend = await spendOrRefuse(res, who, "project", premium);
    if (!spend) return;
    try {
      if (mode === "proofread") {
        const blocks = cleanBlocks(input.blocks);
        if (!blocks.length) {
          await spend.refund();
          return send(res, 400, { success: false, error: "No paragraphs were sent." });
        }
        if (blocks.reduce((n, b) => n + b.text.length, 0) > PF_LIMITS.blocks + 5000) {
          await spend.refund();
          return send(res, 413, { success: false, error: "That batch is too long. Please try again." });
        }
        const out = await pfProofread({ blocks });
        console.log(pfCostLine("proofread", out));
        const ops = cleanOps(out.ops, { textIds: new Set(blocks.map((b) => b.id)), maxId: Math.max(maxId, ...blocks.map((b) => b.id)) });
        return send(res, 200, { success: true, reply: out.reply, ops, quota: spend.quota });
      }

      const out = await pfPlan({ context, instruction, previous });
      console.log(pfCostLine("plan", out));
      const ops = cleanOps(out.ops.filter((o) => o.op !== "replace" && o.op !== "rewrite"), { maxId });
      // Ranges to read, clipped to the limit.
      let budget = PF_LIMITS.readBlocks;
      const ranges = [];
      for (const r of out.read) {
        const a = Math.max(0, Math.min(maxId, Number(r.from) | 0));
        const b = Math.max(a, Math.min(maxId, Number(r.to) | 0, a + budget - 1));
        if (budget <= 0) break;
        ranges.push([a, b]);
        budget -= b - a + 1;
      }
      const ticket = ranges.length ? signTicket({ uid: who.uid, exp: Date.now() + TICKET_MS, n: randomBytes(9).toString("base64url"), ranges }) : null;
      return send(res, 200, { success: true, reply: out.reply, ops, read: ranges, ticket, quota: spend.quota });
    } catch (err) {
      await spend.refund();
      throw err;
    }
  } catch (err) {
    console.error("Formatter assistant error:", err);
    return send(res, err.status || 500, { success: false, error: err.message || "The assistant could not finish. Please try again." });
  }
}

export const routes = {
  "formatter-ai": formatterAi,
  health,
  access,
  download,
  "ats-score": atsScore,
  optimize,
  assist,
  import: importRoute,
  write,
  "site-search": siteSearchRoute,
  "start-checkout": startCheckout,
  "verify-payment": verifyPayment,
  requery,
  "cancel-subscription": cancelSubscription,
};
