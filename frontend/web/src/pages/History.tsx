import { useMemo, useState } from 'react'
import { Download } from 'lucide-react'
import { Bar, BarChart, Brush, CartesianGrid, ComposedChart, ErrorBar, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { api, fmtDate, useApi, type HistoryRow } from '../api'
import { axis, gridLines, hatchDefs, legend, legendText, tooltip } from '../components/chart'
import { btn, chip, cx, grid, selectLine } from '../components/classes'
import { Load } from '../components/States'
import { PageHead, Region, RegionHead, Takeaway } from '../components/ui'
import { C, ROLE } from '../theme'

type Var = 'tmax_c' | 'tmin_c' | 'dry_bulb_c' | 'wet_bulb_c' | 'rh_pct' | 'rain_mm'
const VARS: { key: Var; label: string; unit: string; color: string }[] = [
  { key: 'tmax_c', label: 'Max temp', unit: '°C', color: ROLE.tmax },
  { key: 'tmin_c', label: 'Min temp', unit: '°C', color: ROLE.tmin },
  { key: 'dry_bulb_c', label: 'Dry bulb', unit: '°C', color: C.yellow },
  { key: 'wet_bulb_c', label: 'Wet bulb', unit: '°C', color: C.green },
  { key: 'rh_pct', label: 'Rel. humidity', unit: '%', color: C.violet },
  { key: 'rain_mm', label: 'Rainfall', unit: 'mm', color: ROLE.rain },
]
const FIELDS = ['tmax_c', 'tmin_c', 'rain_mm', 'dry_bulb_c', 'wet_bulb_c'] as const
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

const year = (d: string) => Number(d.slice(0, 4))
const doy = (d: string) => Math.round((Date.UTC(year(d), Number(d.slice(5, 7)) - 1, Number(d.slice(8, 10))) - Date.UTC(year(d), 0, 1)) / 864e5)
const mean = (a: number[]) => a.reduce((s, x) => s + x, 0) / a.length
function trend(xs: number[], ys: number[]) {
  const mx = mean(xs), my = mean(ys)
  const b = xs.reduce((s, x, i) => s + (x - mx) * (ys[i] - my), 0) / xs.reduce((s, x) => s + (x - mx) ** 2, 0)
  return { slope: b, at: (x: number) => my + b * (x - mx) }
}

/** Fill and opacity for a day: how many of the 5 fields were recorded; suspect days in orange; none = no mark. */
function cellColour(r: HistoryRow) {
  const n = FIELDS.filter((f) => r[f] !== null).length
  if (n === 0) return null
  if (r.qc_flag === 'suspect') return { fill: ROLE.suspect, op: 1 }
  return { fill: ROLE.ok, op: n >= 4 ? 0.95 : n >= 2 ? 0.55 : 0.25 }
}

/** Years × day of year. Consecutive days with the same colour are one rectangle (keeps the SVG small). */
function CoverageHeatmap({ rows }: { rows: HistoryRow[] }) {
  const years = useMemo(() => [...new Set(rows.map((r) => year(r.date)))].sort(), [rows])
  const runs = useMemo(() => {
    type Run = { from: string; to: string; start: number; days: number; qc: string; fill: string; op: number }
    const out = new Map<number, Run[]>(years.map((y) => [y, []]))
    for (const r of rows) {
      const c = cellColour(r)
      if (!c) continue
      const list = out.get(year(r.date))!, d = doy(r.date), last = list[list.length - 1]
      if (last && last.start + last.days === d && last.fill === c.fill && last.op === c.op) {
        last.days += 1
        last.to = r.date
      } else list.push({ from: r.date, to: r.date, start: d, days: 1, qc: r.qc_flag ?? 'ok', ...c })
    }
    return out
  }, [rows, years])
  const cw = 3, ch = 18, lw = 40
  const swatch = 'mr-1.5 inline-block size-3 rounded-[2px] align-[-1px]'
  return (
    <>
      <div className="overflow-x-auto pb-1">
        <svg className="block h-auto w-full min-w-[760px]" viewBox={`0 0 ${lw + 366 * cw} ${years.length * (ch + 4) + 18}`} role="img"
          aria-label="Register coverage: one row per year, one column per day; gaps are days with no reading">
          {MONTHS.map((m, i) => (
            <text key={m} x={lw + doy(`2001-${String(i + 1).padStart(2, '0')}-01`) * cw} y={11} fill={C.chalk2} fontSize={10}>{m}</text>
          ))}
          {years.map((y, yi) => (
            <g key={y} transform={`translate(0 ${18 + yi * (ch + 4)})`}>
              <text x={0} y={ch - 5} fill={C.chalk2} fontSize={11}>{y}</text>
              <rect x={lw} y={0} width={366 * cw} height={ch} fill={C.board2} rx={2} />
              {runs.get(y)!.map((r) => (
                <rect key={r.from} x={lw + r.start * cw} y={0} width={r.days * cw} height={ch} fill={r.fill} fillOpacity={r.op}>
                  <title>{r.days > 1 ? `${r.from} to ${r.to}: ${r.qc}` : `${r.from}: ${r.qc}`}</title>
                </rect>
              ))}
            </g>
          ))}
        </svg>
      </div>
      <div className="mt-2.5 flex flex-wrap items-center gap-4 text-sm text-chalk-2">
        <span><i className={cx(swatch, 'bg-green/95')} />4–5 fields</span>
        <span><i className={cx(swatch, 'bg-green/55')} />2–3 fields</span>
        <span><i className={cx(swatch, 'bg-green/25')} />1 field</span>
        <span><i className={cx(swatch, 'bg-orange')} />suspect (QC flag)</span>
        <span><i className={cx(swatch, 'border border-chalk/15 bg-board-2')} />no reading (weekends, holidays, missing months)</span>
      </div>
    </>
  )
}

/** Hollow orange point on suspect readings only; other points get no marker at all. */
function SuspectDot({ cx: x, cy: y, payload, value, size = 3.5 }: { cx?: number; cy?: number; payload?: HistoryRow; value?: number | null; size?: number }) {
  if (x === undefined || y === undefined || value === null || payload?.qc_flag !== 'suspect') return null
  return <circle cx={x} cy={y} r={size} fill={C.board} stroke={ROLE.suspect} strokeWidth={size < 3 ? 1 : 1.5} />
}

function downloadCsv(rows: HistoryRow[], name: string) {
  const cols = Object.keys(rows[0]) as (keyof HistoryRow)[]
  const esc = (v: unknown) => (v === null || v === undefined ? '' : /[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v))
  const csv = [cols.join(','), ...rows.map((r) => cols.map((c) => esc(r[c])).join(','))].join('\n')
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }))
  a.download = name
  a.click()
  URL.revokeObjectURL(a.href)
}

