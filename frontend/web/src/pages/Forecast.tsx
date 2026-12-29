import { useEffect, useMemo, useState } from 'react'
import { BrainCircuit, CalendarDays, Clock3, Info, Radio, RefreshCw } from 'lucide-react'
import { addDays, api, fmtDate, todayIST, useApi, type Forecast as Fc, type ForecastDay } from '../api'
import { btn, chip, cx, grid, handBox } from '../components/classes'
import DayColumn from '../components/DayColumn'
import ForecastChart, { type PastDay } from '../components/ForecastChart'
import NodeMap from '../components/NodeMap'
import { Empty, ErrorState, Load, Skeleton } from '../components/States'
import { PageHead, Region, RegionHead } from '../components/ui'

const DEMO_DATE = '2015-07-07' // monsoon week in the test period with readings on all days; replay default
type Mode = 'live' | 'replay'

const control = cx('flex items-center gap-3.5 border-[1.5px] border-chalk/50 px-[18px] py-2.5', handBox)
const field = 'border-0 bg-board p-0 text-lg font-bold text-chalk [color-scheme:dark]'
const noteLabel = 'pt-3.5 font-hand text-[21px] leading-snug font-bold text-yellow'

function summary(d: ForecastDay, label: string) {
  const p = Math.round(d.rain_prob * 100)
  const rain =
    d.rain_prob >= 0.6 ? `rain likely (${p}% chance of 2.5 mm or more, about ${d.rain_mm.toFixed(0)} mm).`
    : d.rain_prob >= 0.3 ? `some chance of rain (${p}%).`
    : `mostly dry (${p}% chance of rain).`
  return `${label}: ${rain} Max ${d.tmax_c.toFixed(0)} °C, min ${d.tmin_c.toFixed(0)} °C.`
}

function ModeSwitch({ mode, setMode }: { mode: Mode; setMode: (m: Mode) => void }) {
  return (
    <div className="flex flex-wrap gap-x-2.5 gap-y-1.5" role="radiogroup" aria-label="Forecast mode">
      <button className={chip} role="radio" aria-checked={mode === 'live'} aria-pressed={mode === 'live'} onClick={() => setMode('live')}>
        <Radio size={13} className="mr-1 inline align-[-2px]" aria-hidden /> Live
      </button>
      <button className={chip} role="radio" aria-checked={mode === 'replay'} aria-pressed={mode === 'replay'} onClick={() => setMode('replay')}>
        <Clock3 size={13} className="mr-1 inline align-[-2px]" aria-hidden /> Replay (2015–2016)
      </button>
    </div>
  )
}

/** Live: the forecast from the latest available data, showing today and the next two days. */
function Live() {
  const q = useApi(api.live, [])
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const [fc, setFc] = useState<Fc | null>(null)
  useEffect(() => setFc(q.data), [q.data])
  const refresh = () => {
    setBusy(true)
    setErr(null)
    api.refreshLive().then(setFc).catch((e: Error) => setErr(e.message)).finally(() => setBusy(false))
  }
  const today = todayIST()

  if (q.error && !fc)
    return q.error.startsWith('404') ? (
      <Region>
        <Empty>
          No live forecast yet.
          <div className="mt-3">
            <button className={btn} onClick={refresh} disabled={busy}>
              <RefreshCw size={14} aria-hidden /> {busy ? 'Fetching data and running the model…' : 'Make one now'}
            </button>
          </div>
          {err && <p className="mt-2 text-sm text-salmon">{err}</p>}
        </Empty>
      </Region>
    ) : (
      <Region><ErrorState error={q.error} retry={q.retry} /></Region>
    )
  if (!fc) return <section className={grid.three}>{[0, 1, 2].map((i) => <Skeleton key={i} height={300} />)}</section>

  const fromToday = fc.days.filter((d) => d.date >= today)
  const cards = (fromToday.length ? fromToday : fc.days.slice(-3)).slice(0, 3)
  const stale = !fromToday.length
  const past: PastDay[] = (fc.recent ?? []).map((r) => ({ date: r.date, tmax: r.tmax_c, tmin: r.tmin_c, rain: r.rain_mm }))
  const stations = fc.inputs?.noaa_stations ?? []
  return (
    <>
      <div className={cx('flex items-start gap-3.5 border-[1.5px] border-dashed border-chalk/45 px-5 py-[18px]', handBox)} role="note">
        <Info size={18} className="mt-[3px] flex-none text-yellow" aria-hidden />
        <div className="max-w-[110ch] text-chalk-2">
          <strong className="text-chalk">Live forecast, issued from data through {fmtDate(fc.issued, { day: 'numeric', month: 'long', year: 'numeric' })}.</strong>{' '}
          <span className="md:hidden">Made from regional reanalysis and NOAA stations.</span>
          <span className="hidden md:inline">
            NASA POWER publishes about 3 days late, so "today" is {cards[0]?.lead_days ?? '–'} days ahead of the newest data. The SJCET register has
            no readings after June 2022, so this forecast comes from regional reanalysis
            and {stations.filter((s) => s.days_with_data > 0).length} of {stations.length} nearby NOAA stations with recent data.
          </span>
          {stale && ' This forecast no longer reaches today: refresh it.'}
          <div className="mt-3 flex flex-wrap items-center gap-3.5">
            <button className={btn} onClick={refresh} disabled={busy}>
              <RefreshCw size={14} className={busy ? 'animate-spin motion-reduce:animate-none' : undefined} aria-hidden />
              {busy ? 'Fetching latest data…' : 'Refresh with latest data'}
            </button>
            {fc.generated && <span className="text-sm text-chalk-3">generated {new Date(fc.generated).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })}</span>}
          </div>
          {err && <p className="mt-1.5 text-sm text-salmon">{err}</p>}
        </div>
      </div>
      <section className={cx(grid.three, 'mt-12')} aria-label="Today and the next two days">
        {cards.map((d, i) => (
          <DayColumn key={d.date} day={d} n={i + 1} issued={fc.issued} past={d.date < today}
            badge={d.date === today ? 'Today' : d.date === addDays(today, 1) ? 'Tomorrow' : `+${d.lead_days} days`} />
        ))}
      </section>
      <Panels past={past} next={fc.days} pastLabel="reanalysis"
        summaryText={cards[0] ? summary(cards[0], cards[0].date === today ? 'Today' : fmtDate(cards[0].date, { weekday: 'long' })) : '–'}
        chartTitle="Temperature at SJCET" chartNote={`(last 14 days of reanalysis + ${fc.days.length}-day forecast)`} />
    </>
  )
}

