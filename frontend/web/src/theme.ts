/** Chalk colours for charts and the map, which take colours as props (same values as @theme in index.css). */
export const C = {
  board: '#1b2420',
  board2: '#26322c',
  chalk: '#ecebe3',
  chalk2: '#c3c6ba',
  chalk3: '#979e93',
  rule: 'rgba(236, 235, 227, 0.35)',
  grid: 'rgba(236, 235, 227, 0.12)',
  yellow: '#f2d46b',
  pink: '#f59bb0',
  blue: '#8fc7f0',
  teal: '#7fd3c0',
  green: '#a8dc8e',
  orange: '#f3a65a',
  violet: '#c7b3f2',
  salmon: '#ff9a85',
} as const

/** Meaning → colour, the same on every page. */
export const ROLE = { tmax: C.pink, tmin: C.blue, rain: C.teal, suspect: C.orange, ok: C.green, bad: C.salmon } as const

/** One colour per model on every Results chart. */
export const MODEL_COLOURS: Record<string, string> = {
  'GNN, Region → Stations → SJCET (1→2→3)': C.yellow,
  'GNN, Region → SJCET (1→3)': C.green,
  'GNN, SJCET only (no pretraining)': C.blue,
  'GNN, Region → Stations → SJCET + SJCET climatology': C.orange,
  'GNN, SJCET only + SJCET climatology': C.teal,
  climatology: C.pink,
  xgboost: C.violet,
  persistence: C.chalk3,
}
