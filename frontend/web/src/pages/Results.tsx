import { Fragment, useMemo, useState } from 'react'
import {
  Bar, BarChart, CartesianGrid, ErrorBar, Legend, Line, LineChart, ReferenceLine, ResponsiveContainer, Scatter, ScatterChart,
  Tooltip, XAxis, YAxis, ZAxis,
} from 'recharts'
import { api, fmtDate, useApi, type Metrics, type TestRow } from '../api'
import { Load } from '../components/States'
import { chip, cx, selectInline } from '../components/classes'
import { PageHead, Region, RegionHead, Takeaway } from '../components/ui'

type Target = 'tmax' | 'tmin' | 'rain'
const chips = 'flex flex-wrap gap-x-2.5 gap-y-1.5'
const head = 'whitespace-nowrap border-b-[1.5px] border-rule px-3 py-2.5 text-sm font-medium text-chalk-3'
const cell = 'whitespace-nowrap border-b border-line px-3 py-2.5'
const TARGETS: { key: Target; label: string; unit: string; metric: string; col: string }[] = [
  { key: 'tmax', label: 'Max temp', unit: '°C', metric: 'tmax_c', col: 'tmax_c' },
  { key: 'tmin', label: 'Min temp', unit: '°C', metric: 'tmin_c', col: 'tmin_c' },
  { key: 'rain', label: 'Rainfall', unit: 'mm', metric: 'rain', col: 'rain_mm' },
]
const STRATEGY_COLOURS: Record<string, string> = {
  'GNN, SJCET only (no pretraining)': 'var(--color-m-scratch)',
  'GNN, Region → SJCET (1→3)': 'var(--color-m-13)',
  'GNN, Region → Stations → SJCET (1→2→3)': 'var(--color-m-123)',
  'GNN, Region → Stations → SJCET + SJCET climatology': 'var(--color-m-123c)',
  'GNN, SJCET only + SJCET climatology': 'var(--color-m-scratchc)',
  climatology: 'var(--color-m-clim)',
  xgboost: 'var(--color-m-xgb)',
}
const RUNS: Record<string, string> = {
  's123_f1.0_s0': 'GNN, Region → Stations → SJCET (1→2→3)',
  's13_f1.0_s0': 'GNN, Region → SJCET (1→3)',
  'scratch_f1.0_s0': 'GNN, SJCET only (no pretraining)',
  's123c_f1.0_s0': 'GNN, Region → Stations → SJCET + SJCET climatology',
  'scratchc_f1.0_s0': 'GNN, SJCET only + SJCET climatology',
}
/** Round axis ticks (0.25, 0.5, 1, 2, 5 … apart) that cover `values`, so axes read 1.0, 1.5, 2.0 rather than 1.35, 1.8. */
function niceTicks(values: number[], from0 = false): number[] | undefined {
  const v = values.filter((x) => Number.isFinite(x))
  if (!v.length) return undefined
  const lo = from0 ? 0 : Math.min(...v), hi = Math.max(...v)
  const step = [0.1, 0.2, 0.25, 0.5, 1, 2, 2.5, 5, 10, 20, 25, 50].find((st) => (Math.ceil(hi / st) - Math.floor(lo / st)) <= 6) ?? 100
  const out: number[] = []
  for (let t = Math.floor(lo / step) * step; t <= Math.ceil(hi / step) * step + 1e-9; t += step) out.push(+t.toFixed(2))
  return out
}
const axisFor = (ticks: number[] | undefined) =>
  ticks ? { ticks, domain: [ticks[0], ticks[ticks.length - 1]] as [number, number], tickFormatter: (x: number) => (ticks.some((t) => t % 1) ? x.toFixed(ticks.some((t) => (t * 10) % 1) ? 2 : 1) : String(x)) } : { domain: ['auto', 'auto'] as [string, string] }

const pretty = (n: string) => n.replace('persistence_last', 'persistence (last reading, up to 7 days old)').replace('xgboost', 'XGBoost').replace('(local only)', '(SJCET only)').replace(/^\w/, (c) => c.toUpperCase())

