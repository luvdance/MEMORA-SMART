import { useId } from "react";

/**
 * Illustrated stand-ins for video frames. They draw in a few hundred bytes,
 * so the dashboard looks finished on a slow phone connection before a single
 * real thumbnail has loaded. Real renders replace them by passing `src`.
 */
export default function Scene({ kind = "mountains", src, alt = "", className = "" }) {
  const raw = useId().replace(/:/g, "");
  const id = (s) => `${raw}-${s}`;
  const url = (s) => `url(#${id(s)})`;

  if (src) return <img className={`px-scene ${className}`} src={src} alt={alt} loading="lazy" />;

  return (
    <svg className={`px-scene ${className}`} viewBox="0 0 320 180" preserveAspectRatio="xMidYMid slice" role="img" aria-label={alt || kind}>
      {SCENES[kind]?.(id, url) || SCENES.mountains(id, url)}
    </svg>
  );
}

const SCENES = {
  city: (id, url) => (
    <>
      <defs>
        <linearGradient id={id("sky")} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#5b3fa8" />
          <stop offset=".45" stopColor="#e9779a" />
          <stop offset=".75" stopColor="#ffb36b" />
        </linearGradient>
        <linearGradient id={id("water")} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#c56a8e" />
          <stop offset="1" stopColor="#2a2350" />
        </linearGradient>
      </defs>
      <rect width="320" height="180" fill={url("sky")} />
      <circle cx="210" cy="112" r="26" fill="#ffd28a" opacity=".9" />
      <g fill="#2b2452">
        <rect x="18" y="80" width="22" height="70" /><rect x="44" y="60" width="18" height="90" />
        <rect x="66" y="92" width="26" height="58" /><rect x="96" y="40" width="20" height="110" />
        <polygon points="96,40 106,22 116,40" /><rect x="120" y="70" width="24" height="80" />
        <rect x="150" y="54" width="16" height="96" /><rect x="170" y="86" width="28" height="64" />
        <rect x="236" y="48" width="22" height="102" /><rect x="262" y="76" width="20" height="74" />
        <rect x="286" y="62" width="30" height="88" />
      </g>
      <g fill="#ffd28a" opacity=".85">
        {[[22, 90], [28, 104], [48, 70], [54, 88], [100, 56], [106, 74], [100, 92], [126, 82], [154, 66], [158, 90], [240, 60], [248, 84], [266, 88], [292, 74], [302, 96]].map(([x, y]) => (
          <rect key={`${x}-${y}`} x={x} y={y} width="3" height="4" />
        ))}
      </g>
      <rect y="148" width="320" height="32" fill={url("water")} />
      <rect x="196" y="152" width="28" height="2" fill="#ffd28a" opacity=".6" />
      <rect x="202" y="158" width="16" height="2" fill="#ffd28a" opacity=".4" />
    </>
  ),

  beach: (id, url) => (
    <>
      <defs>
        <linearGradient id={id("sky")} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#3b8fe0" />
          <stop offset="1" stopColor="#bfe3ff" />
        </linearGradient>
        <linearGradient id={id("sea")} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#17a3b8" />
          <stop offset="1" stopColor="#4fd1d9" />
        </linearGradient>
      </defs>
      <rect width="320" height="180" fill={url("sky")} />
      <g fill="#fff" opacity=".9">
        <ellipse cx="190" cy="40" rx="34" ry="10" /><ellipse cx="214" cy="34" rx="22" ry="10" />
        <ellipse cx="270" cy="62" rx="26" ry="7" />
      </g>
      <rect y="96" width="320" height="40" fill={url("sea")} />
      <path d="M0 132 Q120 116 320 138 V180 H0Z" fill="#f4dcae" />
      <path d="M0 132 Q120 116 320 138" stroke="#fff" strokeWidth="3" fill="none" opacity=".8" />
      <path d="M0 96 Q40 70 90 92 L90 120 L0 124Z" fill="#2f8f4e" />
      <g stroke="#6b4a2b" strokeWidth="5" fill="none" strokeLinecap="round">
        <path d="M58 150 Q52 100 70 52" />
      </g>
      <g fill="#2e9b52">
        <path d="M70 52 Q40 40 18 58 Q44 50 70 56Z" /><path d="M70 52 Q96 34 122 48 Q94 46 70 56Z" />
        <path d="M70 52 Q58 22 34 20 Q56 34 68 56Z" /><path d="M70 52 Q92 70 100 94 Q84 72 68 56Z" />
        <path d="M70 52 Q46 70 40 92 Q56 70 70 56Z" />
      </g>
    </>
  ),

  desk: (id, url) => (
    <>
      <defs>
        <linearGradient id={id("wall")} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#fbe6cf" />
          <stop offset="1" stopColor="#e9c49f" />
        </linearGradient>
        <linearGradient id={id("screen")} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#7cc0f0" />
          <stop offset="1" stopColor="#d7ecfb" />
        </linearGradient>
      </defs>
      <rect width="320" height="180" fill={url("wall")} />
      <rect x="18" y="16" width="70" height="90" rx="3" fill="#fff6ea" stroke="#d9b48e" strokeWidth="3" />
      <rect x="230" y="20" width="76" height="110" fill="#d8b089" opacity=".5" />
      {[34, 58, 82, 106].map((y) => <rect key={y} x="234" y={y} width="68" height="3" fill="#b88c62" />)}
      <rect y="132" width="320" height="48" fill="#c98f5c" />
      <rect y="132" width="320" height="5" fill="#b07745" />
      <rect x="112" y="66" width="104" height="64" rx="5" fill="#2b2b3a" />
      <rect x="117" y="71" width="94" height="54" rx="2" fill={url("screen")} />
      <path d="M117 125 L140 98 L156 112 L176 90 L211 125Z" fill="#4c7f9e" />
      <path d="M100 132 H228 L222 138 H106Z" fill="#9aa0ae" />
      <rect x="40" y="110" width="22" height="22" rx="3" fill="#f2f2f2" />
      <g fill="#4f9d5a">
        <path d="M51 110 Q36 92 42 78 Q50 94 51 110Z" /><path d="M51 110 Q62 88 74 84 Q64 98 51 110Z" />
        <path d="M51 110 Q50 86 56 72 Q58 92 51 110Z" />
      </g>
    </>
  ),

  mountains: (id, url) => (
    <>
      <defs>
        <linearGradient id={id("sky")} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#8a7fd8" />
          <stop offset=".55" stopColor="#f2a8b8" />
          <stop offset="1" stopColor="#ffd3a1" />
        </linearGradient>
        <linearGradient id={id("lake")} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#9db9e6" />
          <stop offset="1" stopColor="#3f5f8c" />
        </linearGradient>
      </defs>
      <rect width="320" height="180" fill={url("sky")} />
      <circle cx="232" cy="74" r="18" fill="#fff1d6" opacity=".9" />
      <path d="M0 118 L60 58 L96 92 L150 34 L210 100 L250 70 L320 120 V130 H0Z" fill="#6c6aa8" />
      <path d="M150 34 L136 50 L146 48 L152 56 L160 46Z M60 58 L50 70 L62 66 L70 72Z" fill="#f4f0ff" />
      <path d="M0 126 L70 92 L130 118 L200 84 L320 128 V134 H0Z" fill="#4a4b84" />
      <rect y="130" width="320" height="50" fill={url("lake")} />
      <g fill="#2c4a3a">
        {[12, 30, 280, 298, 312].map((x, i) => (
          <polygon key={x} points={`${x},${134 - (i % 2) * 8} ${x - 9},${134 + 22} ${x + 9},${134 + 22}`} transform="translate(0 -24)" />
        ))}
      </g>
      <rect x="200" y="142" width="60" height="2" fill="#fff1d6" opacity=".5" />
    </>
  ),

  studio: (id, url) => (
    <>
      <defs>
        <radialGradient id={id("spot")} cx=".55" cy=".35" r=".7">
          <stop offset="0" stopColor="#5a4e7a" />
          <stop offset="1" stopColor="#15121f" />
        </radialGradient>
      </defs>
      <rect width="320" height="180" fill={url("spot")} />
      <ellipse cx="190" cy="150" rx="80" ry="10" fill="#000" opacity=".35" />
      <path d="M160 74 Q190 40 222 74" stroke="#0e0d14" strokeWidth="12" fill="none" strokeLinecap="round" />
      <rect x="148" y="80" width="24" height="44" rx="12" fill="#0e0d14" />
      <rect x="210" y="80" width="24" height="44" rx="12" fill="#0e0d14" />
      <rect x="154" y="88" width="6" height="28" rx="3" fill="#3a3550" />
      <rect x="40" y="110" width="70" height="44" rx="4" fill="#2a2638" />
      <rect x="44" y="114" width="62" height="36" rx="2" fill="#3b3550" />
    </>
  ),

  night: (id, url) => (
    <>
      <defs>
        <linearGradient id={id("sky")} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#14163a" />
          <stop offset="1" stopColor="#4a3a8a" />
        </linearGradient>
      </defs>
      <rect width="320" height="180" fill={url("sky")} />
      {[[30, 20], [80, 34], [140, 14], [200, 30], [260, 18], [300, 40], [110, 50]].map(([x, y]) => (
        <circle key={x} cx={x} cy={y} r="1.4" fill="#fff" opacity=".8" />
      ))}
      <rect y="120" width="320" height="60" fill="#1b1d44" />
      <path d="M0 116 H320" stroke="#c7b8ff" strokeWidth="3" />
      {[60, 160, 260].map((x) => (
        <g key={x}>
          <rect x={x - 3} y="62" width="6" height="58" fill="#e8e0ff" />
          <path d={`M${x} 64 L${x - 50} 116 M${x} 64 L${x + 50} 116 M${x} 64 L${x - 28} 116 M${x} 64 L${x + 28} 116`} stroke="#c7b8ff" strokeWidth="1" opacity=".8" />
        </g>
      ))}
      {[20, 70, 120, 170, 220, 270].map((x) => <rect key={x} x={x} y="132" width="22" height="2" fill="#ffcf6b" opacity=".7" />)}
    </>
  ),

  people: (id, url) => (
    <>
      <defs>
        <linearGradient id={id("bg")} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#ffd9a8" />
          <stop offset="1" stopColor="#f39c6b" />
        </linearGradient>
      </defs>
      <rect width="320" height="180" fill={url("bg")} />
      <circle cx="250" cy="40" r="40" fill="#fff3dc" opacity=".55" />
      <g fill="#6a3b2a">
        <circle cx="130" cy="70" r="20" /><path d="M96 180 Q100 104 130 100 Q160 104 164 180Z" fill="#7a3fd1" />
        <circle cx="196" cy="80" r="17" /><path d="M168 180 Q170 116 196 112 Q222 116 226 180Z" fill="#e0457b" />
      </g>
      <path d="M110 60 Q130 36 152 62 Q148 46 130 44 Q112 46 110 60Z" fill="#2a1a14" />
      <path d="M180 74 Q196 52 214 76 Q212 58 196 58 Q182 60 180 74Z" fill="#2a1a14" />
    </>
  ),
};
