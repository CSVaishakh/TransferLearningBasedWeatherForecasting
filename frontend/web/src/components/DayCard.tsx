import { Check, CloudRain, CloudSun, Sun, X } from 'lucide-react'
import { fmtDate, type ForecastDay } from '../api'
import { cx } from './classes'

/** FR-F2: rain icon when rain_prob >= 0.6 and rain >= 2.5 mm. */
export function WeatherIcon({ day, size = 72 }: { day: ForecastDay; size?: number }) {
  if (day.rain_prob >= 0.6 && day.rain_mm >= 2.5)
    return <CloudRain size={size} color="var(--color-rain)" strokeWidth={1.5} aria-label="Rain likely" />
  if (day.rain_prob >= 0.3)
    return <CloudSun size={size} color="var(--color-yellow)" strokeWidth={1.5} aria-label="Partly cloudy, some chance of rain" />
  return <Sun size={size} color="var(--color-yellow)" strokeWidth={1.5} aria-label="Mostly dry" />
}

const signed = (v: number, unit: string) => `${v > 0 ? '+' : v < 0 ? '−' : '±'}${Math.abs(v).toFixed(1)}${unit}`

const err = 'inline-flex items-center gap-1 whitespace-nowrap rounded-[3px_6px_4px_6px] border-[1.5px] border-current px-2 py-[3px] text-sm font-bold'

function TempError({ fc, obs, label }: { fc: number; obs: number | null | undefined; label: string }) {
  if (obs === null || obs === undefined)
    return <span className={cx(err, 'border-dashed text-chalk-3')} title={`${label} not recorded in the register`}>{label} –</span>
  const e = fc - obs
  const good = Math.abs(e) <= 1.5
  return (
    <span className={cx(err, good ? 'text-ok' : 'text-bad')} title={`${label}: forecast − observed (${good ? 'within' : 'more than'} 1.5 °C)`}>
      {good ? <Check size={14} strokeWidth={2.6} aria-label="within 1.5 °C" /> : <X size={14} strokeWidth={2.6} aria-label="off by more than 1.5 °C" />}
      {label} {signed(e, '°C')}
    </span>
  )
}

/** One forecast day, written as a column of the board. */
export default function DayCard({ day, n, issued, badge, past = false }: { day: ForecastDay; n: number; issued: string; badge?: string; past?: boolean }) {
  const lead = day.lead_days ?? n
  const o = day.observed
  const v = (x: number | null | undefined, unit: string) =>
    x === null || x === undefined ? <span title="not recorded in the register">–</span> : `${x.toFixed(1)}${unit}`
  const p = Math.round(day.rain_prob * 100)
  return (
    <article className="chalk-rule min-w-0 pt-[22px]" aria-label={`Forecast for ${day.date}`}>
      <div className="flex items-baseline justify-between gap-3">
        <div>
          <div className="font-hand text-[23px] font-bold leading-tight">{fmtDate(day.date, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })}</div>
          <div className="text-sm text-chalk-3">issued {fmtDate(issued, { day: 'numeric', month: 'short' })}, {lead} day{lead > 1 ? 's' : ''} ahead</div>
        </div>
        {past ? (
          <span className="whitespace-nowrap px-1 font-hand text-[19px] font-bold text-chalk-3 line-through decoration-salmon decoration-2" title="This day is already past: refresh the forecast">
            {badge ?? `Day ${n}`} · past
          </span>
        ) : (
          <span className="chalk-base whitespace-nowrap px-1 font-hand text-[19px] font-bold text-yellow [--chalk-c:var(--color-yellow)]">{badge ?? `Day ${n}`}</span>
        )}
      </div>
      <div className="my-5 flex items-center gap-5 [&>svg]:flex-none">
        <WeatherIcon day={day} />
        <dl className="grid grid-cols-[auto_auto] items-baseline gap-x-3 gap-y-1 tabular-nums">
          <dt className="text-sm text-chalk-3">max</dt>
          <dd className="text-[34px] font-bold leading-none text-tmax">{day.tmax_c.toFixed(0)}°C</dd>
          <dt className="text-sm text-chalk-3">min</dt>
          <dd className="text-[34px] font-bold leading-none text-tmin">{day.tmin_c.toFixed(0)}°C</dd>
        </dl>
      </div>
      <div className="grid grid-cols-[auto_1fr] gap-x-8 gap-y-0.5 border-t border-dashed border-rule-faint pt-3.5 pb-4 tabular-nums">
        <span className="text-sm text-chalk-3">Rainfall</span>
        <span className="text-sm text-chalk-3">Rain probability</span>
        <span className="text-[21px] font-bold">{day.rain_mm.toFixed(1)} mm</span>
        <span className="flex items-center gap-3">
          <span className="text-[21px] font-bold">{p}%</span>
          <span className="h-2 flex-1 overflow-hidden rounded-[1px] border border-rule-faint" role="img" aria-label={`${p}% chance of 2.5 mm or more`}>
            <span className="block h-full bg-[repeating-linear-gradient(-55deg,var(--color-rain)_0_2px,transparent_2px_5px)]" style={{ width: `${day.rain_prob * 100}%` }} />
          </span>
        </span>
      </div>
      {o && (
        <div className="flex items-end justify-between gap-2.5 border-t border-dashed border-rule-faint pt-3.5">
          <div>
            <strong className="mb-0.5 block whitespace-nowrap font-hand text-lg">Observed (register)</strong>
            <div className="whitespace-nowrap text-[15px] text-chalk-2 tabular-nums">
              {v(o.tmax_c, '°C')} / {v(o.tmin_c, '°C')}
              <br />
              {v(o.rain_mm, ' mm')}
            </div>
          </div>
          <div className="flex flex-wrap justify-end gap-2 tabular-nums">
            <TempError fc={day.tmax_c} obs={o.tmax_c} label="max" />
            <TempError fc={day.tmin_c} obs={o.tmin_c} label="min" />
            {o.rain_mm === null ? (
              <span className={cx(err, 'border-dashed text-chalk-3')} title="rain not recorded (weekend/holiday readings are multi-day totals)">rain –</span>
            ) : (
              <span className={cx(err, 'text-rain')} title="rain: forecast − observed">{signed(day.rain_mm - o.rain_mm, ' mm')}</span>
            )}
          </div>
        </div>
      )}
    </article>
  )
}
