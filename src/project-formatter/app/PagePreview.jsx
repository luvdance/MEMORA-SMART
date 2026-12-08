// Page view of the formatted document, drawn from the layout engine's
// estimate: the same lines and page breaks the engine computed. Only the
// pages near the viewport are rendered, so a 300-page project scrolls
// smoothly.

import { forwardRef, memo, useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState } from "react";
import { Minus, Plus } from "@phosphor-icons/react";

const GAP = 30; // px between pages, at every zoom: room for the page label
const ZOOMS = [0.5, 0.65, 0.8, 1, 1.2, 1.4];

function Segment({ s }) {
  if (s.img) {
    return s.img.src ? (
      <img className="pf-pg__img" src={s.img.src} width={s.img.w} height={s.img.h} alt="" draggable={false} />
    ) : (
      <span className="pf-pg__imgph" style={{ width: s.img.w, height: s.img.h }}>
        Picture
      </span>
    );
  }
  if (s.tab != null) return <span className="pf-pg__tab" style={{ width: s.tab || 0 }} />;
  const style = { fontSize: s.z };
  if (s.b) style.fontWeight = 700;
  if (s.i) style.fontStyle = "italic";
  if (s.u) style.textDecoration = "underline";
  if (s.sup || s.sub) {
    style.fontSize = s.z * 0.65;
    style.verticalAlign = s.sup ? "super" : "sub";
  }
  return <span style={style}>{s.t}</span>;
}

function Lines({ lines, align, li, ri, fi, leader }) {
  return lines.map((l, n) => {
    const justify = align === "justify" && !l.last;
    const style = {
      height: l.h,
      paddingLeft: li + (n === 0 ? fi : 0),
      paddingRight: ri,
      justifyContent: align === "center" ? "center" : align === "right" ? "flex-end" : "flex-start",
    };
    return (
      <div key={n} className={`pf-pg__line ${justify ? "is-justify" : ""} ${leader ? "has-leader" : ""}`} style={style}>
        <span className="pf-pg__ink">
          {l.s.map((s, k) => (
            <Segment key={k} s={s} />
          ))}
        </span>
      </div>
    );
  });
}

const Page = memo(function Page({ page, index, font, numberPosition, selected, onSelect }) {
  const { m } = page;
  return (
    <div className="pf-pg" style={{ width: page.w, height: page.h, fontFamily: `"${font}", "Times New Roman", serif` }}>
      {page.items.map((it, n) => {
        if (it.k === "t") {
          const left = it.jc === "center" ? (page.w - m.l - m.r - it.w) / 2 : 0;
          return (
            <div
              key={n}
              className={`pf-pg__table ${selected === it.id ? "is-selected" : ""}`}
              style={{ top: m.t + it.y, left: m.l + left, width: it.w }}
              onClick={() => onSelect?.(it.id)}
            >
              {it.rows.map((r, ri) => (
                <div key={ri} className="pf-pg__tr" style={{ height: r.h }}>
                  {r.c.map((c, ci) => (
                    <div key={ci} className={`pf-pg__td ${c.sh ? "is-shaded" : ""}`} style={{ width: c.w }}>
                      {c.p.map((p, pi) => (
                        <div key={pi} style={{ paddingTop: p.b }}>
                          <Lines lines={p.l} align={p.a} li={2} ri={2} fi={0} />
                        </div>
                      ))}
                    </div>
                  ))}
                </div>
              ))}
            </div>
          );
        }
        const height = it.l.reduce((a, l) => a + l.h, 0);
        return (
          <div
            key={n}
            data-block={it.id ?? undefined}
            className={`pf-pg__p ${it.low ? "is-low" : ""} ${selected != null && selected === it.id ? "is-selected" : ""} ${it.id != null ? "is-clickable" : ""}`}
            style={{ top: m.t + it.y, left: m.l, width: page.w - m.l - m.r, height }}
            onClick={it.id != null ? () => onSelect?.(it.id) : undefined}
          >
            <Lines lines={it.l} align={it.a} li={it.li} ri={it.ri} fi={it.fi} leader={it.r === "toc_line"} />
          </div>
        );
      })}
      {page.label && numberPosition && (
        <div
          className={`pf-pg__num pf-pg__num--${numberPosition}`}
          style={numberPosition.startsWith("top") ? { top: m.t / 2, left: m.l, right: m.r } : { bottom: m.b / 2, left: m.l, right: m.r }}
        >
          {page.label}
        </div>
      )}
      <span className="pf-sr">Page {index + 1}</span>
    </div>
  );
});

