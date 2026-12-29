# UI requirements: SJCET weather web app

What the web app in `frontend/web` must do and look like. It is the spec for the rebuild of
December 2026; check a change against it. Data comes only from the FastAPI app in `frontend/api`
(formats: [data-contracts.md](data-contracts.md)).

## 1. Audience and use

- **Who:** the project team, the guide and examiners, and seminar audiences, often on a projector
  in a dim room; sometimes on a phone.
- **Job:** see SJCET's weather forecast, browse the digitized register, and judge how well the
  transfer-learned model scores against honest baselines.
- **Browsers:** current Chrome, Edge and Firefox-based browsers (Zen, Firefox), desktop and phone
  (390 px wide and up).

## 2. Stack and code rules

| Rule | Detail |
|---|---|
| Framework | React 19, TypeScript (strict), Vite 6, React Router 7 |
| Charts / map / icons | Recharts 2, Leaflet + react-leaflet, lucide-react |
| Styling | **Tailwind CSS v4 only**, as utility classes in components. The one CSS file holds `@import 'tailwindcss'`, the `@theme` block (colours, fonts) and nothing else. No hand-written selectors, no custom `@utility` rules, no CSS for third-party markup. |
| Third-party styling | Recharts is styled through its props (`tick`, `stroke`, `contentStyle`, `wrapperStyle` …). Leaflet's own `leaflet.css` is imported because the map needs it; the map is themed through Leaflet options and Tailwind filter classes (`grayscale`, `invert`, `brightness-*`) on the tile layer's `className`, not CSS. |
| API access | One typed client (`src/api.ts`) and a `useApi` hook with loading, error and retry. |
| Checks | `npm run build` (includes `tsc -b`) and `npm run lint` pass with no errors or warnings. |
| Dev server | Port 5173; `/api` is proxied to `http://localhost:8000`. `./start.sh` starts both. |

## 3. Look: the lecture-hall blackboard (dark only)

- **Surface:** slate-green board `#1b2420`, a faint 40 px ruled grid in chalk white at about 6 %.
  Regions of the page are separated by thin chalk-white rules, not boxed cards.
- **Chalk colours** (one meaning each, the same on every page):

  | Colour | Hex | Meaning |
  |---|---|---|
  | chalk | `#ecebe3` | text; secondary `#c3c6ba`, muted `#979e93` |
  | yellow | `#f2d46b` | accent: current page, selected option, focus, links; default model (1→2→3) |
  | pink | `#f59bb0` | max temperature; climatology |
  | blue | `#8fc7f0` | min temperature; GNN trained from scratch |
  | teal | `#7fd3c0` | rain |
  | green | `#a8dc8e` | good / best; GNN 1→3 |
  | orange | `#f3a65a` | suspect (QC-flagged) readings |
  | violet | `#c7b3f2` | XGBoost |
  | salmon | `#ff9a85` | errors, forecasts off by more than 1.5 °C |

- **Type:** headings and navigation in **Kalam** (hand-lettered); all body text and every number in
  **Atkinson Hyperlegible Next**, tabular figures for numbers. Both from Google Fonts.
- **Marks:** the selected option (nav item, mode, chips) is circled with a yellow rounded outline;
  the best value in each metrics-table column is outlined in green; page titles have a yellow
  underline stroke.
- **Footer:** a wooden chalk-tray strip (brown) with the college name and department.
- **Motion:** none required. Anything animated must stop under `prefers-reduced-motion`.
- **No light theme and no theme toggle.**

## 4. Performance

The previous design made Firefox-based browsers show "This page is slowing down" warnings. Required:

- No SVG filters (`feTurbulence` etc.), live or inside images, and no `position: fixed` backgrounds.
- No CSS masks or `filter` on large areas, apart from the map tiles if needed.
- History page: at most about 5,000 SVG elements on first render; merge runs of same-coloured
  heatmap days into one rectangle; draw markers only where a mark is meant (suspect points).
- Charts render without entrance animation (`isAnimationActive={false}`).
- The app is served as a production build (`./start.sh`). Development React diffs every chart's data
  on each render and blocks the History page for about 20 s, so the dev server (`./start.sh --dev`)
  is only for editing.
- Category date axes get an explicit, short `ticks` list; formatting and measuring every date freezes
  the page. Date formatters are cached, not built per call.

## 5. Shell (every page)

- **Header:** "SJCET / Weather Forecasting" brand (links to Forecast); navigation: Forecast, History,
  Results, About, then a "Team tools" separator and Review Tool; today's date (India time) at the
  right. The current page is circled.
- **Phone:** the nav wraps onto a second line. Nothing scrolls sideways except the coverage heatmap.
- **Routes:** `/` and unknown paths redirect to `/forecast`. `/forecast?mode=replay` opens Replay.
- **States:** every data block shows a loading placeholder, an error with the message "Could not
  reach the API. Is it running on port 8000?" (network) or "Something went wrong loading this."
  plus a Retry button and the raw error under "Details", and an empty message when there is no data.

## 6. Pages