function TargetPicker({ value, onChange }: { value: Target; onChange: (t: Target) => void }) {
  return (
    <div className={chips} role="radiogroup" aria-label="Target variable">
      {TARGETS.map((t) => (
        <button key={t.key} className={chip} role="radio" aria-checked={value === t.key} aria-pressed={value === t.key} onClick={() => onChange(t.key)}>
          {t.label}
        </button>
      ))}
    </div>
  )
}

/** FR-M1: models x metrics, best per column in bold green; baselines grouped separately. */
const atLead = (mod: Metrics['models'][number], lead: number) => mod.by_lead?.[lead - 1] ?? mod.metrics

function MetricsTable({ m, lead }: { m: Metrics; lead: number }) {
  const cols = [
    { t: 'tmax_c', k: 'rmse', h: 'Max RMSE', u: '°C' }, { t: 'tmax_c', k: 'bias', h: 'Max bias', u: '°C' },
    { t: 'tmin_c', k: 'rmse', h: 'Min RMSE', u: '°C' }, { t: 'tmin_c', k: 'bias', h: 'Min bias', u: '°C' },
    { t: 'rain', k: 'rmse', h: 'Rain RMSE', u: 'mm' }, { t: 'rain', k: 'mae', h: 'Rain MAE', u: 'mm' },
    { t: 'rain', k: 'accuracy', h: 'Rain/no-rain', u: '' }, { t: 'tmax_c', k: 'n', h: 'Days', u: '' },
  ]
  const val = (mod: Metrics['models'][number], c: (typeof cols)[number]) => atLead(mod, lead)[c.t]?.[c.k]
  const best = cols.map((c) => {
    if (c.k === 'n') return undefined
    const vs = m.models.map((mod) => val(mod, c)).filter((v): v is number => v !== undefined)
    return c.k === 'accuracy' ? Math.max(...vs) : c.k === 'bias' ? Math.min(...vs.map(Math.abs)) : Math.min(...vs)
  })
  const groups: ['baseline' | 'gnn', string][] = [['gnn', 'Graph neural network'], ['baseline', 'Baselines']]
  return (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse text-[15px]">
        <thead>
          <tr>
            <th className={cx(head, 'text-left')}>Model</th>
            {cols.map((c) => <th key={c.h} className={cx(head, 'cursor-help text-right')} title={c.k === 'rmse' ? 'Root-mean-square error: typical size of a miss, penalising big misses' : c.k === 'bias' ? 'Average of forecast − observed (0 = no systematic error)' : c.k === 'accuracy' ? 'Share of days where "rain ≥ 2.5 mm or not" was called correctly' : undefined}>{c.h}{c.u && ` (${c.u})`}</th>)}
          </tr>
        </thead>
        <tbody>
          {groups.map(([g, label]) => (
            <Fragment key={g}>
              <tr><td colSpan={cols.length + 1} className="border-b border-dashed border-rule-faint pt-[18px] text-left font-hand text-[19px] font-bold text-yellow">{label}</td></tr>
              {m.models.filter((mod) => mod.group === g).map((mod) => (
                <tr key={mod.name} className="hover:bg-chalk/3">
                  <td className={cx(cell, 'text-left')}>{pretty(mod.name)}</td>
                  {cols.map((c, i) => {
                    const v = val(mod, c)
                    const isBest = v !== undefined && best[i] !== undefined && (c.k === 'bias' ? Math.abs(v) === best[i] : v === best[i])
                    return <td key={c.h} className={cx(cell, 'text-right', isBest && 'chalk-circle font-bold text-ok')}>{v === undefined ? '–' : c.k === 'n' ? v : c.k === 'accuracy' ? `${Math.round(v * 100)}%` : v.toFixed(2)}</td>
                  })}
                </tr>
              ))}
            </Fragment>
          ))}
        </tbody>
      </table>
    </div>
  )
}