const PagePreview = forwardRef(function PagePreview({ preview, busy, selected, onSelect }, ref) {
  const scroller = useRef(null);
  const [zoom, setZoom] = useState(null); // null = fit width
  const [width, setWidth] = useState(800);
  const [scrollTop, setScrollTop] = useState(0);
  const [viewH, setViewH] = useState(800);
  const pages = useMemo(() => preview?.pages || [], [preview]);

  useEffect(() => {
    const el = scroller.current;
    if (!el) return undefined;
    const ro = new ResizeObserver(() => {
      setWidth(el.clientWidth);
      setViewH(el.clientHeight);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const maxW = pages.reduce((a, p) => Math.max(a, p.w), 595);
  const fit = Math.min(1.4, Math.max(0.35, (width - 48) / maxW));
  const scale = zoom ?? fit;

  const offsets = useMemo(() => {
    const out = [];
    let y = 24;
    for (const p of pages) {
      out.push(y);
      y += p.h * scale + GAP;
    }
    out.push(y);
    return out;
  }, [pages, scale]);

  const first = Math.max(0, upperBound(offsets, scrollTop) - 2);
  const last = Math.min(pages.length, upperBound(offsets, scrollTop + viewH) + 2);
  const current = Math.min(pages.length, Math.max(1, upperBound(offsets, scrollTop + viewH / 3)));

  const scrollToBlock = useCallback(
    (id) => {
      for (let i = 0; i < pages.length; i++) {
        const hit = pages[i].items.find((it) => it.id === id);
        if (hit) {
          const y = offsets[i] + (pages[i].m.t + hit.y) * scale - 80;
          scroller.current?.scrollTo({ top: Math.max(0, y), behavior: "smooth" });
          return true;
        }
      }
      return false;
    },
    [pages, offsets, scale],
  );
  const scrollToPage = useCallback((i) => scroller.current?.scrollTo({ top: offsets[i] - 16, behavior: "smooth" }), [offsets]);
  useImperativeHandle(ref, () => ({ scrollToBlock, scrollToPage }), [scrollToBlock, scrollToPage]);

  const stepZoom = (dir) => {
    const cur = scale;
    const list = dir > 0 ? ZOOMS.filter((z) => z > cur + 0.01) : ZOOMS.filter((z) => z < cur - 0.01).reverse();
    if (list.length) setZoom(list[0]);
  };

  return (
    <div className="pf-preview">
      <div className="pf-preview__bar">
        <span className="pf-preview__count">
          {pages.length ? (
            <>
              Page {current} of {pages.length}
              <span className="pf-muted"> · estimated layout</span>
            </>
          ) : (
            "Preparing pages"
          )}
        </span>
        <span className={`pf-preview__busy ${busy ? "is-on" : ""}`} aria-live="polite">
          {busy ? "Applying changes" : ""}
        </span>
        <div className="pf-zoom">
          <button type="button" onClick={() => stepZoom(-1)} aria-label="Zoom out">
            <Minus size={14} weight="bold" />
          </button>
          <button type="button" className="pf-zoom__val" onClick={() => setZoom(null)} title="Fit to width">
            {zoom == null ? "Fit" : `${Math.round(scale * 100)}%`}
          </button>
          <button type="button" onClick={() => stepZoom(1)} aria-label="Zoom in">
            <Plus size={14} weight="bold" />
          </button>
        </div>
      </div>
      <div className="pf-preview__scroll" ref={scroller} onScroll={(e) => setScrollTop(e.currentTarget.scrollTop)}>
        <div className={`pf-preview__canvas ${busy ? "is-stale" : ""}`} style={{ height: offsets[offsets.length - 1] }}>
          {pages.slice(first, last).map((p, k) => {
            const i = first + k;
            return (
              <div key={i} className="pf-preview__slot" style={{ top: offsets[i], width: p.w * scale, height: p.h * scale, left: `calc(50% - ${(p.w * scale) / 2}px)` }}>
                <div style={{ transform: `scale(${scale})`, transformOrigin: "0 0" }}>
                  <Page page={p} index={i} font={preview.font} numberPosition={preview.numberPosition} selected={selected} onSelect={onSelect} />
                </div>
                <div className="pf-preview__label" style={{ top: p.h * scale + 6 }}>
                  {i + 1}
                  {p.label && p.label !== String(i + 1) ? ` · numbered ${p.label}` : ""}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
});

function upperBound(arr, v) {
  let lo = 0;
  let hi = arr.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (arr[mid] <= v) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

export default PagePreview;
