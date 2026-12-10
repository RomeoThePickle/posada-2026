import type { CSSProperties } from 'react'

// Banderitas de papel picado en SVG (recortes con <mask>), con los colores del hero.
const COLORS = ['#ffd23f', '#16a99a', '#ff8a1f', '#7cc142', '#ffffff', '#9b5de5', '#ff9ecf']

const TEETH = 8
const FLAG_PATH = (() => {
  let d = 'M0 4 H100 V108'
  for (let i = 1; i <= TEETH * 2; i++) {
    const x = 100 - (100 / (TEETH * 2)) * i
    d += ` L${x.toFixed(2)} ${i % 2 ? 117 : 108}`
  }
  return `${d} Z`
})()

const border = (
  <>
    {Array.from({ length: 7 }, (_, i) => (
      <circle key={`t${i}`} cx={14 + i * 12} cy={16} r={2.6} />
    ))}
    {Array.from({ length: 6 }, (_, i) => (
      <path key={`b${i}`} d={`M${20 + i * 12} 92 l4 4 l-4 4 l-4 -4 Z`} />
    ))}
  </>
)

const PATTERNS = [
  // Flor
  <g key="flor">
    {Array.from({ length: 8 }, (_, i) => (
      <ellipse key={i} cx={50} cy={42} rx={5.5} ry={12} transform={`rotate(${i * 45} 50 57)`} />
    ))}
    {border}
  </g>,
  // Estrella ✦
  <g key="estrella">
    <path d="M50 28 C53 48 56 52 74 56 C56 60 53 64 50 84 C47 64 44 60 26 56 C44 52 47 48 50 28 Z" />
    <circle cx={26} cy={34} r={4} />
    <circle cx={74} cy={34} r={4} />
    <circle cx={26} cy={78} r={4} />
    <circle cx={74} cy={78} r={4} />
    {border}
  </g>,
  // Corazón
  <g key="corazon">
    <path d="M50 80 C30 66 22 56 22 46 C22 37 29 31 37 31 C43 31 47 35 50 40 C53 35 57 31 63 31 C71 31 78 37 78 46 C78 56 70 66 50 80 Z" />
    {border}
  </g>,
]

export function PapelPicado({ count = 12 }: { count?: number }) {
  return (
    <div className="papel-picado" aria-hidden="true" style={{ '--count': count } as CSSProperties}>
      <svg width="0" height="0" className="absolute">
        <defs>
          {PATTERNS.map((pattern, i) => (
            <mask key={i} id={`papel-cut-${i}`} maskUnits="userSpaceOnUse" x="0" y="0" width="100" height="120">
              <rect width="100" height="120" fill="#fff" />
              <g fill="#000">{pattern}</g>
            </mask>
          ))}
        </defs>
      </svg>
      {Array.from({ length: count }, (_, i) => (
        <svg key={i} className="papel-flag" viewBox="0 0 100 120" style={{ '--i': i } as CSSProperties}>
          <path d={FLAG_PATH} fill={COLORS[i % COLORS.length]} mask={`url(#papel-cut-${i % PATTERNS.length})`} />
        </svg>
      ))}
    </div>
  )
}
