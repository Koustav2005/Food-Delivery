// Original artwork: a city skyline and road behind the header.
export default function HeroScene() {
  return (
    <svg className="dp-hero-scene" viewBox="0 0 400 90" preserveAspectRatio="xMaxYMax slice" aria-hidden="true">
      <circle cx="300" cy="40" r="14" fill="#ffb400" opacity="0.9" />
      <path
        d="M150 90 V58 h22 V42 h18 v30 h14 V30 h26 v40 h12 V52 h24 v20 h10 V36 h8 v-9 h6 v9 h8 v38 h14 V48 h28 v24 h12 V60 h22 v30 Z"
        fill="#ffffff"
        opacity="0.13"
      />
      <path d="M180 52 h5 M180 62 h5 M212 40 h9 M212 50 h9 M212 60 h9 M246 62 h12 M312 58 h14" stroke="#ffb400" strokeWidth="3" opacity="0.55" />
      <path d="M0 87 H400" stroke="#ffffff" strokeWidth="2" strokeDasharray="14 12" opacity="0.35" />
    </svg>
  )
}
