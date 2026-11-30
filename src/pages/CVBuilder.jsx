import { useState, useRef, useEffect, useMemo } from "react";
import { useParams, useNavigate, useSearchParams } from "react-router-dom";
import { readReturnTrip, clearReturnTrip } from "../cv-builder/utils/returnTrip";
import CVNavbar from "../cv-builder/components/CVNavbar";
import CVForm from "../cv-builder/components/CVForm";
import CVPreview from "../cv-builder/components/CVPreview";
import { MobileAppBar, MobileTabBar, MobilePreviewBar } from "../cv-builder/components/mobile/MobileShell";
import MobileDesignPanel from "../cv-builder/components/mobile/MobileDesignPanel";
import MobileMoreSheet from "../cv-builder/components/mobile/MobileMoreSheet";
import "../cv-builder/CVMobile.css";
import { emptyCV, ACCENT, defaultFormat, defaultTheme, DEFAULT_SECTION_ORDER, resolveTheme, migrateCV, normalizeSectionOrder } from "../cv-builder/utils/constants";
import { saveCV, loadCV, adminSaveCV } from "../cv-builder/utils/cvService";
import { shrinkPhoto } from "../cv-builder/utils/imageCompress";
import { useAuth } from "../context/AuthContext";
import { useEntitlement, consumeDownload } from "../cv-builder/utils/cvAccess";
import { PLANS, formatResetIn, describeEntitlement, toMillis } from "../cv-builder/utils/plans";
import { isPremiumTemplate, PREMIUM_TEMPLATES } from "../cv-builder/utils/templateMeta";
import { mergeOptimizedCV } from "../cv-builder/utils/cvText";
import CVAtsPanel from "../cv-builder/components/CVAtsPanel";
import CVAssist from "../cv-builder/components/CVAssist";
import { openSupport } from "../support/supportApi";
import { doc as fsDoc, getDoc, onSnapshot } from "firebase/firestore";
import { db } from "../firebase";
import PaywallModal from "../components/PaywallModal";
import "../cv-builder/CVBuilder.css";
import { printCV, printNeedsPdf, isAppleMobile } from "../cv-builder/utils/printEngine";
import { downloadCVPdf, buildCvPdfBlob } from "../cv-builder/utils/pdfEngine";
import PaymentRequery from "../components/PaymentRequery";
import CVShareSheet from "../cv-builder/components/CVShareSheet";
import { customIds } from "../cv-builder/utils/extraSections";
import { track } from "../utils/analytics";
import { TEMPLATE_INFO } from "../cv-builder/utils/sampleCV";
import cvLogo from "../assets/cv logo.png";
import FormatPanel from "../cv-builder/components/FormatPanel";
import SectionOrderPanel from "../cv-builder/components/SectionOrderPanel";

const LOCAL_KEY = "memora_cv_draft";