/** FR-M2: RMSE vs fraction of SJCET training months, mean ± std over seeds. */
function Ablation({ m, target, lead }: { m: Metrics; target: Target; lead: number }) {
  const key = `${target}_rmse`
  const rows = m.ablation.filter((a) => (a.lead ?? 1) === lead)
  const models = [...new Set(rows.map((a) => a.model))]
  const fractions = [...new Set(rows.map((a) => a.local_fraction))].sort((a, b) => a - b)
  const data = fractions.map((f) => {
    const row: Record<string, number | string | number[]> = { fraction: `${Math.round(f * 100)}%` }
    for (const mod of models) {
      const v = rows.filter((a) => a.model === mod && a.local_fraction === f).map((a) => Number(a[key]))
      if (!v.length) continue
      const mu = v.reduce((s, x) => s + x, 0) / v.length
      const sd = Math.sqrt(v.reduce((s, x) => s + (x - mu) ** 2, 0) / v.length)
      row[mod] = +mu.toFixed(3)
      row[`${mod}_err`] = [sd, sd]
    }
    return row
  })
  const pm = m.models.find((x) => x.name === 'persistence')
  const persistence = pm ? atLead(pm, lead)[TARGETS.find((t) => t.key === target)!.metric]?.rmse : undefined
  const unit = TARGETS.find((t) => t.key === target)!.unit
  const ticks = niceTicks([
    ...data.flatMap((r) => models.flatMap((mod) => (typeof r[mod] === 'number' ? [(r[mod] as number) - (r[`${mod}_err`] as number[])[0], (r[mod] as number) + (r[`${mod}_err`] as number[])[1]] : []))),
    ...(persistence !== undefined ? [persistence] : []),
  ])
  return (
    <div style={{ height: 320 }}>
      <ResponsiveContainer>
        <LineChart data={data} margin={{ top: 8, right: 8, left: -4, bottom: 0 }}>
          <CartesianGrid stroke="var(--color-line)" vertical={false} />
          <XAxis dataKey="fraction" label={{ value: 'share of SJCET training months used', position: 'insideBottom', offset: -2, fontSize: 12 }} height={40} />
          <YAxis {...axisFor(ticks)} unit={` ${unit}`} width={60} />
          <Tooltip formatter={(v, n) => [`${Number(v).toFixed(2)} ${unit}`, pretty(String(n))]} />
          <Legend formatter={(n) => pretty(String(n))} />
          {persistence !== undefined && <ReferenceLine y={persistence} stroke="var(--color-chalk-3)" strokeDasharray="4 4" label={{ value: `persistence ${persistence.toFixed(2)}`, position: 'insideBottomLeft', fontSize: 12, fill: 'var(--color-chalk-2)' }} />}
          {models.map((mod) => (
            <Line key={mod} dataKey={mod} stroke={STRATEGY_COLOURS[mod] ?? 'var(--color-chalk-2)'} strokeWidth={mod.startsWith('GNN') ? 2.5 : 1.5}
              strokeDasharray={mod.startsWith('GNN') ? undefined : '5 4'} dot={{ r: 4 }} isAnimationActive={false}>
              <ErrorBar dataKey={`${mod}_err`} width={5} stroke={STRATEGY_COLOURS[mod]} />
            </Line>
          ))}
        </LineChart>
      </ResponsiveContainer>
    </div>
  )
}

const LEAD_MODELS: Record<string, string> = {
  'GNN, Region → Stations → SJCET (1→2→3)': 'var(--color-m-123)',
  'GNN, Region → SJCET (1→3)': 'var(--color-m-13)',
  'GNN, SJCET only (no pretraining)': 'var(--color-m-scratch)',
  'GNN, Region → Stations → SJCET + SJCET climatology': 'var(--color-m-123c)',
  'GNN, SJCET only + SJCET climatology': 'var(--color-m-scratchc)',
  persistence: 'var(--color-m-persist)',
  climatology: 'var(--color-m-clim)',
  xgboost: 'var(--color-m-xgb)',
}

