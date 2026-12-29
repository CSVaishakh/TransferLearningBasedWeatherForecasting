import { Check, CloudRain, CloudSun, Sun, X } from 'lucide-react'
import { fmtDate, type ForecastDay } from '../api'
import { C } from '../theme'
import { cx } from './classes'

/** Rain cloud when rain_prob >= 0.6 and rain >= 2.5 mm; sun and cloud from 30 %; otherwise sun. */
export function WeatherIcon({ day, size = 68 }: { day: ForecastDay; size?: number }) {
  if (day.rain_prob >= 0.6 && day.rain_mm >= 2.5) return <CloudRain size={size} color={C.teal} strokeWidth={1.5} aria-label="Rain likely" />
  if (day.rain_prob >= 0.3) return <CloudSun size={size} color={C.yellow} strokeWidth={1.5} aria-label="Partly cloudy, some chance of rain" />
  return <Sun size={size} color={C.yellow} strokeWidth={1.5} aria-label="Mostly dry" />
}

const signed = (v: number, unit: string) => `${v > 0 ? '+' : v < 0 ? '−' : '±'}${Math.abs(v).toFixed(1)}${unit}`
const mark = 'inline-flex items-center gap-1 whitespace-nowrap rounded-[3px_6px_4px_6px] border-[1.5px] border-current px-2 py-[3px] text-sm font-bold'
const missing = cx(mark, 'border-dashed text-chalk-3')

function TempError({ fc, obs, label }: { fc: number; obs: number | null | undefined; label: string }) {
  if (obs === null || obs === undefined) return <span className={missing} title={`${label} not recorded in the register`}>{label} –</span>
  const e = fc - obs
  const good = Math.abs(e) <= 1.5
  return (
    <span className={cx(mark, good ? 'text-green' : 'text-salmon')} title={`${label}: forecast − observed (${good ? 'within' : 'more than'} 1.5 °C)`}>
      {good ? <Check size={14} strokeWidth={2.6} aria-label="within 1.5 °C" /> : <X size={14} strokeWidth={2.6} aria-label="off by more than 1.5 °C" />}
      {label} {signed(e, '°C')}
    </span>
  )
}

/** One forecast day, written as a ruled column of the board. */
export default function DayColumn({ day, n, issued, badge, past = false }: { day: ForecastDay; n: number; issued: string; badge?: string; past?: boolean }) {
  const lead = day.lead_days ?? n
  const o = day.observed
  const p = Math.round(day.rain_prob * 100)
  const v = (x: number | null | undefined, unit: string) =>
    x === null || x === undefined ? <span title="not recorded in the register">–</span> : `${x.toFixed(1)}${unit}`
  return (
    <article className="min-w-0 border-t-2 border-chalk/35 pt-5" aria-label={`Forecast for ${day.date}`}>
      <div className="flex items-baseline justify-between gap-3">
        <div>
          <div className="font-hand text-[23px] font-bold leading-tight">{fmtDate(day.date, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })}</div>
          <div className="text-sm text-chalk-3">issued {fmtDate(issued, { day: 'numeric', month: 'short' })}, {lead} day{lead > 1 ? 's' : ''} ahead</div>
        </div>
        {past ? (
          <span className="px-1 font-hand text-[19px] font-bold whitespace-nowrap text-chalk-3 line-through decoration-salmon decoration-2" title="This day is already past: refresh the forecast">
            {badge ?? `Day ${n}`} · past
          </span>
        ) : (
          <span className="border-b-2 border-yellow/70 px-1 font-hand text-[19px] font-bold whitespace-nowrap text-yellow">{badge ?? `Day ${n}`}</span>
        )}
      </div>

      <div className="my-5 flex items-center gap-5 [&>svg]:flex-none">
        <WeatherIcon day={day} />
        <dl className="grid grid-cols-[auto_auto] items-baseline gap-x-3 gap-y-1 tabular-nums">
          <dt className="text-sm text-chalk-3">max</dt>
          <dd className="text-[34px] leading-none font-bold text-pink">{day.tmax_c.toFixed(0)}°C</dd>
          <dt className="text-sm text-chalk-3">min</dt>
          <dd className="text-[34px] leading-none font-bold text-blue">{day.tmin_c.toFixed(0)}°C</dd>
        </dl>
      </div>

      <div className="grid grid-cols-[auto_1fr] gap-x-8 gap-y-0.5 border-t border-dashed border-chalk/20 pt-3.5 pb-4 tabular-nums">
        <span className="text-sm text-chalk-3">Rainfall</span>
        <span className="text-sm text-chalk-3">Rain probability</span>
        <span className="text-[21px] font-bold">{day.rain_mm.toFixed(1)} mm</span>
        <span className="flex items-center gap-3">
          <span className="text-[21px] font-bold">{p}%</span>
          <span className="h-2 flex-1 overflow-hidden rounded-[1px] border border-chalk/20" role="img" aria-label={`${p}% chance of 2.5 mm or more`}>
            <span className="block h-full bg-[repeating-linear-gradient(-55deg,var(--color-teal)_0_2px,transparent_2px_5px)]" style={{ width: `${p}%` }} />
          </span>
        </span>
      </div>

      {o && (
        <div className="flex items-end justify-between gap-2.5 border-t border-dashed border-chalk/20 pt-3.5">
          <div>
            <strong className="mb-0.5 block font-hand text-lg whitespace-nowrap">Observed (register)</strong>
            <div className="text-[15px] whitespace-nowrap text-chalk-2 tabular-nums">
              {v(o.tmax_c, '°C')} / {v(o.tmin_c, '°C')}
              <br />
              {v(o.rain_mm, ' mm')}
            </div>
          </div>
          <div className="flex flex-wrap justify-end gap-2 tabular-nums">
            <TempError fc={day.tmax_c} obs={o.tmax_c} label="max" />
            <TempError fc={day.tmin_c} obs={o.tmin_c} label="min" />
            {o.rain_mm === null ? (
              <span className={missing} title="rain not recorded (weekend/holiday readings are multi-day totals)">rain –</span>
            ) : (
              <span className={cx(mark, 'text-teal')} title="rain: forecast − observed">{signed(day.rain_mm - o.rain_mm, ' mm')}</span>
            )}
          </div>
        </div>
      )}
    </article>
  )
}