/** Replay: pick a past issue date and compare the forecast with what the register recorded. */
function Replay({ model, setModel }: { model: string | null; setModel: (m: string) => void }) {
  const models = useApi(api.models, [])
  useEffect(() => {
    if (models.data && !model) setModel(models.data.find((m) => m.default)?.id ?? models.data[0]?.id)
  }, [models.data, model, setModel])
  const dates = useApi(() => (model ? api.forecastDates(model) : Promise.resolve([] as string[])), [model])
  const available = useMemo(() => new Set(dates.data ?? []), [dates.data])
  const [date, setDate] = useState<string | null>(null)
  useEffect(() => {
    if (dates.data?.length && !date) setDate(available.has(DEMO_DATE) ? DEMO_DATE : dates.data[dates.data.length - 1])
  }, [dates.data, date, available])
  // forecasts issued in the 14 days before give the "observed" history; the one issued on `date` gives the columns
  const range = useApi(() => (model && date ? api.forecastRange(addDays(date, -14), date, model) : Promise.resolve([] as Fc[])), [model, date])
  const current = range.data?.find((f) => f.issued === date) ?? null
  const past: PastDay[] = (range.data ?? []).filter((f) => f.issued < date!).map((f) => {
    const d = f.days[0]
    return { date: d.date, tmax: d.observed?.tmax_c, tmin: d.observed?.tmin_c, rain: d.observed?.rain_mm }
  })
  const first = dates.data?.[0]
  const lastDate = dates.data?.[dates.data.length - 1]

  return (
    <>
      <div className="mb-2 flex flex-wrap gap-3.5">
        <div className={control}>
          <CalendarDays size={26} className="text-chalk-3" aria-hidden />
          <div>
            <label htmlFor="replay-date" className="block text-sm text-chalk-3">Forecast issued on</label>
            <input id="replay-date" type="date" className={field} value={date ?? ''} min={first} max={lastDate} onChange={(e) => e.target.value && setDate(e.target.value)} />
          </div>
        </div>
        {models.data && models.data.length > 1 && (
          <div className={control}>
            <BrainCircuit size={24} className="text-chalk-3" aria-hidden />
            <div>
              <label htmlFor="model" className="block text-sm text-chalk-3">Model</label>
              <select id="model" className={field} value={model ?? ''} onChange={(e) => setModel(e.target.value)}>
                {models.data.map((m) => <option key={m.id} value={m.id} className="bg-board-2">{m.label}</option>)}
              </select>
            </div>
          </div>
        )}
        <div className={cx(control, 'border-dashed border-green/60 text-green')}>
          <Clock3 size={26} aria-hidden />
          <div>
            <strong className="block font-hand text-[19px] leading-tight">Replay mode</strong>
            <span className="text-sm text-chalk-2">Compared with what the register recorded</span>
          </div>
        </div>
      </div>

      {models.error ? <Region className="mt-10"><Load q={models}>{() => null}</Load></Region>
        : dates.error ? <Region className="mt-10"><Load q={dates}>{() => null}</Load></Region>
        : date && dates.data && !available.has(date) ? (
          <Region className="mt-10">
            <Empty>No forecast was issued on {fmtDate(date, { day: 'numeric', month: 'long', year: 'numeric' })}. Replay covers {first} to {lastDate}.</Empty>
          </Region>
        ) : (
          <section className={cx(grid.three, 'mt-10')} aria-label="First three forecast days">
            {range.loading || !current ? [0, 1, 2].map((i) => <Skeleton key={i} height={300} />)
              : current.days.slice(0, 3).map((d, i) => <DayColumn key={d.date} day={d} n={i + 1} issued={current.issued} />)}
          </section>
        )}
      <Panels past={past} next={current?.days ?? []} pastLabel="observed" loading={range.loading}
        summaryText={current ? summary(current.days[0], fmtDate(current.days[0].date, { weekday: 'long', day: 'numeric', month: 'short' })) : '–'}
        chartTitle="Forecast vs observed" chartNote={`(last 14 days + ${current?.days.length ?? 3}-day forecast)`}
        modelLabel={models.data?.find((m) => m.id === model)?.label} />
    </>
  )
}

