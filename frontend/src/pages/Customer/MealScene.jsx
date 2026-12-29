// Original artwork: a delivered meal being enjoyed at the table.
const CONFETTI = [
  [30, 34, '#ffb400', 25], [72, 70, '#fff', -35], [108, 26, '#7fd1a8', 40], [160, 44, '#ffb400', -10],
  [236, 22, '#fff', 55], [290, 50, '#14241d', -25], [334, 24, '#7fd1a8', 30], [372, 72, '#ffb400', -50],
  [22, 108, '#fff', -15], [382, 128, '#fff', 45],
]

export default function MealScene() {
  return (
    <svg className="ot-scene" viewBox="0 0 400 230" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
      <circle cx="200" cy="130" r="112" fill="#ffffff" opacity="0.09" />
      <circle cx="200" cy="130" r="76" fill="#ffffff" opacity="0.09" />
      {CONFETTI.map(([x, y, fill, turn], i) => (
        <rect key={i} className="ot-confetti" style={{ animationDelay: `${(i % 4) * 0.08}s` }} x={x} y={y} width="11" height="6" rx="2" fill={fill} transform={`rotate(${turn} ${x + 5} ${y + 3})`} />
      ))}

      {/* The happy eater. */}
      <path d="M146 188 q0 -68 54 -68 q54 0 54 68 Z" fill="#0f3d2e" />
      <circle cx="200" cy="92" r="33" fill="#d99a6c" />
      <path d="M165 96 q-6 -44 36 -44 q42 0 34 46 q-4 -24 -18 -28 q-18 14 -46 10 q-5 6 -6 16 Z" fill="#2b1a12" />
      <path d="M182 90 q6 -8 12 0 M206 90 q6 -8 12 0" stroke="#2b1a12" strokeWidth="3" fill="none" strokeLinecap="round" />
      <path d="M185 103 q15 20 30 0 Z" fill="#7a2410" />
      <circle cx="178" cy="103" r="5" fill="#e4470c" opacity="0.35" />
      <circle cx="222" cy="103" r="5" fill="#e4470c" opacity="0.35" />
      {/* Raised spoon. */}
      <path d="M244 160 q30 -6 24 -44" stroke="#d99a6c" strokeWidth="12" fill="none" strokeLinecap="round" />
      <path d="M268 114 v-28" stroke="#fff" strokeWidth="5" strokeLinecap="round" />
      <ellipse cx="268" cy="78" rx="8" ry="11" fill="#fff" />

      {/* Table, bowl of curry, naan and the delivery bag. */}
      <rect x="0" y="184" width="400" height="46" fill="#7a3b17" />
      <rect x="0" y="184" width="400" height="9" fill="#96501f" />
      <ellipse cx="200" cy="178" rx="54" ry="11" fill="#c8741f" />
      <path d="M146 178 q4 38 54 38 q50 0 54 -38 q-54 16 -108 0 Z" fill="#fff" />
      <circle cx="184" cy="176" r="6" fill="#fff1d6" />
      <circle cx="214" cy="180" r="5" fill="#fff1d6" />
      <path d="M200 172 q6 -6 12 -1" stroke="#1b7a4e" strokeWidth="4" fill="none" strokeLinecap="round" />
      <ellipse cx="100" cy="198" rx="42" ry="13" fill="#fff" />
      <path d="M68 196 q28 -30 66 -2 q-30 14 -66 2 Z" fill="#f2c879" />
      <circle cx="92" cy="190" r="3" fill="#a8641f" />
      <circle cx="110" cy="193" r="2.5" fill="#a8641f" />
      <path d="M296 130 h56 l8 70 h-72 Z" fill="#ffb400" />
      <path d="M310 132 q0 -20 14 -20 q14 0 14 20" stroke="#14241d" strokeWidth="4" fill="none" />
      <path d="M316 152 v12 q0 6 5 6 v14 M326 152 v12 q0 6 -5 6 M321 152 v14 M337 152 q-9 10 -4 19 l5 1 v12" stroke="#14241d" strokeWidth="3" fill="none" strokeLinecap="round" />
      <path className="ot-steam" d="M184 156 q-8 -10 0 -18 q8 -8 0 -16 M216 158 q-8 -10 0 -18 q8 -8 0 -16" stroke="#fff" strokeWidth="3" fill="none" opacity="0.7" strokeLinecap="round" />
    </svg>
  )
}
