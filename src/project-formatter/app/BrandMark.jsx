// The Project Pilot mark, drawn from the logo in src/assets/project pilot
// logo.png: three speed bars, a slanted P and a check mark. Vector, so it
// stays sharp in the nav and works on light and dark backgrounds.

import { useId } from "react";

export default function BrandMark({ size = 28, glow = false, className = "" }) {
  const id = useId().replace(/:/g, "");
  return (
    <svg
      className={`pf-brandmark ${glow ? "has-glow" : ""} ${className}`}
      width={size}
      height={size}
      viewBox="0 0 120 120"
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <linearGradient id={`p${id}`} x1="0.15" y1="0" x2="0.85" y2="1">
          <stop offset="0" stopColor="#5a2ae6" />
          <stop offset="1" stopColor="#3a0fb0" />
        </linearGradient>
        <linearGradient id={`b${id}`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#0a63ff" />
          <stop offset="1" stopColor="#2f7bff" />
        </linearGradient>
      </defs>
      {/* The P: slanted stem and bowl, the counter cut out. */}
      <path
        fill={`url(#p${id})`}
        fillRule="evenodd"
        d="M50 15H90C107.5 15 118 26.5 118 42.5S106 71 87.5 71H71L64 94.5C62.6 99.4 58.6 103 53.4 103H39.5ZM67.5 30.5 61.2 56H85.5C93.4 56 99.5 50.4 99.5 43.2S94.2 30.5 86.8 30.5Z"
      />
      {/* Speed bars. */}
      <rect x="6" y="36" width="52" height="11" rx="5.5" fill={`url(#b${id})`} />
      <rect x="1" y="52" width="47" height="11" rx="5.5" fill={`url(#b${id})`} />
      <rect x="11" y="68" width="33" height="11" rx="5.5" fill={`url(#b${id})`} />
      {/* The check mark. */}
      <path d="M64 47l10 8.5 30-28" fill="none" stroke="#c9bcff" strokeWidth="4.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
