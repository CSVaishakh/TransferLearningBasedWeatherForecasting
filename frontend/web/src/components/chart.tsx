/** Recharts styling for the blackboard, passed as props (Recharts draws its own SVG; no CSS reaches it). */
import { C } from '../theme'

export const axis = {
  stroke: C.rule,
  tick: { fill: C.chalk2, fontSize: 13, fontFamily: 'Atkinson Hyperlegible Next, system-ui, sans-serif' },
  tickLine: { stroke: C.rule },
}

export const gridLines = { stroke: C.grid, strokeDasharray: '2 6' }

export const tooltip = {
  contentStyle: { background: C.board2, border: '1.5px solid rgba(236,235,227,0.25)', borderRadius: 4, color: C.chalk, boxShadow: '0 8px 24px rgba(0,0,0,0.45)' },
  labelStyle: { color: C.chalk, fontWeight: 700 },
  itemStyle: { color: C.chalk2 },
  cursor: { fill: 'rgba(236,235,227,0.05)', stroke: 'rgba(236,235,227,0.25)' },
}

export const legend = { wrapperStyle: { fontSize: 14, color: C.chalk2, left: 0, width: '100%' } }

/** Legend text in chalk (the default would take each series' colour). */
export const legendText = (label: string) => <span style={{ color: C.chalk2 }}>{label}</span>

/** Chalk hatching for bar fills: put the element inside a chart, then fill="url(#hatch-<key>)". */
export const hatchDefs = (colours: Record<string, string>) => (
  <defs>
    {Object.entries(colours).map(([key, c]) => (
      <pattern key={key} id={`hatch-${key}`} width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(-55)">
        <rect width="6" height="6" fill={c} fillOpacity="0.16" />
        <line x1="1" y1="0" x2="1" y2="6" stroke={c} strokeWidth="2.2" strokeOpacity="0.9" />
      </pattern>
    ))}
  </defs>
)