function HistoryView({ rows }: { rows: HistoryRow[] }) {
  const years = useMemo(() => [...new Set(rows.map((r) => year(r.date)))].sort(), [rows])
  const [from, setFrom] = useState(years[0])
  const [to, setTo] = useState(years[years.length - 1])
  const [vars, setVars] = useState<Var[]>(['tmax_c', 'tmin_c'])
  const sel = useMemo(() => rows.filter((r) => year(r.date) >= from && year(r.date) <= to), [rows, from, to])
  // brush window, reset whenever the year range changes; the x axis gets about a dozen explicit ticks
  // from it, because letting Recharts format and measure every one of ~4,000 dates freezes the page
  const [win, setWin] = useState<{ sel: HistoryRow[]; a: number; b: number } | null>(null)
  const [a, b] = win && win.sel === sel ? [win.a, win.b] : [0, sel.length - 1]
  const ticks = useMemo(() => {
    const step = Math.max(1, Math.ceil((b - a + 1) / 12))
    const out: string[] = []
    for (let i = a; i <= b; i += step) out.push(sel[i].date)
    return out
  }, [sel, a, b])

  // monthly totals: the gauge accumulates between readings, so the sum of readings is the month's total;
  // months with no reading at all are left out rather than counted as 0
  const monthly = useMemo(() => {
    const tot = new Map<string, number>()
    for (const r of rows) if (r.rain_mm !== null) tot.set(r.date.slice(0, 7), (tot.get(r.date.slice(0, 7)) ?? 0) + r.rain_mm)
    return MONTHS.map((m, i) => {
      const v = [...tot].filter(([k]) => Number(k.slice(5)) === i + 1).map(([, x]) => x)
      const mu = v.length ? mean(v) : 0
      return { month: m, mean: Math.round(mu), range: v.length ? [mu - Math.min(...v), Math.max(...v) - mu] : [0, 0], n: v.length }
    })
  }, [rows])

  const annual = useMemo(() => {
    // complete years only: the register must reach both January and December (2010 starts in July, 2022 ends in June)
    const full = years.filter((y) => rows.some((r) => r.date.startsWith(`${y}-01`)) && rows.some((r) => r.date.startsWith(`${y}-12`)))
    const out = full.map((y) => {
      const yr = rows.filter((r) => year(r.date) === y)
      const pick = (k: 'tmax_c' | 'tmin_c') => yr.map((r) => r[k]).filter((x): x is number => x !== null)
      return { year: y, rain: Math.round(yr.reduce((s, r) => s + (r.rain_mm ?? 0), 0)), tmax: +mean(pick('tmax_c')).toFixed(2), tmin: +mean(pick('tmin_c')).toFixed(2) }
    })
    const xs = out.map((o) => o.year)
    const t = { rain: trend(xs, out.map((o) => o.rain)), tmax: trend(xs, out.map((o) => o.tmax)), tmin: trend(xs, out.map((o) => o.tmin)) }
    return {
      data: out.map((o) => ({ ...o, rainTrend: +t.rain.at(o.year).toFixed(0), tmaxTrend: +t.tmax.at(o.year).toFixed(2), tminTrend: +t.tmin.at(o.year).toFixed(2) })),
      slope: { tmax: t.tmax.slope * 10, tmin: t.tmin.slope * 10 },
    }
  }, [rows, years])

  const observed = rows.filter((r) => FIELDS.some((f) => r[f] !== null))
  const suspect = observed.filter((r) => r.qc_flag === 'suspect').length
  const tempVars = vars.filter((v) => v !== 'rain_mm')
  const dotSize = sel.length > 1200 ? 1.6 : 3.5 // over several years full-size markers bury the lines
  const unitOf = (name: unknown) => VARS.find((x) => x.label === name)?.unit
  const sign = (x: number) => (x >= 0 ? '+' : '')

  return (
    <>
      <Region>
        <RegionHead title="Register coverage" note={<span className="whitespace-nowrap">{rows[0].date} to {rows[rows.length - 1].date}</span>}>
          <span className="text-sm text-chalk-2 tabular-nums">{observed.length} days with readings · {suspect} flagged suspect</span>
        </RegionHead>
        <Takeaway>Readings were taken on working days only. November and December 2012 have blank register pages.</Takeaway>
        <CoverageHeatmap rows={rows} />
      </Region>

      <Region className="mt-12">
        <RegionHead title="Daily readings">
          <div className="flex flex-wrap items-center gap-3.5">
            <label className="text-sm text-chalk-2">From <select className={selectLine} value={from} onChange={(e) => setFrom(+e.target.value)}>{years.map((y) => <option key={y}>{y}</option>)}</select></label>
            <label className="text-sm text-chalk-2">to <select className={selectLine} value={to} onChange={(e) => setTo(+e.target.value)}>{years.filter((y) => y >= from).map((y) => <option key={y}>{y}</option>)}</select></label>
            <button className={btn} onClick={() => downloadCsv(sel, `sjcet_${from}-${to}.csv`)}><Download size={15} aria-hidden /> CSV</button>
          </div>
        </RegionHead>
        <div className="mb-3 flex flex-wrap gap-x-2.5 gap-y-1.5" role="group" aria-label="Variables to plot">
          {VARS.map((v) => (
            <button key={v.key} className={chip} aria-pressed={vars.includes(v.key)}
              onClick={() => setVars((s) => (s.includes(v.key) ? s.filter((x) => x !== v.key) : [...s, v.key]))}>
              <i className="mr-1.5 inline-block size-2.5 rounded-full align-[1px]" style={{ background: v.color }} aria-hidden />
              {v.label} ({v.unit})
            </button>
          ))}
        </div>
        <Takeaway>Hollow orange points are values flagged suspect during QC. Gaps are days with no reading. Values are shown against the date written in the register (08:30 reading).</Takeaway>
        <div className="h-[340px]">
          <ResponsiveContainer>
            <ComposedChart data={sel} margin={{ top: 6, right: 4, left: -8, bottom: 0 }}>
              <CartesianGrid {...gridLines} vertical={false} />
              <XAxis dataKey="date" ticks={ticks} interval={0} tickFormatter={(d) => fmtDate(d, b - a > 400 ? { month: 'short', year: '2-digit' } : { day: 'numeric', month: 'short', year: '2-digit' })} {...axis} />
              {tempVars.length > 0 && <YAxis yAxisId="t" domain={['auto', 'auto']} width={44} {...axis} />}
              {vars.includes('rain_mm') && <YAxis yAxisId="r" orientation="right" domain={[0, 'auto']} unit=" mm" width={60} {...axis} />}
              <Tooltip
                {...tooltip}
                labelFormatter={(d) => fmtDate(String(d), { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })}
                formatter={(v, n, p) => [v === null ? 'not recorded' : `${v}${unitOf(n) === 'mm' ? ' mm' : unitOf(n) === '%' ? ' %' : ' °C'}${(p.payload as HistoryRow).qc_flag === 'suspect' ? ' (suspect)' : ''}`, n]}
              />
              <Legend {...legend} formatter={legendText} />
              {vars.includes('rain_mm') && <Bar yAxisId="r" dataKey="rain_mm" name="Rainfall" fill={ROLE.rain} isAnimationActive={false} />}
              {tempVars.map((k) => {
                const v = VARS.find((x) => x.key === k)!
                return <Line key={k} yAxisId="t" dataKey={k} name={v.label} stroke={v.color} dot={<SuspectDot size={dotSize} />} activeDot={{ r: 4 }} strokeWidth={1.5} connectNulls={false} isAnimationActive={false} />
              })}
              <Brush dataKey="date" height={24} stroke={C.yellow} fill={C.board2} travellerWidth={8} startIndex={a} endIndex={b}
                onChange={(r) => r.startIndex !== undefined && r.endIndex !== undefined && setWin({ sel, a: r.startIndex, b: r.endIndex })}
                tickFormatter={(d) => fmtDate(d, { month: 'short', year: '2-digit' })} />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </Region>

      <section className={cx(grid.two, 'mt-12')}>
        <Region>
          <RegionHead title="Monthly rainfall" />
          <Takeaway>Mean recorded total per month (bars) with the driest and wettest year (whiskers). The SW monsoon (Jun–Sep) and NE monsoon (Oct–Nov) peaks stand out.</Takeaway>
          <div className="h-[280px]">
            <ResponsiveContainer>
              <BarChart data={monthly} margin={{ top: 6, right: 4, left: -4, bottom: 0 }}>
                {hatchDefs({ rain: ROLE.rain })}
                <CartesianGrid {...gridLines} vertical={false} />
                <XAxis dataKey="month" {...axis} />
                <YAxis unit=" mm" width={72} domain={[0, 'auto']} allowDataOverflow {...axis} />
                <Tooltip {...tooltip} formatter={(v, _n, p) => [`${v} mm (mean of ${(p.payload as { n: number }).n} years)`, 'Monthly total']} />
                <Bar dataKey="mean" name="Mean monthly total" fill="url(#hatch-rain)" stroke={ROLE.rain} strokeWidth={1.4} radius={[4, 4, 0, 0]} isAnimationActive={false}>
                  <ErrorBar dataKey="range" width={6} stroke={C.chalk2} strokeWidth={1.5} />
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Region>
        <Region>
          <RegionHead title="Annual means" />
          <Takeaway className="tabular-nums">
            Trend: max {sign(annual.slope.tmax)}{annual.slope.tmax.toFixed(1)} °C/decade, min {sign(annual.slope.tmin)}{annual.slope.tmin.toFixed(1)} °C/decade.
            Only {annual.data.length} complete years, so treat trends as indicative.
          </Takeaway>
          <div className="h-[280px]">
            <ResponsiveContainer>
              <LineChart data={annual.data} margin={{ top: 6, right: 4, left: -8, bottom: 0 }}>
                <CartesianGrid {...gridLines} vertical={false} />
                <XAxis dataKey="year" {...axis} />
                <YAxis domain={['auto', 'auto']} unit="°" width={44} {...axis} />
                <Tooltip {...tooltip} formatter={(v, n) => [`${v} °C`, n]} />
                <Legend {...legend} formatter={legendText} />
                <Line dataKey="tmax" name="Mean max" stroke={ROLE.tmax} strokeWidth={2.5} dot={{ r: 3, fill: ROLE.tmax }} isAnimationActive={false} />
                <Line dataKey="tmin" name="Mean min" stroke={ROLE.tmin} strokeWidth={2.5} dot={{ r: 3, fill: ROLE.tmin }} isAnimationActive={false} />
                <Line dataKey="tmaxTrend" name="Max trend" stroke={ROLE.tmax} strokeDasharray="5 4" dot={false} legendType="none" isAnimationActive={false} />
                <Line dataKey="tminTrend" name="Min trend" stroke={ROLE.tmin} strokeDasharray="5 4" dot={false} legendType="none" isAnimationActive={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </Region>
      </section>

      <Region className="mt-12">
        <RegionHead title="Annual rainfall" />
        <Takeaway>Recorded total per complete year, with a linear trend. 2012 is low partly because its November and December pages are blank.</Takeaway>
        <div className="h-[240px]">
          <ResponsiveContainer>
            <ComposedChart data={annual.data} margin={{ top: 6, right: 4, left: 0, bottom: 0 }}>
              {hatchDefs({ rain: ROLE.rain })}
              <CartesianGrid {...gridLines} vertical={false} />
              <XAxis dataKey="year" {...axis} />
              <YAxis unit=" mm" width={84} {...axis} />
              <Tooltip {...tooltip} formatter={(v, n) => [`${v} mm`, n]} />
              <Bar dataKey="rain" name="Annual total" fill="url(#hatch-rain)" stroke={ROLE.rain} strokeWidth={1.4} radius={[4, 4, 0, 0]} isAnimationActive={false} />
              <Line dataKey="rainTrend" name="Trend" stroke={C.chalk2} strokeDasharray="5 4" dot={false} isAnimationActive={false} />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </Region>
    </>
  )
}

export default function History() {
  const q = useApi(api.history, [])
  return (
    <>
      <PageHead title="Register History" sub="The SJCET weather register, digitized from the handwritten pages (July 2010 – June 2022)" />
      <Load q={q} height={400}>
        {(rows) => (rows.length ? <HistoryView rows={rows} /> : <Region><p className="py-8 text-center text-chalk-2">No register data yet.</p></Region>)}
      </Load>
    </>
  )
}