/** RMSE vs lead day: how fast skill decays, and from which lead day the GNN beats persistence. */
function LeadTime({ m, target, hidden = false }: { m: Metrics; target: Target; hidden?: boolean }) {
  const t = TARGETS.find((x) => x.key === target)!
  const H = m.horizon ?? 1
  // hidden = live-like test: GNNs scored with SJCET's own inputs hidden; of the baselines only
  // climatology needs no recent SJCET reading, so it is the fair reference there
  const models = m.models.filter((x) => x.name in LEAD_MODELS && (hidden ? (x.group === 'gnn' ? x.by_lead_hidden : x.name === 'climatology') : x.by_lead))
  const series = (x: Metrics['models'][number]) => (hidden && x.group === 'gnn' ? x.by_lead_hidden : x.by_lead)
  const data = Array.from({ length: H }, (_, d) => Object.fromEntries([['lead', `Day ${d + 1}`],
    ...models.map((x) => [x.name, series(x)?.[d]?.[t.metric]?.rmse ?? null])]))
  const ticks = niceTicks(data.flatMap((r) => models.map((x) => r[x.name] as number | null).filter((v): v is number => v !== null)))
  return (
    <div style={{ height: 300 }}>
      <ResponsiveContainer>
        <LineChart data={data} margin={{ top: 8, right: 8, left: -4, bottom: 0 }}>
          <CartesianGrid stroke="var(--color-line)" vertical={false} />
          <XAxis dataKey="lead" padding={{ left: 16, right: 16 }} />
          <YAxis {...axisFor(ticks)} unit={` ${t.unit}`} width={60} />
          <Tooltip formatter={(v, n) => [`${Number(v).toFixed(2)} ${t.unit}`, pretty(String(n))]} />
          <Legend formatter={(n) => pretty(String(n))} />
          {models.map((x) => (
            <Line key={x.name} dataKey={x.name} stroke={LEAD_MODELS[x.name]} strokeWidth={x.group === 'gnn' ? 2.5 : 1.5}
              strokeDasharray={x.group === 'gnn' ? undefined : '5 4'} dot={{ r: 4 }} isAnimationActive={false} />
          ))}
        </LineChart>
      </ResponsiveContainer>
    </div>
  )
}

function LeadPicker({ value, onChange, horizon }: { value: number; onChange: (l: number) => void; horizon: number }) {
  if (horizon < 2) return null
  return (
    <div className={chips} role="radiogroup" aria-label="Lead day">
      {Array.from({ length: horizon }, (_, i) => i + 1).map((l) => (
        <button key={l} className={chip} role="radio" aria-checked={value === l} aria-pressed={value === l} onClick={() => onChange(l)}>
          Day {l}
        </button>
      ))}
    </div>
  )
}

/** 'var(--color-m-13)' → 'url(#hatch-m-13)': the chalk-hatched fill defined in App.tsx */
const hatch = (colour?: string) => (colour?.match(/--color-([\w-]+)/) ? `url(#hatch-${colour.match(/--color-([\w-]+)/)![1]})` : colour)

