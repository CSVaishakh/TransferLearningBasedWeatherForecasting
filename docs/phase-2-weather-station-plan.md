# Phase 2 plan: automatic weather station and forecast comparison

Status: **plan only, nothing built.** Written 2026-12-23. Budget limit: **₹20,000**.

## 1. Goal

Build a solar-powered station at SJCET that records weather every minute without anyone present, show it on a
live dashboard, and compare each forecast with what actually happened.

**Why it matters to the model.** The digitized register ends in June 2022, so live forecasts run without any recent
SJCET readings. In our own tests this costs a lot on maximum temperature:

| 1→2→3 model, test 2015–2016 | Tmax RMSE with SJCET readings | without | Tmin with | without |
|---|---|---|---|---|
| Model lead day 1 | 1.49 °C | 2.11 °C | 1.16 °C | 1.13 °C |
| Model lead day 4 | 1.64 °C | 2.17 °C | 1.31 °C | 1.19 °C |
| Model lead day 6 | 1.67 °C | 2.23 °C | 1.29 °C | 1.18 °C |

A station could recover some of the Tmax loss. It would not help Tmin, and the gain is not guaranteed, because a new
sensor will not read like the old thermometer (section 7).

**Done when**

- At least 95% of minutes are recorded over 30 days, with no loss during a network outage.
- The dashboard shows a reading less than 15 minutes old.
- Forecasts are saved every day *before* the weather happens, and scored automatically afterwards.
- Total spend is within ₹20,000, with bills.

**Not included:** retraining from scratch, public weather warnings, a mobile app, more than one station.

## 2. Decisions to make first

| # | Question | Recommendation |
|---|---|---|
| 1 | Where will it stand, and who gives permission? | Open ground near the existing manual station, so old and new readings can be compared |
| 2 | Does campus Wi-Fi reach that spot? | If yes, use Wi-Fi and add a wind sensor. If no, buy the 4G board instead |
| 3 | Is the paper register still being filled in? | If yes, run both side by side for at least 60 days. This is the most valuable data in Phase 2 |
| 4 | Which computer stays on all day? | A lab PC. The model needs several GB of memory, more than small free cloud plans usually give |
| 5 | Who may see the dashboard? | Campus network first; public access later |

## 3. What to measure

| Quantity | Used by the model? | Priority |
|---|---|---|
| Temperature (gives Tmax, Tmin, Tmean) | Yes | Must |
| Humidity (gives dewpoint) | Yes | Must |
| Rainfall | Yes | Must |
| Pressure | No, SJCET's node has no pressure input | Cheap, dashboard only |
| Wind speed | No, same reason | Optional, dashboard only |

This is why the money goes to temperature, its shield and the rain gauge first.

## 4. System design

```mermaid
flowchart LR
  subgraph Station[Station, outdoors]
    S1[SHT45 + SHT31] --> E[ESP32]
    S2[Rain gauge] --> E
    S3[BME280] --> E
    S4[Wind, optional] --> E
    E <--> SD[(microSD log)]
    PV[Solar + battery] --> E
  end
  E -- Wi-Fi or 4G, every 5 min --> I[Ingest API]
  subgraph PC[Lab PC]
    I --> DB[(SQLite)]
    DB --> Q[Quality checks]
    Q --> DY[Daily summary, 08:35 IST]
    DY --> L[live.py, daily 06:00 IST]
    L --> AR[(Forecast archive)]
    AR --> V[Verification]
    DY --> V
    V --> API[FastAPI]
    DB --> API
  end
  P[NASA POWER, NOAA] --> L
  API --> W[Web app]
```

### 4.1 Station