function Panels({ past, next, pastLabel, summaryText, chartTitle, chartNote, loading, modelLabel }: {
  past: PastDay[]; next: ForecastDay[]; pastLabel: string; summaryText: string; chartTitle: string; chartNote: string; loading?: boolean; modelLabel?: string
}) {
  const graph = useApi(api.graph, [])
  const [edges, setEdges] = useState(false)
  const dot = 'inline-block size-3 rounded-full border-2 border-board ring-1 ring-chalk/50'
  return (
    <>
      <section className={cx(grid.main, 'mt-12')}>
        <Region>
          <RegionHead title={chartTitle} note={chartNote} />
          {loading ? <Skeleton height={300} /> : past.length || next.length ? <ForecastChart past={past} next={next} pastLabel={pastLabel} /> : <Empty>No data around this date.</Empty>}
        </Region>
        <Region>
          <RegionHead title="Weather network map">
            <label className="flex cursor-pointer items-center gap-2 text-[15px] whitespace-nowrap text-chalk-2">
              <input type="checkbox" className="size-4 accent-yellow" checked={edges} onChange={(e) => setEdges(e.target.checked)} /> Show edges
            </label>
          </RegionHead>
          <Load q={graph} height={380}>
            {(g) => (
              <div className="relative h-[380px] overflow-hidden rounded border-[1.5px] border-chalk/20">
                <NodeMap graph={g} showEdges={edges} />
                <div className="absolute top-2.5 right-2.5 z-[500] grid gap-1.5 rounded border-[1.5px] border-chalk/20 bg-board/90 px-3 py-2.5 text-sm text-chalk-2" aria-hidden>
                  <span className="flex items-center gap-2"><i className={cx(dot, 'bg-yellow')} /> SJCET (target)</span>
                  <span className="flex items-center gap-2"><i className={cx(dot, 'bg-blue')} /> NOAA station</span>
                  <span className="flex items-center gap-2"><i className={cx(dot, 'bg-chalk/50')} /> Reanalysis node</span>
                </div>
              </div>
            )}
          </Load>
        </Region>
      </section>
      <Region className="mt-12">
        <dl className="grid grid-cols-1 md:grid-cols-[10rem_minmax(0,1fr)] md:gap-x-12">
          <dt className={noteLabel}>Summary</dt>
          <dd className="max-w-[75ch] border-b border-dashed border-chalk/20 pb-3.5 text-chalk md:pt-3.5">{summaryText}</dd>
          <dt className={noteLabel}>Model used</dt>
          <dd className="max-w-[75ch] border-b border-dashed border-chalk/20 pb-3.5 text-chalk-2 md:pt-3.5">
            <strong className="text-chalk">{modelLabel ?? 'GNN, Region → Stations → SJCET (1→2→3)'}</strong>.{' '}
            Pretrained on NASA POWER reanalysis and NOAA stations, fine-tuned on the SJCET register (2010–2013); forecasts 6 days ahead.
          </dd>
          <dt className={noteLabel}>Location</dt>
          <dd className="max-w-[75ch] pb-3.5 text-chalk-2 md:pt-3.5">
            <strong className="text-chalk">St. Joseph's College of Engineering and Technology</strong>, Palai, Kerala (9.727° N, 76.727° E)
          </dd>
        </dl>
      </Region>
    </>
  )
}

export default function Forecast() {
  const [mode, setMode] = useState<Mode>(() => (new URLSearchParams(location.search).get('mode') === 'replay' ? 'replay' : 'live'))
  const [model, setModel] = useState<string | null>(null)
  return (
    <>
      <PageHead title="Weather Forecast for SJCET" sub="Graph neural network forecasts, pretrained on regional reanalysis and fine-tuned on the digitized SJCET register">
        <ModeSwitch mode={mode} setMode={setMode} />
      </PageHead>
      {mode === 'live' ? <Live /> : <Replay model={model} setModel={setModel} />}
    </>
  )
}