function Seasons({ m, target }: { m: Metrics; target: Target }) {
  const key = `${target}_rmse`
  const seasons = ['Winter (Jan–Feb)', 'Pre-monsoon (Mar–May)', 'SW monsoon (Jun–Sep)', 'NE monsoon (Oct–Dec)']
  const models = [...new Set(m.by_season.map((b) => b.model))]
  const data = seasons.map((s) => Object.fromEntries([['season', s.replace(/ \(.*/, '')], ...models.map((mod) => [mod, Number(m.by_season.find((b) => b.model === mod && b.season === s)?.[key])])]))
  const unit = TARGETS.find((t) => t.key === target)!.unit
  const ticks = niceTicks(data.flatMap((r) => models.map((mod) => r[mod] as number)), true)
  return (
    <div style={{ height: 280 }}>
      <ResponsiveContainer>
        <BarChart data={data} margin={{ top: 8, right: 4, left: -4, bottom: 0 }}>
          <CartesianGrid stroke="var(--color-line)" vertical={false} />
          <XAxis dataKey="season" />
          <YAxis {...axisFor(ticks)} unit={` ${unit}`} width={60} />
          <Tooltip formatter={(v, n) => [`${Number(v).toFixed(2)} ${unit}`, pretty(String(n))]} />
          <Legend formatter={(n) => pretty(String(n))} />
          {models.map((mod) => <Bar key={mod} dataKey={mod} fill={hatch(STRATEGY_COLOURS[mod])} stroke={STRATEGY_COLOURS[mod]} strokeWidth={1.4} radius={[3, 3, 0, 0]} isAnimationActive={false} />)}
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}

function TestPlots({ rows, target }: { rows: TestRow[]; target: Target }) {
  const t = TARGETS.find((x) => x.key === target)!
  const pts = rows.filter((r) => r[`obs_${t.col}`] !== null).map((r) => ({ obs: r[`obs_${t.col}`] as number, pred: r[`pred_${t.col}`] as number, date: r.date }))
  const lo = Math.min(...pts.flatMap((p) => [p.obs, p.pred])), hi = Math.max(...pts.flatMap((p) => [p.obs, p.pred]))
  return (
    <div className="grid grid-cols-1 gap-x-12 gap-y-8 md:grid-cols-2">
      <div style={{ height: 300 }} role="img" aria-label={`Predicted vs observed ${t.label}`}>
        <ResponsiveContainer>
          <ScatterChart margin={{ top: 8, right: 8, left: -4, bottom: 8 }}>
            <CartesianGrid stroke="var(--color-line)" />
            <XAxis type="number" dataKey="obs" name="Observed" unit={` ${t.unit}`} domain={[Math.floor(lo), Math.ceil(hi)]} />
            <YAxis type="number" dataKey="pred" name="Forecast" unit={` ${t.unit}`} domain={[Math.floor(lo), Math.ceil(hi)]} width={60} />
            <ZAxis range={[18, 18]} />
            <ReferenceLine segment={[{ x: Math.floor(lo), y: Math.floor(lo) }, { x: Math.ceil(hi), y: Math.ceil(hi) }]} stroke="var(--color-chalk-3)" strokeDasharray="4 4" />
            <Tooltip formatter={(v, n) => [`${Number(v).toFixed(1)} ${t.unit}`, n]} />
            <Scatter data={pts} fill="var(--color-yellow)" fillOpacity={0.55} isAnimationActive={false} />
          </ScatterChart>
        </ResponsiveContainer>
      </div>
      <div style={{ height: 300 }} role="img" aria-label={`${t.label} over the test period, forecast vs observed`}>
        <ResponsiveContainer>
          <LineChart data={rows} margin={{ top: 8, right: 8, left: -4, bottom: 8 }}>
            <CartesianGrid stroke="var(--color-line)" vertical={false} />
            <XAxis dataKey="date" tickFormatter={(d) => fmtDate(d, { month: 'short', year: '2-digit' })} minTickGap={40} />
            <YAxis domain={['auto', 'auto']} unit={` ${t.unit}`} width={60} />
            <Tooltip labelFormatter={(d) => fmtDate(String(d), { day: 'numeric', month: 'short', year: 'numeric' })} formatter={(v, n) => [v === null ? 'not recorded' : `${Number(v).toFixed(1)} ${t.unit}`, n]} />
            <Legend />
            <Line dataKey={`obs_${t.col}`} name="Observed" stroke="var(--color-chalk)" dot={false} strokeWidth={1.2} connectNulls={false} isAnimationActive={false} />
            <Line dataKey={`pred_${t.col}`} name="Forecast" stroke={target === 'tmin' ? 'var(--color-tmin)' : target === 'tmax' ? 'var(--color-tmax)' : 'var(--color-rain)'} strokeDasharray="4 3" dot={false} strokeWidth={1.2} isAnimationActive={false} />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </div>
  )
}

export default function Results() {
  const metrics = useApi(api.metrics, [])
  const [target, setTarget] = useState<Target>('tmax')
  const [run, setRun] = useState('s123_f1.0_s0')
  const [lead, setLead] = useState(1)
  const horizon = metrics.data?.horizon ?? 1
  const test = useApi(() => api.testPredictions(run, lead), [run, lead])
  const period = useMemo(() => metrics.data?.test_period.join(' to '), [metrics.data])
  return (
    <>
      <PageHead title="Does pretraining help?" sub={`Forecasts at SJCET up to ${horizon} day${horizon > 1 ? 's' : ''} ahead, scored on the held-out test period ${period ?? '2015–2016'}`}>
        <div className="grid gap-2.5 justify-items-start md:justify-items-end">
          <TargetPicker value={target} onChange={setTarget} />
          <LeadPicker value={lead} onChange={setLead} horizon={horizon} />
        </div>
      </PageHead>

      {horizon > 1 && (
        <Region className="mb-12">
          <RegionHead title="Error vs lead time" />
          <Takeaway>Errors grow with lead time. Persistence ("same as today") gets worse quickly, so the pretrained models draw level with it from about day 4. Every model is the mean over its training seeds.</Takeaway>
          <Load q={metrics} height={300}>{(m) => <LeadTime m={m} target={target} />}</Load>
        </Region>
      )}

      {metrics.data?.models.some((x) => x.by_lead_hidden) && (
        <Region className="mb-12">
          <RegionHead title="Live-like test" note="(SJCET's own readings hidden)" />
          <Takeaway>
            The live forecast has no recent SJCET readings, since the register stops in June 2022. Here every model is scored on
            2015–2016 with SJCET's inputs hidden. Under these conditions climatology is better on max temperature, and the pretrained
            models are better on min temperature.
            {metrics.data.models.some((x) => x.name.includes('+ SJCET climatology')) &&
              ' Models marked "+ SJCET climatology" are fed Palai\'s typical value for the day of year (learned from the 2010–2013 register) in place of the missing readings.'}
          </Takeaway>
          <Load q={metrics} height={300}>{(m) => <LeadTime m={m} target={target} hidden />}</Load>
        </Region>
      )}

      <Region>
        <RegionHead title="Error vs amount of SJCET data" note={`(day ${lead})`} />
        <Takeaway>
          Pretrained models learn SJCET from far less data: with 10% of its training months they already have a lower temperature error than a
          model trained from scratch on all of it. With all the data, XGBoost catches up. One day ahead, simple persistence
          ("tomorrow = today") is still hard to beat, because the register's readings change very little from day to day.
          Error bars show the spread over three training seeds.
        </Takeaway>
        <Load q={metrics} height={320}>{(m) => <Ablation m={m} target={target} lead={lead} />}</Load>
      </Region>

      <Region className="mt-12">
        <RegionHead title="All models" note={`(all training months, day ${lead})`} />
        <Takeaway>Lower RMSE is better; the best figure in each column is circled in green. Scores are means over the training seeds. Persistence can only be scored on days that follow a reading, so it covers fewer days.</Takeaway>
        <Load q={metrics} height={260}>{(m) => <MetricsTable m={m} lead={lead} />}</Load>
      </Region>

      <Region className="mt-12">
        <RegionHead title="Forecast vs observed, test period" note={`(day ${lead})`}>
          <select className={selectInline} value={run} onChange={(e) => setRun(e.target.value)} aria-label="Model">
            {Object.entries(RUNS).filter(([, label]) => !metrics.data || metrics.data.models.some((x) => x.name === label)).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
          </select>
        </RegionHead>
        <Takeaway>Points on the dashed diagonal are perfect forecasts. This shows one training run (seed 0), the one the Forecast page uses.</Takeaway>
        <Load q={test} height={300}>{(rows) => <TestPlots rows={rows} target={target} />}</Load>
      </Region>

      <Region className="mt-12">
        <RegionHead title="Error by season" note="(day 1)" />
        <Takeaway>The monsoon seasons are the hardest to forecast for rain; temperature errors are largest in winter.</Takeaway>
        <Load q={metrics} height={280}>{(m) => <Seasons m={m} target={target} />}</Load>
      </Region>
    </>
  )
}