// adminMode: opened from the admin panel (/admin/cv/:cvId) to review and
// correct a user's saved CV. Saves go straight to the user's document.
export default function CVBuilder({ adminMode = false }) {
  const { cvId: urlCvId } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [returnTrip, setReturnTrip] = useState(() => (adminMode ? null : readReturnTrip(searchParams)));
  const [returning, setReturning] = useState(false);
  const [showOptimizedBanner, setShowOptimizedBanner] = useState(false);

  // ── DRAFT RESTORE ── (never in admin mode: that's the admin's own draft)
  const getSavedDraft = () => {
    if (adminMode) return null;
    try {
      const saved = localStorage.getItem(LOCAL_KEY);
      if (saved) return JSON.parse(saved);
    } catch (e) {}
    return null;
  };
  const draft = getSavedDraft();

  // ── CV STATE ──
  const [cv, setCV] = useState(() => migrateCV(draft?.cv) || emptyCV);
  const [template, setTemplate] = useState(draft?.template ?? 0);
  const [accent, setAccent] = useState(draft?.accent || ACCENT[0]);
  const [format, setFormat] = useState(draft?.format || defaultFormat);
  const [theme, setTheme] = useState(() => resolveTheme(draft?.theme));
  const [sectionOrder, setSectionOrder] = useState(() => normalizeSectionOrder(draft?.sectionOrder));
  const [step, setStep] = useState(0);
  const [tab, setTab] = useState("form");
  const [cvId, setCvId] = useState(urlCvId || null);
  const [isOwner, setIsOwner] = useState(true);

  // Keep the section order in step with the person's own sections: a new one
  // joins the end of the order, a deleted one leaves it.
  const customIdKey = customIds(cv).join(",");
  useEffect(() => {
    const ids = customIdKey ? customIdKey.split(",") : [];
    setSectionOrder((order) => {
      const next = normalizeSectionOrder(order, ids);
      return next.length === order.length && next.every((k, i) => k === order[i]) ? order : next;
    });
  }, [customIdKey]);

  //format button
  const [showFormat, setShowFormat] = useState(false);
  const [showOrder, setShowOrder] = useState(false);

  // ── SAVE STATE ──
  const [saving, setSaving] = useState(false);
  const [saveStatus, setSaveStatus] = useState("");

  // What was last saved, so the Save button can say "Saved" for as long as
  // nothing has changed (not just for 3 seconds). Photos are fingerprinted
  // rather than compared in full.
  const snapshot = useMemo(() => JSON.stringify({
    cv: { ...cv, photo: cv.photo ? `${cv.photo.length}:${cv.photo.slice(-24)}` : null },
    template, accent, format, sectionOrder, theme,
  }), [cv, template, accent, format, sectionOrder, theme]);
  const [savedSnapshot, setSavedSnapshot] = useState(null);
  // Set when a load/save is about to change state: the next snapshot is the saved one.
  const markSavedRef = useRef(false);
  useEffect(() => {
    if (markSavedRef.current) {
      markSavedRef.current = false;
      setSavedSnapshot(snapshot);
    }
  }, [snapshot]);

  // ── DOWNLOAD STATE ──
  const [pdfLoading, setPdfLoading] = useState(false);
  const [showPaywall, setShowPaywall] = useState(false);

  // ── MODAL STATE ──
  // Share sends the PDF itself, so it counts as a download: { file, url, name }.
  const [shareReady, setShareReady] = useState(null);
  const [showDownloadGate, setShowDownloadGate] = useState(false);
  const [showClearModal, setShowClearModal] = useState(false);

  //isMobile state
  const [isMobile, setIsMobile] = useState(window.innerWidth <= 900);
  // ── MOBILE UI STATE ──
  const [showMoreMenu, setShowMoreMenu] = useState(false);

  //PAYWALL
  const [pendingAction, setPendingAction] = useState(null); // "print" | "download" | "ats" | null
  const [paywallReason, setPaywallReason] = useState("upgrade");
  const [paywallEntitlement, setPaywallEntitlement] = useState(null);
  const [showRequery, setShowRequery] = useState(false);
  const [downloadToast, setDownloadToast] = useState(null); // { text, tone }
  const [printReady, setPrintReady] = useState(null); // Safari/phones: { url, name } of the PDF to print

  // "new" (never saved) | "dirty" (unsaved changes) | "saving" | "saved" | "error"
  const saveState = saving ? "saving"
    : saveStatus === "error" ? "error"
    : savedSnapshot !== null && savedSnapshot === snapshot ? "saved"
    : cvId ? "dirty" : "new";

  // ── PLAN ──
  const liveEntitlement = useEntitlement(user);
  // Admins reviewing a CV get every tool; the server lets admins through too.
  const entitlement = adminMode && liveEntitlement
    ? { ...liveEntitlement, premium: true, canUseAi: true }
    : liveEntitlement;

  // ── ATS TOOLS & AI OPTIMIZE ──
  const [showAts, setShowAts] = useState(false);
  const [preOptimizeCV, setPreOptimizeCV] = useState(null); // for Undo

  // ── ADMIN / SUPPORT EDITS ──
  const [adminInfo, setAdminInfo] = useState(null); // admin mode: { ownerId, ownerEmail, ownerName, title }
  const [remoteUpdate, setRemoteUpdate] = useState(null); // owner side: newer admin edit
  const adminSyncedAtRef = useRef(0);

  const previewRef = useRef();

  //ACCENT FIRE
  // ── SYNC ACCENT TO TEMPLATE DEFAULT WHEN TEMPLATE CHANGES ──
  // Skipped once when a saved CV is loaded, so its own accent isn't overwritten.
  const keepAccentRef = useRef(false);
useEffect(() => {
  if (keepAccentRef.current) {
    keepAccentRef.current = false;
    return;
  }
  const templateDefault = TEMPLATE_INFO[template]?.accent;
  if (templateDefault) {
    setAccent(templateDefault);
  }
}, [template]);

//isMobile useEffect
useEffect(() => {
  const handleResize = () => setIsMobile(window.innerWidth <= 900);
  window.addEventListener("resize", handleResize);
  return () => window.removeEventListener("resize", handleResize);
}, []);


  // ── AUTO-SAVE TO LOCALSTORAGE ──
  useEffect(() => {
    if (urlCvId) return;
    try {
      localStorage.setItem(LOCAL_KEY, JSON.stringify({
        cv, template, accent, format, sectionOrder, theme
      }));
    } catch (e) {}
  }, [cv, template, accent, format, sectionOrder, theme, urlCvId]);

  // ── APPLY A SAVED CV DOCUMENT TO THE EDITOR ──
  const applySavedCV = (data) => {
    markSavedRef.current = true;
    setCV(migrateCV(data.data));
    if (data.template !== undefined && data.template !== template) keepAccentRef.current = true;
    setTemplate(data.template ?? 0);
    if (data.accent) setAccent(data.accent);
    if (data.format) setFormat(data.format);
    setSectionOrder(normalizeSectionOrder(data.sectionOrder));
    setTheme(resolveTheme(data.theme));
    adminSyncedAtRef.current = toMillis(data.adminEditedAt) || 0;
  };

  // ── LOAD CV FROM URL ID ──
  useEffect(() => {
    if (!urlCvId) return;
    loadCV(urlCvId).then(async (data) => {
      if (!data) return;
      applySavedCV(data);
      setCvId(urlCvId);
      if (adminMode) {
        // Admins edit someone else's CV: no "Clear", and show whose it is.
        setIsOwner(false);
        let owner = {};
        try {
          const snap = await getDoc(fsDoc(db, "users", data.ownerId));
          owner = snap.exists() ? snap.data() : {};
        } catch (err) {
          console.error("Could not load CV owner:", err);
        }
        setAdminInfo({
          ownerId: data.ownerId,
          ownerEmail: owner.email || "",
          ownerName: owner.name || owner.displayName || "",
          title: data.title || "My CV",
        });
      } else {
        setIsOwner(user?.uid === data.ownerId);
      }
    }).catch((err) => console.error("Could not load CV:", err));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [urlCvId, user?.uid, adminMode]);

  // ── LIVE: SUPPORT EDITED THIS CV ──
  // When an admin corrects the CV while its owner has it open, offer the
  // update instead of letting the owner's next save silently overwrite it.
  useEffect(() => {
    if (adminMode || !cvId || !user?.uid || !isOwner) return undefined;
    return onSnapshot(
      fsDoc(db, "cvs", cvId),
      (snap) => {
        if (!snap.exists() || snap.metadata.hasPendingWrites) return;
        const data = snap.data();
        const editedAt = toMillis(data.adminEditedAt) || 0;
        if (data.lastEditedBy === "admin" && editedAt > adminSyncedAtRef.current) {
          setRemoteUpdate({ id: snap.id, ...data });
        }
      },
      () => {},
    );
  }, [adminMode, cvId, user?.uid, isOwner]);

  const acceptRemoteUpdate = () => {
    if (!remoteUpdate) return;
    applySavedCV(remoteUpdate);
    setRemoteUpdate(null);
    track("cv_support_update_accepted");
  };

  const dismissRemoteUpdate = () => {
    adminSyncedAtRef.current = toMillis(remoteUpdate?.adminEditedAt) || Date.now();
    setRemoteUpdate(null);
  };

  // ── Each new form step starts at the top (the page on phones, the form panel on desktop) ──
  useEffect(() => {
    if (isMobile) window.scrollTo({ top: 0, behavior: "smooth" });
    else document.querySelector(".cv-form-panel")?.scrollTo({ top: 0, behavior: "smooth" });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step]);

  // ── BODY SCROLL LOCK ──
  useEffect(() => {
    document.body.style.overflow = showMoreMenu ? "hidden" : "";
  }, [showMoreMenu]);

  // ── LOAD OPTIMIZED CV FROM ATS CHECKER ──
useEffect(() => {
  const isOptimized = searchParams.get("optimized") === "true";
  if (!isOptimized) return;

  try {
    const optimizedRaw = localStorage.getItem("optimized_cv");
    if (!optimizedRaw) return;

    const optimizedCV = JSON.parse(optimizedRaw);

    setCV(prev => mergeOptimizedCV(prev, optimizedCV));

    setShowOptimizedBanner(true);
    track("optimized_cv_loaded");

    // Clean up
    localStorage.removeItem("optimized_cv");
    localStorage.removeItem("optimized_cv_source");
    window.history.replaceState({}, "", "/dashboard/cv-builder");

    setTimeout(() => setShowOptimizedBanner(false), 8000);
  } catch (err) {
    console.error("Failed to load optimized CV:", err);
  }
}, [searchParams]);

  // ── DOWNLOAD TOAST ──
  const toastTimer = useRef(null);
  const showToast = (text, tone = "success", ms = 5000) => {
    clearTimeout(toastTimer.current);
    setDownloadToast({ text, tone });
    toastTimer.current = setTimeout(() => setDownloadToast(null), ms);
  };

  const describeDownload = (kind, ent, action = "download") => {
    if (kind === "premium") {
      return action === "share" ? "Ready to send. Premium: unlimited." : "Downloading. Premium: unlimited downloads.";
    }
    // Sharing sends the PDF, so it uses a download like Print and Download do.
    const lead = action === "share" ? "Sharing uses a download. " : "";
    if (kind === "credit") {
      return `${lead}Used 1 download credit. ${ent.credits} credit${ent.credits !== 1 ? "s" : ""} left.`;
    }
    const { used, limit, remaining, resetsAt } = ent.free;
    return remaining > 0
      ? `${lead}Free download ${used} of ${limit} used today. ${remaining} left.`
      : `${lead}Free download ${used} of ${limit} used today. Resets ${formatResetIn(resetsAt)}.`;
  };

  // ── OPEN THE PAYWALL ──
  const openPaywall = (reason, ent = entitlement, action = null) => {
    setPaywallReason(reason);
    setPaywallEntitlement(ent);
    setPendingAction(action);
    track("paywall_shown", { reason, action });
    setShowPaywall(true);
  };

  // ── PRINT / DOWNLOAD ──
  // The server decides and records every download (free allowance, credits,
  // Premium), so the count can't be skipped from the browser.
  const runDownload = async (action, { afterPayment = false } = {}) => {
    const doIt = async () => {
      if (action === "print") await triggerPrint();
      else if (action === "share") await prepareShare();
      else await triggerPdfDownload();
    };

    if (adminMode) {
      await doIt();
      return;
    }
    if (!user) {
      setShowDownloadGate(true);
      return;
    }

    if (action === "download") setPdfLoading(true);
    // Print had no visible feedback, so any wait looked like a freeze.
    if (action === "print") showToast("Preparing your CV for printing...", "success", 20000);
    if (action === "share") showToast("Preparing your CV to send...", "success", 20000);
    let result;
    try {
      result = await consumeDownload(user, { template, cvId });
    } catch (err) {
      result = { ok: false, reason: "error", error: err.message };
    }
    if (action === "download") setPdfLoading(false);

    if (result.ok) {
      showToast(describeDownload(result.kind, result.entitlement, action), "success");
      await doIt();
      return;
    }
    if (result.reason === "auth_required") {
      // We already know they're signed in here, so the server couldn't verify
      // the session: show why instead of a misleading "Login to Download".
      showToast(result.error || "Your sign-in couldn't be verified. Please sign out and back in, then try again.", "error", 10000);
      return;
    }
    if (result.reason === "daily_limit" || result.reason === "premium_template") {
      if (afterPayment) {
        // Paid, but the plan hasn't reached the server yet.
        showToast("Your payment is still being confirmed. Use 'Verify payment' if access doesn't start in a minute.", "error", 8000);
        setPendingAction(action);
        setShowRequery(true);
        return;
      }
      openPaywall(result.reason, result.entitlement, action);
      return;
    }
    showToast(
      `We couldn't check your download allowance${result.error ? ` (${result.error})` : ""}. Please check your connection and try again.`,
      "error",
      8000,
    );
  };

  const handlePrint = () => runDownload("print");
  const handleDownloadPDF = () => runDownload("download");
  // Share sends the PDF itself (WhatsApp, email…), so it goes through the
  // same server check as Download: plan, daily allowance, Premium templates.
  const handleShare = () => runDownload("share");

  // Build the PDF once the share is counted, then open the share sheet.
  const prepareShare = async () => {
    try {
      const blob = await buildCvPdfBlob({ previewRef, cv, theme, format });
      const name = `${(cv.name || "My").trim()} CV.pdf`.replace(/[\\/:*?"<>|]+/g, "");
      const file = new File([blob], name, { type: "application/pdf" });
      setDownloadToast(null);
      setShareReady({ file, url: URL.createObjectURL(blob), name });
    } catch (err) {
      console.error("Share failed:", err);
      showToast("We couldn't prepare your CV to send. Please try Download instead.", "error", 8000);
    }
  };

  const closeShareReady = () => {
    const url = shareReady?.url;
    setShareReady(null);
    if (url) setTimeout(() => URL.revokeObjectURL(url), 60000);
  };

const triggerPrint = async () => {
  try {
    if (printNeedsPdf()) {
      // Safari and phones print the server-made PDF (see printNeedsPdf).
      // Opening it needs a fresh tap, so it's offered in a small sheet.
      showToast("Preparing your CV for printing...", "success", 30000);
      const blob = await buildCvPdfBlob({ previewRef, cv, theme, format });
      setDownloadToast(null);
      setPrintReady({ url: URL.createObjectURL(blob), name: `${cv.name || "CV"}.pdf` });
      return;
    }
    await printCV({ previewRef, cv, theme, format });
  } catch (err) {
    console.error("Print failed:", err);
    showToast("Printing couldn't start. Please try Download instead.", "error", 8000);
  }
};

  // Open the print-ready PDF in the browser's PDF viewer, which prints it
  // exactly (no browser header/footer). Falls back to saving it.
  const openPrintPdf = () => {
    if (!printReady) return;
    const opened = window.open(printReady.url, "_blank");
    if (!opened) {
      const a = document.createElement("a");
      a.href = printReady.url;
      a.download = printReady.name;
      document.body.appendChild(a);
      a.click();
      a.remove();
    }
    closePrintReady();
  };

  const closePrintReady = () => {
    const url = printReady?.url;
    setPrintReady(null);
    // The new tab may still be reading it.
    if (url) setTimeout(() => URL.revokeObjectURL(url), 60000);
  };

  // ── TRIGGER ACTUAL PDF DOWNLOAD ──
  const triggerPdfDownload = async () => {
    setPdfLoading(true);
    try {
      await downloadCVPdf({ previewRef, cv, theme, format });
    } catch (err) {
      console.error(err);
      alert(err.message || "PDF download failed. Please try the Print option instead.");
    }
    setPdfLoading(false);
  };

  // ── PAYMENT SUCCESS HANDLER ──
  // verify-payment usually grants the plan before this runs; if it didn't, the
  // webhook will within seconds, so wait briefly before resuming.
  const handlePaymentSuccess = async (plan, result) => {
    track("payment_completed", { plan });
    setShowPaywall(false);
    const action = pendingAction;
    setPendingAction(null);
    showToast(`${PLANS[plan]?.name || "Premium"} is active. Thank you!`, "success");

    if (!action) return;
    if (result?.grant !== "granted" && result?.grant !== "already_processed") {
      await new Promise((r) => setTimeout(r, 4000));
    }
    if (action === "ats") {
      setShowAts(true);
      return;
    }
    await runDownload(action, { afterPayment: true });
  };

  // ── AI OPTIMIZE (in-builder) ──
  const applyOptimized = (optimized) => {
    setPreOptimizeCV(cv);
    setCV(prev => mergeOptimizedCV(prev, optimized));
    setShowOptimizedBanner(true);
  };

  const undoOptimize = () => {
    if (!preOptimizeCV) return;
    setCV(preOptimizeCV);
    setPreOptimizeCV(null);
    setShowOptimizedBanner(false);
    track("builder_optimize_undone");
  };

  // ── SAVE ──
  // Saves first: a saved CV only reaches the database through handleSave, so
  // going straight back would quietly lose every edit made here.
  const backToApplication = async () => {
    setReturning(true);
    const id = await handleSave();
    setReturning(false);
    if (!id) return;
    const { path } = returnTrip;
    clearReturnTrip();
    navigate(path);
  };

  const handleSave = async () => {
    if (!user) {
      navigate("/auth", { state: { from: `/dashboard/cv-builder` } });
      return;
    }
    setSaving(true);
    setSaveStatus("saving");
    try {
      // Drafts made before uploads were compressed can hold a multi-MB photo,
      // which Firestore rejects ("invalid nested entity").
      const photo = await shrinkPhoto(cv.photo);
      const cvData = photo === cv.photo ? cv : { ...cv, photo };
      if (cvData !== cv) setCV(p => ({ ...p, photo }));

      if (adminMode) {
        if (!cvId || !adminInfo?.ownerId) throw new Error("CV not loaded yet");
        await adminSaveCV({
          cvId,
          ownerId: adminInfo.ownerId,
          cvData,
          template,
          accent,
          format,
          sectionOrder,
          theme,
          title: adminInfo.title,
        });
        setSavedSnapshot(snapshot);
        if (cvData !== cv) markSavedRef.current = true;
        setSaveStatus("saved");
        setTimeout(() => setSaveStatus(""), 3000);
        setSaving(false);
        return;
      }

      const id = await saveCV({
        cvId,
        userId: user.uid,
        cvData,
        template,
        accent,
        format,
        sectionOrder,
        theme,
        title: cv.name ? `${cv.name}'s CV` : "My CV",
      });
      setCvId(id);
      setSavedSnapshot(snapshot);
      // A shrunk photo changes state after saving; that version is the saved one.
      if (cvData !== cv) markSavedRef.current = true;
      setSaveStatus("saved");
      window.history.replaceState(null, "", `/cv/${id}`);
      setTimeout(() => setSaveStatus(""), 3000);
      setSaving(false);
      return id;
    } catch (err) {
      console.error(err);
      setSaveStatus("error");
      setTimeout(() => setSaveStatus(""), 3000);
    }
    setSaving(false);
    return null;
  };


  // ── CLEAR ──
  const handleClear = () => {
    setCV(emptyCV);
    setTemplate(0);
    setAccent(ACCENT[0]);
    setFormat(defaultFormat);
    setTheme(defaultTheme);
    setSectionOrder(DEFAULT_SECTION_ORDER);
    setStep(0);
    setCvId(null);
    localStorage.removeItem(LOCAL_KEY);
    setShowClearModal(false);
    window.history.replaceState(null, "", `/dashboard/cv-builder`);
  };

  // ── MOBILE SHEET HANDLERS ──

  return (
    <div className="cvb">

      {!isMobile && (
        <CVNavbar
          cv={cv}
          cvId={cvId}
          template={template} setTemplate={setTemplate}
          accent={accent} setAccent={setAccent}
          entitlement={entitlement}
          onPlan={() => (entitlement?.premium ? navigate("/dashboard/payments", { state: { from: window.location.pathname } }) : openPaywall("upgrade"))}
          adminMode={adminMode}
          sectionOrder={sectionOrder}
          onPrint={handlePrint}
          onDownload={handleDownloadPDF}
          pdfLoading={pdfLoading}
          onSave={handleSave}
          onShare={handleShare}
          onClear={() => setShowClearModal(true)}
          saving={saving}
          saveStatus={saveStatus}
          saveState={saveState}
          isOwner={isOwner}
          user={user}
          format={format}
          theme={theme}
          setTheme={setTheme}
          showFormat={showFormat}
          setShowFormat={setShowFormat}
          showOrder={showOrder}
          setShowOrder={setShowOrder}
        />
        )}

      {isMobile && (
        <MobileAppBar
          cv={cv}
          saving={saving}
          saveState={saveState}
          onSave={handleSave}
          onHome={() => navigate(adminMode ? "/admin" : "/dashboard", adminMode ? { state: { tab: "cvs" } } : undefined)}
          user={user}
          entitlement={entitlement}
          onPlan={() => (entitlement?.premium ? navigate("/dashboard/payments", { state: { from: window.location.pathname } }) : openPaywall("upgrade"))}
          adminMode={adminMode}
        />
      )}

      {/* ADMIN MODE: whose CV this is */}
      {adminMode && (
        <div className="cvb-notice cvb-notice--admin">
          <i className="fas fa-user-shield"></i>
          <div className="cvb-notice__text">
            <strong>Admin editing{adminInfo ? `: ${adminInfo.ownerName || adminInfo.ownerEmail || adminInfo.ownerId}` : "..."}</strong>
            <span>
              {adminInfo?.ownerEmail && adminInfo?.ownerName ? `${adminInfo.ownerEmail} · ` : ""}
              Saving writes straight to this user's CV. They see it next time they open it, or right away if it's open.
            </span>
          </div>
          <button className="cvb-notice__btn" onClick={() => navigate("/admin", { state: { tab: "cvs" } })}>
            <i className="fas fa-arrow-left"></i> Back to admin
          </button>
        </div>
      )}

      {/* OWNER: support corrected this CV while it was open */}
      {remoteUpdate && (
        <div className="cvb-notice cvb-notice--info" role="status">
          <i className="fas fa-user-edit"></i>
          <div className="cvb-notice__text">
            <strong>Memora support updated this CV</strong>
            <span>{remoteUpdate.adminNote || "Load the corrected version to see the changes."}</span>
          </div>
          <button className="cvb-notice__btn cvb-notice__btn--primary" onClick={acceptRemoteUpdate}>Load update</button>
          <button className="cvb-notice__btn" onClick={dismissRemoteUpdate}>Keep mine</button>
        </div>
      )}

      {returnTrip && (
        <div className="cvb-notice">
          <div className="cvb-notice__text">
            <strong>Finish here, then go back to {returnTrip.label}</strong>
            <span>We'll save your CV and return you to your application.</span>
          </div>
          <button className="cvb-notice__btn cvb-notice__btn--primary" disabled={returning} onClick={backToApplication}>
            {returning ? "Saving…" : "Save and go back"}
          </button>
          <button className="cvb-notice__btn" onClick={() => { clearReturnTrip(); setReturnTrip(null); }}>Stay here</button>
        </div>
      )}

      {showOptimizedBanner && (
      <div className="cv-optimized-banner">
        <div className="cv-optimized-banner__icon">
          <i className="fas fa-magic"></i>
        </div>
        <div className="cv-optimized-banner__text">
          <strong>Your CV has been optimized by AI ✨</strong>
          <p>Review the changes below — edit anything before downloading.</p>
        </div>
        {preOptimizeCV && (
          <button className="cvb-notice__btn" onClick={undoOptimize}>
            <i className="fas fa-undo"></i> Undo
          </button>
        )}
        <button
          className="cv-optimized-banner__close"
          onClick={() => { setShowOptimizedBanner(false); setPreOptimizeCV(null); }}
          aria-label="Close"
        >
          <i className="fas fa-times"></i>
        </button>
      </div>
    )}

    {/* PROMPT BAR + ATS TOOLS: one row on desktop, so the form keeps its height.
        The prompt bar is as wide as the form column beneath it. */}
    {(!isMobile || tab === "form") && (
    <div className="cvb__toprow">
      <CVAssist
        cv={cv} setCV={setCV}
        template={template}
        user={user}
        onRequireAuth={() => setShowDownloadGate(true)}
      />

    {/* ATS QUICK ACTIONS + PLAN STATUS (desktop; phones get them on the Edit tab) */}
    {!isMobile && (
    <div className="cvb__ats-actions">
      <div className="cvb__ats-actions-label">
        <i className="fas fa-bolt"></i>
        <span>ATS Tools</span>
        {!entitlement?.premium && (
          <span className="cvb__premium-tag"><i className="fas fa-crown"></i> Premium</span>
        )}
      </div>
      <div className="cvb__ats-actions-buttons">
        <button
          className="cvb__ats-btn"
          onClick={() => setShowAts(true)}
        >
          <i className="fas fa-search"></i>
          <span>Check ATS Score</span>
        </button>
        <button
          className="cvb__ats-btn cvb__ats-btn--secondary"
          onClick={() => setShowAts(true)}
        >
          <i className="fas fa-magic"></i>
          <span>Optimize with AI</span>
        </button>
      </div>
      {user && entitlement && !adminMode && (
        <button
          className={`cvb__plan-chip ${entitlement.premium ? "cvb__plan-chip--pro" : ""}`}
          onClick={() => (entitlement.premium ? navigate("/dashboard/payments", { state: { from: window.location.pathname } }) : openPaywall("upgrade"))}
          title={describeEntitlement(entitlement).sub}
        >
          <i className={`fas fa-${describeEntitlement(entitlement).icon}`}></i>
          {entitlement.premium
            ? <span>{describeEntitlement(entitlement).label}</span>
            : <span>Free · {entitlement.free.used} of {entitlement.free.limit} downloads used today</span>}
        </button>
      )}
      {!adminMode && (
        <button className="cvb__help-link" onClick={() => openSupport({ app: "cv-builder" })}>
          <i className="fas fa-headset"></i> Contact support
        </button>
      )}
    </div>
    )}
    </div>
    )}

    {/* PREMIUM TEMPLATE NOTICE (free users) */}
    {isPremiumTemplate(template) && !entitlement?.premium && !adminMode && (
      <div className="cvb-notice cvb-notice--premium">
        <i className="fas fa-crown"></i>
        <div className="cvb-notice__text">
          <strong>{TEMPLATE_INFO[template]?.name} is a Premium template</strong>
          <span>Edit and preview it for free. Downloading it needs a Premium plan.</span>
        </div>
        <button className="cvb-notice__btn cvb-notice__btn--primary" onClick={() => openPaywall("premium_template")}>
          See plans
        </button>
        <button
          className="cvb-notice__btn"
          onClick={() => setTemplate(TEMPLATE_INFO.findIndex((_, i) => !PREMIUM_TEMPLATES.includes(i)))}
        >
          Use a free template
        </button>
      </div>
    )}

      <div className="cvb__body" data-active-tab={tab}>

        {isMobile && tab === "design" && (
          <MobileDesignPanel
            cv={cv}
            template={template} setTemplate={setTemplate}
            accent={accent} setAccent={setAccent}
            theme={theme} setTheme={setTheme}
            format={format} setFormat={setFormat}
            sectionOrder={sectionOrder} setSectionOrder={setSectionOrder}
            entitlement={entitlement}
          />
        )}

        {isMobile && tab === "preview" && (
          <MobilePreviewBar
            templateName={TEMPLATE_INFO[template]?.name || "Template"}
            locked={isPremiumTemplate(template) && !entitlement?.premium}
            onChange={() => setTab("design")}
          />
        )}

        <CVForm
          cv={cv} setCV={setCV}
          template={template}
          step={step} setStep={setStep}
          tab={tab}
          entitlement={entitlement}
          onAts={() => setShowAts(true)}
          isMobile={isMobile}
          onFinish={() => {
            if (isMobile) { setTab("preview"); window.scrollTo({ top: 0 }); }
            else showToast("Your CV is ready. Download it or print it from the top bar.", "success");
          }}
        />

        {/* Always mounted: Print and Download copy this preview, whatever tab is showing. */}
        <CVPreview
          cv={cv} accent={accent}
          template={template}
          previewRef={previewRef}
          tab={tab}
          format={format}
          setFormat={setFormat}
          sectionOrder={sectionOrder}
          setSectionOrder={setSectionOrder}
          theme={theme}
          showFormat={showFormat}
          setShowFormat={setShowFormat}
          showOrder={showOrder}
          setShowOrder={setShowOrder}
        />

      </div>

      {/* ── FOOTER (desktop) ── */}
      {!isMobile && (
        <footer className="cvnav__footer">
          <div className="cvnav__footer-left">
            <img src={cvLogo} alt="Memora" className="cvnav__footer-logo" />
            <span className="cvnav__footer-brand">Memora Smart CV</span>
            <span className="cvnav__footer-dot">·</span>
            <span className="cvnav__footer-copy">© {new Date().getFullYear()} Memora Smart Technologies</span>
          </div>
          <div className="cvnav__footer-right">
            {saveStatus === "saved" && (
              <span className="cvnav__footer-saved">
                <i className="fas fa-check-circle"></i> All changes saved
              </span>
            )}
            {saveStatus === "saving" && (
              <span className="cvnav__footer-saving">
                <i className="fas fa-circle-notch fa-spin"></i> Saving...
              </span>
            )}
            <span className="cvnav__footer-hint">
              <i className="fas fa-lock"></i> Your CV is private and secure
            </span>
          </div>
        </footer>
      )}

      {/* ── CLEAR MODAL ── */}
      {showClearModal && (
        <div className="cvb-modal" onClick={() => setShowClearModal(false)}>
          <div className="cvb-modal__box" onClick={(e) => e.stopPropagation()}>
            <div className="cvb-modal__icon cvb-modal__icon--lock">
              <i className="fas fa-eraser"></i>
            </div>
            <h3>Clear CV?</h3>
            <p>This will erase all content including your local draft. This cannot be undone.</p>
            <div className="cvb-modal__actions">
              <button className="myworks__delete-confirm" onClick={handleClear}>
                <i className="fas fa-eraser"></i> Yes, Clear Everything
              </button>
              <button className="cvb-modal__close" onClick={() => setShowClearModal(false)}>
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── SHARE SHEET (the PDF itself, after the download check) ── */}
      {shareReady && (
        <CVShareSheet ready={shareReady} personName={cv.name?.trim()} onClose={closeShareReady} />
      )}

      {/* ── LOGIN GATE (unauthenticated download, print or share) ── */}
      {showDownloadGate && (
        <div className="cvb-modal" onClick={() => setShowDownloadGate(false)}>
          <div className="cvb-modal__box" onClick={(e) => e.stopPropagation()}>
            <div className="cvb-modal__icon cvb-modal__icon--lock">
              <i className="fas fa-lock"></i>
            </div>
            <h3>Sign in to download or share</h3>
            <p>You need a free Memora account to download, print or send your CV. Your progress will be saved automatically.</p>
            <div className="cvb-modal__actions">
              <button
                className="cvb-modal__primary"
                onClick={() => navigate("/auth", { state: { from: window.location.pathname } })}
              >
                <i className="fas fa-user-plus"></i> Create Free Account
              </button>
              <button className="cvb-modal__close" onClick={() => setShowDownloadGate(false)}>
                Maybe Later
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── PAYWALL MODAL (daily limit, Premium template or Premium feature) ── */}
      {showPaywall && (
        <PaywallModal
          reason={paywallReason}
          entitlement={paywallEntitlement || entitlement}
          onClose={(action) => {
            setShowPaywall(false);
            if (action === "requery") setShowRequery(true);
            else setPendingAction(null);
          }}
          onPaymentSuccess={handlePaymentSuccess}
        />
      )}

      {showRequery && (
        <PaymentRequery
          onClose={() => { setShowRequery(false); setPendingAction(null); }}
          onSuccess={() => {
            setShowRequery(false);
            // Re-attempt their pending action
            const action = pendingAction;
            setPendingAction(null);
            if (action === "ats") setShowAts(true);
            else if (action) runDownload(action, { afterPayment: true });
          }}
        />
      )}

      {/* ── IN-BUILDER ATS CHECK & AI OPTIMIZE ── */}
      <CVAtsPanel
        open={showAts}
        onClose={() => setShowAts(false)}
        cv={cv}
        user={user}
        entitlement={entitlement}
        onRequireAuth={() => { setShowAts(false); setShowDownloadGate(true); }}
        onUpgrade={(reason) => { setShowAts(false); openPaywall(reason, entitlement, "ats"); }}
        onApplyOptimized={applyOptimized}
      />

      {/* ── DOWNLOAD TOAST ("1 of 5 used") ── */}
      <div
        className={`cvb-dl-toast ${downloadToast ? "cvb-dl-toast--show" : ""} ${downloadToast?.tone === "error" ? "cvb-dl-toast--error" : ""}`}
        role="status"
        aria-live="polite"
      >
        {downloadToast && (
          <>
            <i className={`fas fa-${downloadToast.tone === "error" ? "exclamation-circle" : "check-circle"}`}></i>
            <span>{downloadToast.text}</span>
            {downloadToast.tone !== "error" && entitlement && !entitlement.premium && (
              <button onClick={() => { setDownloadToast(null); openPaywall("upgrade"); }}>Go unlimited</button>
            )}
          </>
        )}
      </div>

      {/* ── PRINT-READY SHEET (Safari / phones print the PDF) ── */}
      {printReady && (
        <div className="cvb-print-ready__backdrop" onClick={closePrintReady}>
          <div className="cvb-print-ready" role="dialog" aria-label="Print your CV" onClick={(e) => e.stopPropagation()}>
            <div className="cvb-print-ready__icon"><i className="fas fa-print"></i></div>
            <h3>Your CV is ready to print</h3>
            <p>
              It opens as a PDF, laid out exactly like your download.{" "}
              {isAppleMobile()
                ? <>Tap <b>Share</b>, then <b>Print</b>.</>
                : <>Print it from there.</>}
            </p>
            <button className="cvb-print-ready__open" onClick={openPrintPdf}>
              <i className="fas fa-file-pdf"></i> Open PDF
            </button>
            <button className="cvb-print-ready__cancel" onClick={closePrintReady}>Not now</button>
          </div>
        </div>
      )}

      {/* ── SAVE TOAST ── */}
      <div className={`cvb-toast ${
        saveStatus === "saving" ? "cvb-toast--show" :
        saveStatus === "saved" ? "cvb-toast--show cvb-toast--success" :
        saveStatus === "error" ? "cvb-toast--show cvb-toast--error" : ""
      }`}>
        {saveStatus === "saving" && (
          <><i className="fas fa-spinner fa-spin"></i><span>Saving your CV...</span></>
        )}
        {saveStatus === "saved" && (
          <><i className="fas fa-check-circle"></i><span>CV saved successfully!</span></>
        )}
        {saveStatus === "error" && (
          <><i className="fas fa-exclamation-circle"></i><span>Save failed. Try again.</span></>
        )}
      </div>

      {/* ── MOBILE TAB BAR + MORE SHEET ── */}
      {isMobile && (
        <>
          <MobileTabBar
            tab={tab}
            setTab={(t) => { setTab(t); window.scrollTo({ top: 0 }); }}
            onDownload={handleDownloadPDF}
            pdfLoading={pdfLoading}
            onMore={() => setShowMoreMenu(v => !v)}
            moreOpen={showMoreMenu}
          />
          <MobileMoreSheet
            open={showMoreMenu}
            onClose={() => setShowMoreMenu(false)}
            user={user}
            entitlement={entitlement}
            isOwner={isOwner}
            adminMode={adminMode}
            actions={{
              ats: () => setShowAts(true),
              print: handlePrint,
              share: handleShare,
              save: handleSave,
              design: () => { setTab("design"); window.scrollTo({ top: 0 }); },
              works: () => navigate("/dashboard/my-works"),
              payments: () => navigate("/dashboard/payments", { state: { from: window.location.pathname } }),
              dashboard: () => navigate("/dashboard"),
              admin: () => navigate("/admin", { state: { tab: "cvs" } }),
              upgrade: () => openPaywall("upgrade"),
              signIn: () => navigate("/auth", { state: { from: window.location.pathname } }),
              clear: () => setShowClearModal(true),
            }}
          />
        </>
      )}

{/* Mobile Format Sheet */}
{showFormat && isMobile && (
  <>
    <div
      style={{
        position: "fixed",
        inset: 0,
        background: "rgba(0,0,0,0.4)",
        zIndex: 490,
        backdropFilter: "blur(2px)",
      }}
      onClick={() => setShowFormat(false)}
    />
    <div className="cvb__mobile-panel-sheet">
      <div className="cvb__mobile-panel-header">
        <span><i className="fas fa-sliders-h"></i> Format</span>
        <button onClick={() => setShowFormat(false)}>
          <i className="fas fa-times"></i>
        </button>
      </div>
      <div className="cvb__mobile-panel-body">
        <FormatPanel format={format} setFormat={setFormat} />
      </div>
    </div>
  </>
)}

{/* Mobile Reorder Sheet */}
{showOrder && isMobile && (
  <>
    <div
      style={{
        position: "fixed",
        inset: 0,
        background: "rgba(0,0,0,0.4)",
        zIndex: 490,
        backdropFilter: "blur(2px)",
      }}
      onClick={() => setShowOrder(false)}
    />
    <div className="cvb__mobile-panel-sheet">
      <div className="cvb__mobile-panel-header">
        <span><i className="fas fa-arrows-alt-v"></i> Reorder Sections</span>
        <button onClick={() => setShowOrder(false)}>
          <i className="fas fa-times"></i>
        </button>
      </div>
      <div className="cvb__mobile-panel-body">
        <SectionOrderPanel
          sectionOrder={sectionOrder}
          setSectionOrder={setSectionOrder}
          template={template}
          cv={cv}
        />
      </div>
    </div>
  </>
)}
    </div>
  );
}