### 6.1 Forecast (`/forecast`)

Title "Weather Forecast for SJCET"; subtitle "Graph neural network forecasts, pretrained on regional
reanalysis and fine-tuned on the digitized SJCET register". A **Live / Replay (2015–2016)** switch.

**Live** (`GET /api/forecast/live`):
- A note: issued from data through *date*; NASA POWER publishes about 3 days late, so "today" is
  *n* days ahead of the newest data; the SJCET register has no readings after June 2022 and
  *k of m* nearby NOAA stations have published recent data, so the forecast comes from regional
  reanalysis. If no forecast day reaches today: "This forecast no longer reaches today: refresh it."
  On phones a short version is enough.
- **Refresh with latest data** button (`POST /api/forecast/live/refresh`), spinner while busy, the
  error text if it fails, and "generated *date time*".
- If there is no live forecast (404): "No live forecast yet." with a **Make one now** button.
- Three day columns: today and the next two days (or the last three if all are past). Badge "Today",
  "Tomorrow" or "+n days"; days already past are struck through and marked "past".

**Replay** (`/api/models`, `/api/forecast/dates`, `/api/forecast/range`):
- Controls: "Forecast issued on" date input limited to the available range (default 2015-07-07 if
  available, else the last date); a **Model** select when more than one model exists (default: the
  model flagged default); a "Replay mode: compared with what the register recorded" label.
- If no forecast was issued on the chosen date: "No forecast was issued on *date*. Replay covers
  *first* to *last*."
- Three day columns for the first three lead days, badge "Day 1–3".

**Day column** (both modes): date (weekday, day, month, year); "issued *d*, *n* day(s) ahead";
weather icon (rain cloud if rain probability ≥ 60 % and rain ≥ 2.5 mm; sun-and-cloud if ≥ 30 %;
else sun); **max** (pink) and **min** (blue) in °C as the main figures; rainfall mm; rain
probability % with a bar ("chance of 2.5 mm or more"). Replay adds **Observed (register)**:
observed max / min / rain, and error marks per value: forecast − observed, a tick and green if
within 1.5 °C, a cross and salmon otherwise; rain difference in teal; "–" with a dashed outline when
the register has no value (rain: weekend and holiday readings are multi-day totals).

**Below the days:**
- **Chart** "Temperature at SJCET (last 14 days of reanalysis + 6-day forecast)" (live) or
  "Forecast vs observed (last 14 days + n-day forecast)" (replay): max and min lines, solid for the
  past (reanalysis or register observations), dashed for the forecast, joined at the last past
  point; rain bars on a right-hand mm axis; a "Forecast →" divider; gaps stay gaps. Temperature
  axis 15–40 °C; rain axis from 0 to at least 40 mm.