| Function | Design |
|---|---|
| Sampling | Temperature, humidity, pressure every 10 s, averaged per minute. Rain counted by interrupt on every tip |
| Storage | Every minute is written to microSD **first**, then sent. One CSV file per day |
| Sending | Batch every 5 minutes. Unsent records stay queued and are sent when the network returns |
| Time | DS3231 clock, corrected from the internet daily. Stored in UTC, displayed in IST |
| Recovery | Watchdog restart. Rain count and sequence number survive a restart |
| Health | Battery voltage, signal strength, uptime, restarts and free storage in every batch |

Suggested ESP32 wiring:

| Part | Connection |
|---|---|
| SHT45 (0x44), SHT31 (set to 0x45), BME280 (0x76), DS3231 (0x68) | I²C: GPIO 21, 22. Keep the cable under about 1 m |
| Rain gauge | GPIO 27 with pull-up and debounce |
| microSD | SPI: GPIO 5, 18, 19, 23 |
| Wind (RS485 adapter) | UART: GPIO 16, 17, direction on 4 |
| 4G board | UART: GPIO 25, 26 |
| Battery voltage | GPIO 34 through a divider |

**Power estimate, to be measured in week 3:** about 0.2 W average, or 5 Wh a day. A 12 V 7 Ah battery gives about
42 Wh at half discharge, roughly 8 days without sun. A 10 W panel in monsoon cloud (1.5 sun-hours, 60% efficiency)
gives about 9 Wh a day. 4G uses more and shortens the reserve.

### 4.2 Message format

```json
{
  "station_id": "sjcet-01", "sent_at": "2027-03-04T03:05:02Z", "firmware": "1.0.0",
  "health": {"battery_v": 12.7, "rssi_dbm": -67, "uptime_s": 86400, "restarts": 2, "sd_free_mb": 29000},
  "records": [
    {"seq": 10482, "time": "2027-03-04T03:00:00Z", "temp_c": 25.41, "temp2_c": 25.52, "rh_pct": 88.2,
     "pressure_hpa": 1004.1, "rain_tips": 0, "wind_ms": 0.8}
  ]
}
```

- The server ignores a `seq` it already has, so resending is always safe.
- The station sends raw tip counts. The server converts to mm, so recalibration never means editing old data.
- A missing sensor sends `null`, never `0`. This is the same rule as for the register.
- Each station has its own secret key, kept out of the public repository. Use HTTPS for anything outside campus.

### 4.3 Storage

SQLite is enough: one station makes about 525,000 rows a year.

| Table | Holds |
|---|---|
| `readings` | One row per minute, exactly as received. Never edited |
| `reading_flags` | Results of quality checks, kept apart from raw values |
| `station_daily` | Daily summary, in both day definitions below |
| `forecast_archive` | Every forecast: when made, data used, target date, values, model run |
| `verification` | Forecast, observation and error per target date and variable |
| `station_health`, `maintenance_log` | Battery and signal; cleaning, calibration, faults |

Back up the database and the SD card every week.

### 4.4 Quality checks

| Check | First setting |
|---|---|
| Range | Temperature 10–45 °C, humidity 5–100%, pressure 950–1050 hPa |
| Jump | More than 3 °C or 10 hPa in one minute |
| Stuck | Temperature unchanged for 3 hours |
| Two sensors disagree | More than 1 °C for 30 minutes |
| Rain | More than 5 mm in one minute; or rain while humidity is below 50% |
| Blocked gauge | No tips on a day when nearby sources show heavy rain |
| Completeness | A day needs 90% of its minutes; otherwise it is marked incomplete and not scored |

### 4.5 Two definitions of a day

The model learned from a register read at 08:30. Feeding it midnight-to-midnight values would quietly break it.

| Value for day D | For the model and scoring | For the dashboard |
|---|---|---|
| Rain | 08:30 on D to 08:30 on D+1 | Midnight to midnight |
| Tmax | Same window | Midnight to midnight |
| Tmin | 08:30 on D−1 to 08:30 on D | Midnight to midnight |
| Dewpoint | At 08:30 on D | Daily mean |
| Tmean | (Tmax + Tmin) / 2 | Mean of all minutes |

