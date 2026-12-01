// ── BULLET STYLES ──
// The person picks a bullet in the Format panel (format.bulletStyle). Each is
// a small inline SVG, not a text symbol: the PDF is printed by a server whose
// fonts may lack ✓ or ★, and a missing glyph prints as an empty box. SVG looks
// the same on screen, in print and in the PDF.
//
// "auto" keeps each template's own bullet. The choice reaches the templates'
// bullet helpers through context (BulletProvider in CVPreview), so no template
// needed new props.
import { BULLET_STYLES, BulletCtx } from "./bulletStyles.js";

export function BulletProvider({ style, accent, children }) {
  const value = { style: BULLET_STYLES.some((b) => b.id === style) ? style : "auto", accent: accent || null };
  return <BulletCtx.Provider value={value}>{children}</BulletCtx.Provider>;
}


const SIMPLE_SHAPES = new Set(["disc", "ring", "square", "dash"]);

const SHAPES = {
  disc: (c) => <circle cx="5" cy="5" r="2.6" fill={c} />,
  ring: (c) => <circle cx="5" cy="5" r="2.5" fill="none" stroke={c} strokeWidth="1.4" />,
  square: (c) => <rect x="2.6" y="2.6" width="4.8" height="4.8" fill={c} />,
  diamond: (c) => <polygon points="5,1.6 8.4,5 5,8.4 1.6,5" fill={c} />,
  dash: (c) => <rect x="1.6" y="4.25" width="6.8" height="1.5" rx="0.4" fill={c} />,
  triangle: (c) => <polygon points="2.8,1.8 8.4,5 2.8,8.2" fill={c} />,
  chevron: (c) => <polyline points="3.4,1.8 6.8,5 3.4,8.2" fill="none" stroke={c} strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />,
  arrow: (c) => (
    <g fill="none" stroke={c} strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round">
      <line x1="1.4" y1="5" x2="8.2" y2="5" />
      <polyline points="5.4,2.3 8.2,5 5.4,7.7" />
    </g>
  ),
  check: (c) => <polyline points="1.8,5.3 4.1,7.6 8.3,2.6" fill="none" stroke={c} strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />,
  star: (c) => <polygon points="5,1 6.18,3.6 9,3.9 6.9,5.8 7.5,8.6 5,7.2 2.5,8.6 3.1,5.8 1,3.9 3.82,3.6" fill={c} />,
};

/**
 * One bullet, sized to the text beside it. `boxHeight` is that text's line
 * height in px, so the mark sits on the first line however tall it is.
 */
export function BulletMark({ style, color, fontSize, boxHeight }) {
  const shape = SHAPES[style] || SHAPES.disc;
  // Detailed shapes (tick, star, arrow…) need more room than a dot, or at
  // body-text size they all read as the same small blob.
  const scale = SIMPLE_SHAPES.has(style) ? 0.62 : 0.9;
  const size = Math.max(7, Math.round(fontSize * scale));
  return (
    <span
      aria-hidden="true"
      style={{
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        flexShrink: 0,
        width: size + 2,
        height: boxHeight || fontSize * 1.4,
      }}
    >
      <svg width={size} height={size} viewBox="0 0 10 10" style={{ display: "block" }}>
        {shape(color)}
      </svg>
    </span>
  );
}