- **Weather network map** (`GET /api/graph`): nodes around SJCET (centre 9.727 N, 76.727 E,
  zoom 8, no scroll-wheel zoom); SJCET yellow and largest, NOAA stations blue, reanalysis nodes
  small and grey; a **Show edges** checkbox draws dashed edges (each undirected edge once, within
  6° of SJCET; SJCET's edges highlighted); click a node for its name, kind, grid size and
  coordinates; a legend; OpenStreetMap attribution.
- **Notes:** Summary (one sentence: rain likely / some chance / mostly dry, with probability and
  max/min), Model used (label; "Pretrained on NASA POWER reanalysis and NOAA stations, fine-tuned
  on the SJCET register (2010–2013); forecasts 6 days ahead"), Location (college name, Palai,
  Kerala, 9.727° N, 76.727° E).

### 6.2 History (`/history`, `GET /api/history`)

Title "Register History"; subtitle "The SJCET weather register, digitized from the handwritten
pages (July 2010 – June 2022)".
- **Register coverage:** date range; "*n* days with readings · *m* flagged suspect"; note that
  readings were taken on working days only and that November and December 2012 have blank pages.
  Heatmap: one row per year, one column per day of year, month labels; colour by how many of the
  five fields (tmax, tmin, rain, dry bulb, wet bulb) were recorded: 4–5, 2–3, 1 (green, fading);
  suspect in orange; no reading left empty. Tooltip: date (or date range) and QC flag. Legend.
  On phones it scrolls sideways at a readable size.
- **Daily readings:** From / to year selects; **CSV** download of the selected years (all columns,
  blanks for missing values, file `sjcet_<from>-<to>.csv`); chips to toggle Max temp, Min temp, Dry
  bulb, Wet bulb (°C), Rel. humidity (%), Rainfall (mm), default max and min. Lines for
  temperatures and humidity, bars for rain on a right axis; suspect values as hollow orange points;
  gaps stay gaps; a brush to zoom the date range; tooltip with the value or "not recorded" and
  "(suspect)". Note: values are shown against the date written in the register (08:30 reading).
- **Monthly rainfall:** mean recorded monthly total (bars, months with no reading left out, not
  counted as 0) with driest–wettest year whiskers; tooltip "*v* mm (mean of *n* years)"; axis from 0.
- **Annual means:** mean max and min per complete year (a year must have January and December rows)
  with dashed linear trends; text "Trend: max ±x °C/decade, min ±y °C/decade. Only *n* complete
  years, so treat trends as indicative."
- **Annual rainfall:** recorded total per complete year with a dashed trend; note that 2012 is low
  partly because its November and December pages are blank.

### 6.3 Results (`/results`, `GET /api/metrics`, `GET /api/results/test`)

Title "Does pretraining help?"; subtitle "Forecasts at SJCET up to *H* days ahead, scored on the
held-out test period *start* to *end*". Pickers: target (Max temp, Min temp, Rainfall) and lead
day (Day 1 … Day *H*).
- **Error vs lead time** (if *H* > 1): RMSE per lead day for the GNNs, persistence, climatology and
  XGBoost; GNNs solid and thicker, baselines dashed. Text: errors grow with lead time; persistence
  worsens quickly so the pretrained models draw level with it from about day 4; every model is
  the mean over its training seeds.
- **Live-like test** (if any model has hidden-input scores): the same chart with SJCET's own inputs
  hidden, GNNs plus climatology. Text explains the register stops in June 2022; under these
  conditions climatology is better on max temperature and the pretrained models on min
  temperature; models marked "+ SJCET climatology" get Palai's typical value for the day of year.
- **Error vs amount of SJCET data (day *n*):** RMSE vs share of SJCET training months (10 %, 25 %,
  50 %, 100 %), mean ± standard deviation over seeds as error bars; persistence as a dashed
  reference line labelled with its value. Text: pretrained models with 10 % of the months already
  beat a model trained from scratch on all of it; with all the data XGBoost catches up; one day
  ahead persistence is still hard to beat; error bars are the spread over three seeds.
- **All models (all training months, day *n*):** table grouped "Graph neural network" and
  "Baselines": Max RMSE, Max bias, Min RMSE, Min bias (°C), Rain RMSE, Rain MAE (mm), Rain/no-rain
  (%), Days; header tooltips explain RMSE, bias and rain/no-rain; best per column marked (lowest
  RMSE/MAE, bias closest to 0, highest accuracy). Text: lower is better, scores are seed means,
  persistence covers fewer days.
- **Forecast vs observed, test period (day *n*):** model select (1→2→3, 1→3, SJCET only, and the
  "+ SJCET climatology" runs when present; default `s123_f1.0_s0`); scatter of forecast vs
  observed with a dashed perfect-forecast diagonal, and a time series of observed vs forecast.
  Text: one training run (seed 0), the one the Forecast page uses.
- **Error by season (day 1):** RMSE per model for Winter, Pre-monsoon, SW monsoon, NE monsoon.

Model display names follow `STRATEGY_COLOURS` / `RUNS` in the old `Results.tsx`; persistence
variants read "Persistence (last reading, up to 7 days old)", "xgboost" reads "XGBoost".

### 6.4 About (`/about`)

The idea (paragraph); the pipeline as five boxes joined by arrows: Register, Digitize, Pretrain,
Fine-tune, Forecast, each with its one-line description; Model (four bullets: graph, inputs and
message passing, the three stages, train/validation/test years); Data sources (SJCET register,
NASA POWER, NOAA GSOD, OpenStreetMap tiles); Team (C S Vaishakh SJC23AD025, Elisha Anto SJC23AD032,
Jeffin James Mathew SJC23AD037, Rahul Sarang SJC23AD061) and guide (Ms. Neethu Tom, Assistant
Professor, Department of Artificial Intelligence and Data Science, SJCET Palai).

### 6.5 Review Tool (`/review`, `GET /api/review/status`)

Title "Review Tool"; subtitle "Check and correct OCR'd register cells (team tool)". If available:
"*q* of *c* cells need review. The keyboard review interface is not built yet." Otherwise:
"Nothing to review yet.", the API's reason, and a note that the OCR pipeline writes
`data/sjcet/cells.csv`, for example once the 2017+ phone photos are processed.

## 7. Content rules

- **Missing is not zero.** A blank register value is drawn as a gap and labelled "not recorded",
  never as 0, above all for rain.
- **Honest results.** The app may say pretraining beats training from scratch and helps most with
  little local data. It must **not** say the GNN beats XGBoost, that stage 2 helps with full data,
  or that the GNN beats persistence on day 1.
- Numbers come from the API (`metrics.json` and the forecast files), never typed into the UI.
- Dates are shown in en-GB format; "today" is India time.

## 8. Accessibility

- Text contrast at least 4.5:1 on the board (3:1 for large text).
- Visible keyboard focus (yellow outline) on every control; toggle groups use `role="radio"` /
  `aria-pressed`; charts have an `aria-label` or `role="img"` description.
- Every icon is decorative (`aria-hidden`) or labelled.

## 9. Acceptance

The rebuild is done when every item in sections 5–6 is present, `npm run build` and `npm run lint`
pass, `src/` contains no CSS beyond the Tailwind import and theme, and each page scrolls smoothly
in a Firefox-based browser with no "slowing down" warning.