These match `load_sjcet` in `model/data/build_dataset.py`. Day D is therefore complete, and can be scored, at 08:30 on D+1.

## 5. Shopping list and budget

Prices were seen online on 2026-12-23 and will change. "Estimate" means no reliable listing was found.

### Core station

| Part | Qty | ₹ | Price basis |
|---|---|---|---|
| ESP32 38-pin board (one spare) | 2 | 762 | [Robocraze, ₹381 each](https://robocraze.com/products/esp32-wifi-bluetooth-development-board) |
| SHT45 probe, main temperature and humidity | 1 | 1,139 | [Robocraze](https://robocraze.com/products/sht45-digital-humidity-and-temperature-sensor-probe-7semi) |
| SHT31 module, second sensor as a check | 1 | 313 | [DNA Tech, ₹265 + GST](https://www.dnatechindia.com/sht-31-digital-humidity-sensor-module-buy-india.html) |
| BME280, pressure | 1 | 406 | [Robocraze, low stock](https://robocraze.com/products/smartelex-atmospheric-sensor-breakout-bme280) |
| Tipping-bucket rain gauge, 5 inch ABS | 1 | 4,130 | [Balaji Hydromet, ₹3,499](https://balajihydromet.com/product-details/tipping-bucket-rain-gauge-tbrg-5); 18% GST added in case it is extra |
| Radiation shield, multi-plate white plastic | 1 | 1,000 | Estimate. Ready-made ones seen cost far more |
| Solar panel, 10 W 12 V | 1 | 1,099 | [Flipkart](https://www.flipkart.com/edos-sp-10w-solar-panel/p/itm0608eafe875dd) |
| Solar charge controller, 10 A PWM | 1 | 386 | [Flipkart](https://www.flipkart.com/mitchell-10-ampere-pwm-solar-charge-controller/p/itmac6f84aa2aa2d) |
| Battery, 12 V 7 Ah sealed | 1 | 1,100 | Estimate; buy locally |
| DS3231 clock | 1 | 117 | [DNA Tech, ₹99 + GST](https://www.dnatechindia.com/ds-3231-rtc-module.html) |
| microSD module and 32 GB card | 1 | 550 | Estimate |
| 12 V to 5 V converter | 1 | 150 | Estimate |
| Weatherproof box, IP65, about 200 × 150 mm | 1 | 900 | Estimate |
| Cable, glands, connectors, fuses, surge protection | | 900 | Estimate |
| Pole, brackets, concrete, earthing | | 2,000 | Estimate; ask the college workshop |
| Circuit board and small parts | | 300 | Estimate |
| Calibration: measuring cylinder, reference thermometer | | 800 | Estimate; borrow from the physics lab if possible |
| Delivery | | 800 | Estimate |
| **Core total** | | **16,852** | **₹3,148 left** |

### Then choose one

| Option | ₹ | New total | Left |
|---|---|---|---|
| **A. Wi-Fi reaches the site:** [wind speed sensor](https://probots.co.in/wind-speed-sensor-cup-type-rs485-0-to-30.html) ₹1,999 + RS485 adapter ~₹150 | 2,149 | 19,001 | 999 |
| **B. No Wi-Fi:** [A7670C 4G board](https://robocraze.com/products/sim-a7670c-4g-lte-development-board-with-4g-antenna) (SIM plan is extra) | 1,794 | 18,646 | 1,354 |

Both together cost ₹20,795, over the limit. The wind sensor was **out of stock** when checked. Buy it last, only once the core station works.

### Before paying

- **Rain gauge:** ask for the resolution (0.2–0.5 mm per tip), pulse output, a calibration certificate, and whether GST is
  included. This is the largest item. Other Indian listings ran from ₹4,600 to ₹14,000 and above, so if this one falls through, the budget must be revisited.
- **Order in two rounds.** First: ESP32, sensors, clock, SD (about ₹3,300), to prove it on a desk. Then everything else.

### Why not a ready-made station?

One [unbranded Wi-Fi station](https://www.fruugoindia.com/wifi-weather-station-with-air-quality-monitor-color-display-wind-and-rain-sensor-indoor-outdoor/p-446297081-937151339)
was listed at ₹15,290. It is quicker, but its accuracy is unknown, its data may be locked in a vendor's app, and there
is little to repair or explain in a viva. Keep it as the fallback if the build slips badly.

## 6. Installation and calibration

**Site**

- Open, level, grassy ground. Not a roof, concrete or near air-conditioner outlets.
- Temperature sensor 1.25–2 m above ground, in the shield, never in direct sun
  ([WMO guidance](https://community.wmo.int/en/node/187003)).
- Rain gauge level and separate from the pole, away from trees and walls. Aim for a distance of at least **twice**
  the height of any obstacle, and four times if there is space. National guidance differs; check the current WMO-No. 8 guide.
- Wind is normally measured at 10 m. Ours will be about 3 m, so label it "at 3 m" and do not compare it with official winds.
- Record coordinates, height and photos in all four directions.
- Fuse the battery, earth the pole, and do not work on it during lightning.

**Calibration**

| Sensor | Method | Accept if |
|---|---|---|
| Temperature | Both sensors and a reference together for 24 h indoors, then beside the manual station | Within 0.5 °C of the reference |
| Humidity | Sealed box with wet table salt (about 75% RH) for 12 h | Within 3% |
| Rain | Drip 500 mL through over 30–60 min, three times. For a 127 mm (5 inch) funnel this equals 39.5 mm | Within 5%, after setting mm per tip |
| Pressure | Compare with a nearby official value, corrected for height | Within 2 hPa |

**Upkeep:** weekly look and leaf removal; monthly cleaning of gauge, shield and panel; rain calibration before June and after October.

## 7. Comparing forecasts with reality

This is the scientific core, and easy to get wrong.

**1. Save forecasts before the event.** `live.py` currently overwrites `live.json`, so past forecasts are lost. Archive every
one, with the time it was made. A forecast counts only if it was made before the value's measuring window (section 4.5)
opened. Running `live.py` daily at 06:00 IST therefore gives a valid same-day forecast for Tmax and rain, whose window
opens at 08:30, but not for Tmin, whose window opened the morning before. Tmin is scored from one day ahead.
**Archiving needs no hardware and should start first.**

**2. Report real days ahead, not model lead days.** NASA POWER is about 3 days late, so "today" is usually model lead
day 4. The page should say "made 1 day before" and keep the model lead as a detail. In practice only about
model days 4–6 are true forecasts; days 1–3 have already passed.

**3. Expect an offset from the new sensor.** The old register's maximum averages about 3.9 °C above the nearest reanalysis
point, partly due to its instrument and location. A shielded digital sensor may well read lower, and the model would
then look too warm without having got worse. So:
- Show the raw comparison always.
- Show a corrected version as well: subtract the average error of **earlier** days only, starting after 30 days.
- If the paper register is still kept, use the 60-day overlap to measure the offset between instruments directly.
- Do not feed station values to the live model until that offset is known. Run two forecasts in parallel, with and
  without station input, and compare them.

**4. Always include simple baselines:** "same as the latest reading" (using only data available when the forecast was
made) and climatology. A model error alone says nothing.

| Measure | For |
|---|---|
| RMSE, average error (bias), share within ±2 °C | Tmax, Tmin |
| Hits, misses, false alarms at 2.5 mm; Brier score | Rain yes or no, and its probability |
| Average error in mm | Rain amount, with a warning that single storms dominate it |

**5. Do not overclaim.** Under 30 days, show the days but no ranking. At 60–90 days, describe results for that season only.
A comparison that includes the monsoon needs data through September.

## 8. Dashboard design

Extend the current web app; do not start a new one. Reuse its colours, cards, charts, and light and dark themes.
Navigation becomes: **Now** (new, opens first) · **Forecast** · **Compare** (new) · **History** · **Results** · **About**,
with **Station** (new) under Team tools.

### Now: "What is the weather on campus?"

```
┌───────────────────────────────────────────────────────────────┐
│ SJCET weather now                     ● Live · 3 min ago      │
├──────────────────────┬──────────┬──────────┬──────────────────┤
│  28.4 °C             │ Humidity │ Rain     │ Pressure         │
│  Feels like 32       │ 81 %     │ 4.2 mm   │ 1004 hPa         │
│  ▲ 31.2   ▼ 22.8     │          │ today    │ ↓ falling        │
├──────────────────────┴──────────┴──────────┴──────────────────┤
│ Today against the forecast                                    │
│  Max so far 31.2 · forecast 31.7     Rain so far 4 · fc. 6 mm │
├───────────────────────────────────────────────────────────────┤
│ Last 24 hours      [24 h] [7 days] [30 days]                  │
│  temperature line ~~~~~~~~     rain bars ▂▁▅▁                 │
└───────────────────────────────────────────────────────────────┘
```

"So far" is essential: a maximum at 10 am is not yet the day's maximum.

### Compare: "How good were the forecasts?"

```
┌───────────────────────────────────────────────────────────────┐
│ [Max temp] [Min temp] [Rain]    Made: [same day][1][2 days before]│
├───────────────────────────────────────────────────────────────┤
│ Over 42 days: usually within 1.6 °C, 0.9 °C too warm on average│
├──────────────────┬──────────────────┬─────────────────────────┤
│ Model    1.6 °C  │ Same-as-latest 1.5 │ Climatology 1.9       │
├──────────────────┴──────────────────┴─────────────────────────┤
│ Forecast and measured, by day                                 │
│   ── measured   -- forecast   ░ gap = station offline         │
├───────────────────────────────┬───────────────────────────────┤
│ Error by day (bars around 0)  │ Rain: forecast yes/no vs actual│
├───────────────────────────────┴───────────────────────────────┤
│ Date │ Forecast │ Measured │ Error │ Made at        [CSV]     │
└───────────────────────────────────────────────────────────────┘
Numbers are examples.                    [ ] Correct sensor offset
```

### Station: "Is the equipment healthy?" (team only)

Last contact, battery graph, signal, restarts, today's completeness, flagged readings, difference between the two
temperature sensors, days since cleaning and calibration, and the maintenance log.

### Components

| Component | Status | Purpose |
|---|---|---|
| `DayColumn`, `ForecastChart`, `States` | Exist | Reuse |
| `StatusBadge` | New | Live, delayed (over 15 min), offline (over 1 h) |
| `CurrentTile` | New | One value, unit, trend, time |
| `SoFarVsForecast` | New | Today's partial values beside the forecast |
| `SensorChart` | New | Minute or hourly line, with visible gaps |
| `VerificationChart`, `ErrorBars`, `RainTable` | New | Compare page |
| `HealthPanel` | New | Station page |

### Rules

- Stale data is greyed with its age, never shown as current. A gap is a break in the line, never zero.
- Colours keep their meaning (red maximum, blue minimum, light blue rain). Forecast is dashed and measured is solid, so
  the difference does not depend on colour.
- On a phone: one column, with temperature and status first.
- Every page has designed states for loading, no data yet, offline, and "not enough days to judge".
- "Same day" is disabled for minimum temperature, with a short reason.
- Refresh every 60 seconds; no page reload.

### New API routes

| Route | Purpose |
|---|---|
| `POST /api/station/readings` | Receive a batch (station key required) |
| `GET /api/station/current` | Latest values and age |
| `GET /api/station/series?from=&to=&step=` | Chart data |
| `GET /api/station/daily?from=&to=` | Daily values |
| `GET /api/station/health` | Station page |
| `GET /api/verification?var=&days_before=&from=&to=` | Matched forecasts, measurements, scores |

The API currently has no login and listens only on the local machine. Opening it to the campus network needs the station
key, a login or a block on the refresh button and Station page, and a request limit.

## 9. Schedule

Twelve weeks to a working system, starting when parts are approved, then a season of collection. Starting in early
January 2027 finishes by the end of March, with April and May to fix faults **before the June monsoon**.

| Week | Hardware | Software | Finished when |
|---|---|---|---|
| 1 | Site visit, Wi-Fi test, permission, first order | **Forecast archive running daily** | Site fixed; first forecast saved |
| 2 | Sensors on a desk | Ingest route and database | A reading reaches the database |
| 3 | SD log, clock, sleep; measure power | Duplicate handling, quality checks | Survives an unplugged network for 24 h |
| 4 | Second order; solder the board | Daily summaries | Both day definitions tested |
| 5 | Box, shield and solar assembly | Now page | Runs on battery for 72 h |
| 6 | Calibration | Station page | Section 6 limits met |
| 7 | Installation | Alert when offline for 1 h | Live from the field |
| 8 | Fix field problems | Verification job | First forecast scored |
| 9 | Side-by-side with the register | Compare page | Page works with real data |
| 10 | Weekly checks | Baselines, offset correction | Scores agree with a hand calculation |
| 11 | Water test, cleaning guide | Parallel run with station input | Both versions archived |
| 12 | Handover document | Testing on phones, docs | 14 days at 95% completeness |
| Apr–May | Repairs | 60-day overlap analysis | Sensor offset known |
| Jun–Sep | Monsoon upkeep | Monthly report | Seasonal result |

Suggested roles for four people: hardware and power; firmware; backend and data quality; dashboard. Everyone joins
calibration and verification. Weeks 1–6 of software can use simulated readings, so nobody waits for parts.

## 10. Tests before calling it finished

| Test | Pass |
|---|---|
| Network off for 24 h | Every minute arrives afterwards, no duplicates |
| Power cut in mid-write | Restarts alone; at most 1 minute lost |
| Same batch sent twice | One copy stored |
| Temperature sensor unplugged | `null` and a flag; other readings continue |
| 500 mL poured through the gauge | 39.5 mm ± 5%, adjusted for the real funnel size |
| Hose on the box for 10 min | Dry inside |
| Three days with the panel covered | Still running |
| Forecast made after its measuring window opened | Excluded from scores |
| Wrong station key | Rejected |

## 11. Risks

| Risk | Response |
|---|---|
| Rain gauge late, dearer or poor | Contact the seller in week 1; keep the ₹3,148 reserve until it arrives |
| Sensor offset mistaken for model error | Section 7: raw and corrected shown, overlap with the register |
| Water, insects, corrosion | Sealed glands, drip loop, mesh over vents, silica gel, monthly check |
| Lightning or surge | Fuses, surge protection, earthing; a spare ESP32. A direct hit cannot be prevented |
| Theft or damage | Fenced or visible site, locked box, label with a contact |
| Lab PC switched off | The station keeps data on its SD card; assign one person |
| College firewall blocks the station | Ask IT in week 1; otherwise option B |
| Station readings used too early | Parallel run first; station input is off by default |
| NASA POWER unavailable | Save "no forecast" for that day; never fill it in later |

## 12. Changes this will need in the repository

| Where | Change |
|---|---|
| `station/` (new) | Firmware, wiring diagram, calibration records |
| `frontend/api/` | Station and verification routes, database access |
| `frontend/web/` | Now, Compare and Station pages |
| `model/live.py` | Save every forecast; later, optional station input |
| `model/` | Daily verification script |
| `docs/data-contracts.md` | Message, database and archive formats |
| `.gitignore` | Database, station key |

**Start with three things that cost nothing:** choose the site and test its Wi-Fi, ask whether the register is still
kept, and begin saving daily forecasts.
