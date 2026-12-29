// Original artwork: a delivery partner arriving at a customer's door.
const CONFETTI = [
  [34, 30, '#ffb400', 20], [70, 62, '#fff', -30], [112, 22, '#e4470c', 45], [156, 48, '#7fd1a8', 10],
  [214, 20, '#fff', 60], [252, 56, '#ffb400', -20], [300, 28, '#7fd1a8', 35], [340, 66, '#e4470c', -45],
  [372, 24, '#fff', 15], [22, 92, '#7fd1a8', -15], [380, 108, '#ffb400', 50], [186, 74, '#ffb400', -60],
]

export default function DeliveryScene() {
  return (
    <svg className="dp-scene" viewBox="0 0 400 230" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
      <circle cx="200" cy="150" r="105" fill="#ffffff" opacity="0.07" />
      <circle cx="200" cy="150" r="72" fill="#ffffff" opacity="0.07" />
      {CONFETTI.map(([x, y, fill, turn], i) => (
        <rect key={i} className="dp-confetti" style={{ animationDelay: `${(i % 4) * 0.08}s` }} x={x} y={y} width="11" height="6" rx="2" fill={fill} transform={`rotate(${turn} ${x + 5} ${y + 3})`} />
      ))}

      {/* House with an open door and a happy customer. */}
      <path d="M262 112 L320 70 L378 112 Z" fill="#e4470c" />
      <rect x="272" y="110" width="96" height="94" fill="#ffe9c7" />
      <rect x="300" y="134" width="40" height="70" rx="3" fill="#7a3b17" />
      <rect x="346" y="124" width="14" height="16" rx="2" fill="#7fd1a8" />
      <circle cx="320" cy="150" r="11" fill="#d99a6c" />
      <path d="M309 147 q2 -15 22 -5 l-2 7 q-8 -9 -20 -2 Z" fill="#2b1a12" />
      <path d="M305 204 q0 -40 15 -40 q15 0 15 40 Z" fill="#ffb400" />
      <path d="M314 153 q6 6 12 0" stroke="#7a3b17" strokeWidth="2" fill="none" strokeLinecap="round" />

      {/* Ground. */}
      <rect x="0" y="204" width="400" height="26" fill="#0a2b20" />
      <path d="M14 217 h46 M96 217 h46 M178 217 h46" stroke="#ffffff" strokeWidth="3" opacity="0.35" strokeLinecap="round" />

      {/* Scooter, rider and food bag. */}
      <path d="M8 160 h30 M2 176 h26 M16 144 h20" stroke="#ffffff" strokeWidth="4" opacity="0.4" strokeLinecap="round" />
      <rect x="50" y="112" width="52" height="50" rx="8" fill="#ffb400" />
      <path d="M62 126 v10 q0 5 4 5 v12 M70 126 v10 q0 5 -4 5 M66 126 v12 M87 126 q-8 8 -4 17 l4 1 v9" stroke="#14241d" strokeWidth="3" fill="none" strokeLinecap="round" />
      <path d="M64 176 q4 -18 30 -18 h38 q10 14 34 14 l14 -34 h14 l10 46 q-2 8 -12 8 h-124 q-8 -4 -4 -16 Z" fill="#e4470c" />
      <path d="M180 138 l-4 -16 h16" stroke="#14241d" strokeWidth="5" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M118 160 l28 -2 l16 30" stroke="#14241d" strokeWidth="13" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M118 158 q-12 -30 8 -56 q18 -8 30 4 q-2 26 -14 52 Z" fill="#7fd1a8" />
      <path d="M134 112 q14 24 46 12" stroke="#7fd1a8" strokeWidth="11" fill="none" strokeLinecap="round" />
      <circle cx="145" cy="83" r="18" fill="#d99a6c" />
      <path d="M126 84 q-2 -27 22 -27 q22 2 20 24 l-22 -4 q-8 2 -10 14 Z" fill="#ffffff" />
      <path d="M150 63 q14 4 17 16" stroke="#e4470c" strokeWidth="4" fill="none" strokeLinecap="round" />
      <path d="M149 91 q6 5 11 -1" stroke="#7a3b17" strokeWidth="2" fill="none" strokeLinecap="round" />
      {[80, 188].map((x) => (
        <g key={x}>
          <circle cx={x} cy="190" r="19" fill="#14241d" stroke="#ffffff" strokeWidth="3" />
          <circle cx={x} cy="190" r="6" fill="#ffffff" />
        </g>
      ))}
    </svg>
  )
}
