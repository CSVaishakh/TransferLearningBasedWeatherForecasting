import { Bar, CartesianGrid, ComposedChart, Legend, Line, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { fmtDate, type ForecastDay } from '../api'
import { C, ROLE } from '../theme'
import { axis, gridLines, hatchDefs, legend, legendText, tooltip } from './chart'

export interface PastDay {
  date: string
  tmax: number | null | undefined
  tmin: number | null | undefined
  rain: number | null | undefined
}

interface Point {
  date: string
  tmaxObs?: number | null
  tminObs?: number | null
  tmaxFc?: number | null
  tminFc?: number | null
  rainObs?: number | null
  rainFc?: number | null
}

/** Recent days (solid) and forecast days (dashed), joined at the last past point. Gaps stay gaps.
 *  `pastLabel` names the solid part: register observations (replay) or reanalysis (live). */
export default function ForecastChart({ past, next, pastLabel = 'observed' }: { past: PastDay[]; next: ForecastDay[]; pastLabel?: string }) {
  const pts: Point[] = past.map((p) => ({ date: p.date, tmaxObs: p.tmax, tminObs: p.tmin, rainObs: p.rain }))
  const last = pts[pts.length - 1]
  if (last) Object.assign(last, { tmaxFc: last.tmaxObs, tminFc: last.tminObs })
  for (const d of next) {
    if (last && d.date <= last.date) continue
    pts.push({ date: d.date, tmaxFc: d.tmax_c, tminFc: d.tmin_c, rainFc: d.rain_mm })
  }
  const split = last?.date
  const tick = (d: string) => fmtDate(d, { day: 'numeric', month: 'short' })
  const openDot = (c: string) => ({ r: 3, fill: C.board, stroke: c })
  return (
    <div className="h-[340px]" role="img" aria-label={`Temperature and rainfall: recent days (${pastLabel}) and forecast`}>
      <ResponsiveContainer>
        <ComposedChart data={pts} margin={{ top: 8, right: 4, left: -8, bottom: 0 }}>
          {hatchDefs({ rain: ROLE.rain })}
          <CartesianGrid {...gridLines} vertical={false} />
          <XAxis dataKey="date" tickFormatter={tick} interval="preserveStartEnd" minTickGap={18} {...axis} />
          <YAxis yAxisId="t" domain={[15, 40]} ticks={[15, 20, 25, 30, 35, 40]} unit="°" width={44} {...axis} />
          <YAxis yAxisId="r" orientation="right" domain={[0, (max: number) => Math.max(40, Math.ceil(max / 10) * 10)]} unit=" mm" width={56} {...axis} />
          <Tooltip
            {...tooltip}
            labelFormatter={(d) => fmtDate(String(d), { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })}
            formatter={(v, n) => [v === null || v === undefined ? 'not recorded' : `${Number(v).toFixed(1)}${String(n).includes('Rain') ? ' mm' : ' °C'}`, n]}
          />
          <Legend {...legend} formatter={legendText} />
          {split && <ReferenceLine yAxisId="t" x={split} stroke={C.chalk3} strokeDasharray="2 4" label={{ value: 'Forecast →', position: 'insideTopRight', fill: C.chalk2, fontSize: 12 }} />}
          <Bar yAxisId="r" dataKey="rainObs" name={`Rain ${pastLabel}`} fill="url(#hatch-rain)" stroke={ROLE.rain} strokeWidth={1.2} radius={[3, 3, 0, 0]} isAnimationActive={false} />
          <Bar yAxisId="r" dataKey="rainFc" name="Rain forecast" fill="url(#hatch-rain)" fillOpacity={0.5} stroke={ROLE.rain} strokeDasharray="3 2" radius={[3, 3, 0, 0]} isAnimationActive={false} />
          <Line yAxisId="t" dataKey="tmaxObs" name={`Max ${pastLabel}`} stroke={ROLE.tmax} strokeWidth={2.5} dot={{ r: 3, fill: ROLE.tmax, stroke: ROLE.tmax }} connectNulls={false} isAnimationActive={false} />
          <Line yAxisId="t" dataKey="tminObs" name={`Min ${pastLabel}`} stroke={ROLE.tmin} strokeWidth={2.5} dot={{ r: 3, fill: ROLE.tmin, stroke: ROLE.tmin }} connectNulls={false} isAnimationActive={false} />
          <Line yAxisId="t" dataKey="tmaxFc" name="Max forecast" stroke={ROLE.tmax} strokeWidth={2.5} strokeDasharray="6 4" dot={openDot(ROLE.tmax)} connectNulls={false} isAnimationActive={false} />
          <Line yAxisId="t" dataKey="tminFc" name="Min forecast" stroke={ROLE.tmin} strokeWidth={2.5} strokeDasharray="6 4" dot={openDot(ROLE.tmin)} connectNulls={false} isAnimationActive={false} />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  )
}
