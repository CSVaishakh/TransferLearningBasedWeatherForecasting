---
name: SJCET Weather Forecasting
description: A transfer-learned weather forecast for SJCET Palai, explained on a lecture-hall blackboard.
colors:
  board: "#1b2420"
  board-2: "#26322c"
  board-3: "#314038"
  chalk: "#ecebe3"
  chalk-2: "#c3c6ba"
  chalk-3: "#979e93"
  rule: "rgb(236 235 227 / 0.35)"
  rule-faint: "rgb(236 235 227 / 0.2)"
  line: "rgb(236 235 227 / 0.12)"
  yellow: "#f2d46b"
  pink: "#f59bb0"
  blue: "#8fc7f0"
  teal: "#7fd3c0"
  green: "#a8dc8e"
  violet: "#c7b3f2"
  orange: "#f3a65a"
  salmon: "#ff9a85"
  wood: "#5a3f2c"
  wood-2: "#2f2118"
  wood-text: "#eee3d1"
typography:
  display:
    fontFamily: "Kalam, 'Segoe Print', cursive"
    fontSize: "44px"
    fontWeight: 700
    lineHeight: 1.25
  headline:
    fontFamily: "Kalam, 'Segoe Print', cursive"
    fontSize: "26px"
    fontWeight: 700
    lineHeight: 1.25
  title:
    fontFamily: "Kalam, 'Segoe Print', cursive"
    fontSize: "23px"
    fontWeight: 700
    lineHeight: 1.25
  figure:
    fontFamily: "'Atkinson Hyperlegible Next', 'Atkinson Hyperlegible', system-ui, sans-serif"
    fontSize: "34px"
    fontWeight: 700
    lineHeight: 1
    fontFeature: "'tnum' 1, 'lnum' 1"
  body:
    fontFamily: "'Atkinson Hyperlegible Next', 'Atkinson Hyperlegible', system-ui, sans-serif"
    fontSize: "16px"
    fontWeight: 400
    lineHeight: 1.5
  label:
    fontFamily: "'Atkinson Hyperlegible Next', 'Atkinson Hyperlegible', system-ui, sans-serif"
    fontSize: "14px"
    fontWeight: 400
    lineHeight: 1.43
  nav:
    fontFamily: "Kalam, 'Segoe Print', cursive"
    fontSize: "20px"
    fontWeight: 400
    lineHeight: 1.25
rounded:
  chalk: "4px 8px 5px 9px / 8px 4px 9px 5px"
  hand: "50% 46% 52% 48% / 58% 50% 54% 46%"
  tag: "3px 6px 4px 6px"
spacing:
  region-top: "20px"
  column-gap: "48px"
  row-gap: "40px"
  gutter-mobile: "18px"
  gutter-desktop: "40px"
components:
  button-chalk:
    textColor: "{colors.chalk}"
    rounded: "{rounded.chalk}"
    padding: "8px 16px"
  button-chalk-hover:
    textColor: "{colors.yellow}"
  chip:
    textColor: "{colors.chalk-2}"
    rounded: "{rounded.hand}"
    padding: "6px 14px"
  chip-selected:
    textColor: "{colors.chalk}"
  nav-link:
    textColor: "{colors.chalk-2}"
    typography: "{typography.nav}"
    rounded: "{rounded.hand}"
    padding: "4px 14px"
  nav-link-active:
    textColor: "{colors.chalk}"
  select-inline:
    textColor: "{colors.chalk}"
    padding: "2px 4px"
  error-tag:
    rounded: "{rounded.tag}"
    padding: "3px 8px"
  table-head:
    textColor: "{colors.chalk-3}"
    typography: "{typography.label}"
    padding: "10px 12px"
---

# Design System: SJCET Weather Forecasting

## Overview

**Creative North Star: "The Lecture-hall Blackboard"**

The whole app is one ruled slate board on which the project is explained to a seminar audience. Pages are not stacks of cards; they are regions of the same board, separated by chalk rules along their top edge, written in a hand face for headings and a highly legible sans for every figure. The board carries a faint 40px ruled grid; a wooden chalk tray with four sticks of chalk closes the foot of every page.

The hand belongs to structure, never to data. Headings, rules, outlines and selection rings are drawn with uneven radii and an SVG chalk stroke so they look written; numbers, chart lines and points stay crisp. Bars are the one data mark that takes chalk, as diagonal hatching.

There is a single dark theme (the board); no light mode. Density is a lecture slide's, not a dashboard's: generous gaps between regions (40px rows, 48px columns), short readable measures (68 to 82ch), and one idea per region with a plain-language takeaway sentence under its heading.

**Key Characteristics:**
- One ruled slate board; regions divided by chalk rules, no boxed cards.
- Kalam for headings, navigation and day names; Atkinson Hyperlegible Next for every figure and all reading text.
- A closed palette: board, chalk and eight chalk colours, each bound to a fixed data role.
- Hand-drawn shapes on structure only; data stays crisp, bars get chalk hatching.
- Selection is shown by circling in chalk; the best value is circled in green.
- No decorative motion; the board is still.

## Implementation

Styling is Tailwind CSS v4 utility classes only (via `@tailwindcss/vite`). The one stylesheet, `frontend/web/src/index.css`, holds `@import 'tailwindcss'` and the `@theme` block (palette and the two font stacks), nothing else: no `@utility`, `@layer` or component CSS.

- **Shared class lists** live in `src/components/classes.ts`: `chip`, `btn`, `selectLine`, `handRound`, `handBox`, the `grid` recipes and `wrap` (page width). Board building blocks (`PageHead`, `ChalkStroke`, `Region`, `RegionHead`, `Takeaway`) are in `src/components/ui.tsx`.
- **Recharts** draws its own SVG, so it is styled through props: shared `axis`, `gridLines`, `tooltip`, `legend` and `hatchDefs()` in `src/components/chart.tsx`, with colours as hex constants from `src/theme.ts` (`C`, `ROLE`, `MODEL_COLOURS`) rather than CSS variables.
- **Leaflet** is themed with Tailwind arbitrary variants on the `MapContainer` class (`[&_.leaflet-popup-content-wrapper]:bg-board-2` and so on); tiles are dimmed with filter utilities on the `TileLayer` class (`grayscale invert hue-rotate-60 sepia-40 saturate-50 brightness-75 contrast-95`).
- **Performance rules** (Firefox-based browsers warned "This page is slowing down" on an earlier version): no SVG filters, no noise textures, no fixed backgrounds, no masks on large areas; heatmap runs of same-coloured days are one rectangle; chart markers only where meant; no chart entrance animation; short explicit tick lists on date axes; cached date formatters. The app is served as a production build (`./start.sh`); development React is far slower on the chart pages.

The full UI specification is [docs/ui-requirements.md](docs/ui-requirements.md).

## Colors

A closed board-and-chalk palette: dark green slate, three chalk greys, and eight coloured chalks where every colour means one quantity or one model on every page. Tailwind's default palette is wiped (`--color-*: initial`); nothing outside this list exists.

### Primary
- **Chalk Yellow** (yellow): the lecturer's accent. The page title's chalk stroke, selection rings on nav and chips, keyboard focus outline, text selection, the "Day n" label, and the default 1→2→3 model on every chart.

### Secondary (data chalks, each bound to one meaning)
- **Pink Chalk** (pink): maximum temperature everywhere; climatology in model charts.
- **Blue Chalk** (blue): minimum temperature everywhere; the from-scratch model.
- **Teal Chalk** (teal): rainfall and rain probability; the scratch-continued model.
- **Green Chalk** (green): "within tolerance" and the best value in a table column; the 1→3 model.
- **Orange Chalk** (orange): register readings flagged suspect; the 1→2→3-continued model.
- **Violet Chalk** (violet): XGBoost.
- **Salmon** (salmon): errors and misses (forecast off by more than 1.5 °C, strike-through on past days).

### Neutral
- **Slate Board** (board): page background and the fill behind hollow points.
- **Raised Slate** (board-2) and **Worn Slate** (board-3): tooltips, popups, map ground, map controls, heatmap empty rows; the only surface shifts.
- **Chalk White** (chalk): primary text and headings.
- **Rubbed Chalk** (chalk-2): secondary text, axis ticks, inactive nav.
- **Faint Chalk** (chalk-3): captions, units, table headers, persistence model.
- **Rules** are chalk at reduced opacity (`border-chalk/35` region rules, `/20` dashed dividers, `/25` chip borders; 0.12 for chart grid lines).
- **Tray Wood** (wood, wood-2, wood-text): the footer tray only.

### Named Rules
**The One Chalk Per Meaning Rule.** A quantity or model keeps its chalk on every page: Tmax is pink, Tmin is blue, rain is teal, suspect is orange, and each model has exactly one colour (`MODEL_COLOURS` in `theme.ts`). Never reuse a data chalk decoratively.

**The Closed Box Rule.** New colours are not added ad hoc; a new data role is aliased to an existing chalk. `index.css` and `theme.ts` must stay in step.

## Typography

**Display Font:** Kalam (with Segoe Print, cursive), `font-hand`
**Body Font:** Atkinson Hyperlegible Next (with Atkinson Hyperlegible, system-ui, sans-serif), `font-sans`

Both load from Google Fonts in `index.html`. Weights are 400 and 700 for Kalam; 400, 500 and 700 for Atkinson.

### Hierarchy
- **Display** (Kalam 700, 34px mobile / 44px from md): the page title, once per page, with the yellow `ChalkStroke` beneath.
- **Headline** (Kalam 700, 26px): region headings, underlined with a 2px chalk border; an optional note follows in 15px sans, chalk-3.
- **Title** (Kalam 700, 23px; 19px for day badges; yellow for definition terms): day names and small hand labels.
- **Figure** (Atkinson 700, 34px for headline temperatures, 21px for secondary figures; `tabular-nums`): every number.
- **Body** (Atkinson 400, 16px, 1.5): reading text, capped at 68ch under titles, 75ch in definitions, 82ch for takeaways.
- **Label** (Atkinson 400, 14px; 15px for controls and tables, 13px for chart ticks): units, captions, table headers. Sentence case, no uppercase.

### Named Rules
**The Hand Writes, The Sans Counts Rule.** Kalam never sets a number that is read as data; every figure, table cell, axis tick and tooltip is Atkinson with tabular numerals.

## Layout

A single centred board, max 1440px, with 18px side gutters on mobile and 40px from `md` (`wrap`). The shell is a three-row grid: board header (brand, nav, today's date at top-right, closed by a chalk rule), main, and the wooden tray footer.

Pages open with `PageHead` (title left, mode chips right, wrapping on narrow screens), then regions. Region grids are fixed recipes: three columns (1 / 2 at md / 3 at xl), two columns (1 / 2 at md), and a main split (1.55fr : 1fr at xl). All use 48px column gaps and 40px row gaps. Each region starts 20px below its top chalk rule. Inside a region, dashed faint rules divide sub-blocks. Breakpoints are Tailwind defaults. On phones the nav wraps to a second line and only the coverage heatmap scrolls sideways.

## Elevation & Depth

The board is flat. Depth is conveyed by drawing, not lifting: chalk rules, chalk outlines and tonal steps from board to board-2 to board-3. Shadows exist only on things that float over the board.

### Shadow Vocabulary
- **Floating note** (`0 8px 24px rgb(0 0 0 / 0.45)`): Recharts tooltips (via `contentStyle`).
- **Tray lip** (`0 -6px 14px rgb(0 0 0 / 0.35)`): the top edge of the footer tray.

### Named Rules
**The Nothing Lifts Off The Board Rule.** Regions, buttons and chips have no shadow; a box on the board is a chalk outline, not a raised card.

## Shapes

Hand-drawn imperfection comes from geometry alone. Boxes use an uneven radius (`handBox`, `rounded.chalk`); circled things (chips, active nav, best value) use a wobbly elliptical radius (`handRound`, `rounded.hand`) with a 2px ring; error tags use a lopsided small radius (`rounded.tag`). The page-title stroke is an inline SVG with `vector-effect: non-scaling-stroke`, so it stretches to the title without distorting. Lines are 1.5 to 2px; dashed lines mean "optional, inactive or not recorded".

## Components

### Buttons (`btn`)
- **Shape:** a chalk box (1.5px `chalk/50` border, `handBox` radius), transparent fill.
- **Primary:** chalk text, 15px medium, 8px 16px padding, an optional 14px stroke icon.
- **Hover:** border and text turn yellow over a 5% yellow wash (colour transition). Disabled drops to 60% opacity with a progress cursor.
- **Focus:** a 2px yellow outline offset 3px on every focusable element (`[&_:focus-visible]` on the shell).

### Chips (`chip`)
- **Style:** `handRound` with a 1.5px dashed `chalk/25` border, chalk-2 text, 15px medium.
- **State:** selected (`aria-pressed`) drops the dashed border and is circled with a 2px yellow ring; text turns chalk. Used for mode, target, lead day, variable and model choices.

### Cards / Containers
- **Regions, not cards:** a region is a 2px chalk rule along the top, 20px top padding, no background, no border box.
- **Notes:** an informational callout is a dashed chalk outline (`handBox`, 20px 18px padding) with an inline icon; a green dashed outline marks a positive control.

### Inputs / Fields
- **Inline select (`selectLine`):** written on a dashed 1.5px chalk-3 baseline, bold 15px chalk text on the board colour.
- **Checkbox:** `accent-yellow`.

### Navigation
- Kalam 18px (20px from md) with 17px stroke icons at 80% opacity. Inactive chalk-2, hover chalk; the active route is circled with a yellow ring (`handRound`). A short vertical rule and a small "Team tools" label separate the placeholder Review Tool. Today's date (India time) sits top-right in Kalam chalk-2.

### Day Column (signature)
One forecast day as a ruled column: Kalam day name, "issued … days ahead" caption and a yellow "Day n" badge underlined in yellow; a weather icon beside max/min in 34px pink/blue figures; rainfall and a hatched teal probability bar under a dashed divider; in replay, observed values with error tags (green check within 1.5 °C, salmon cross beyond, dashed chalk-3 when not recorded). Past days strike the badge through in salmon and add "· past".

### Data Table
15px rows, header in chalk-3 14px over a rule, faint row lines, tabular numerals, rows grouped under Kalam yellow group labels (graph neural network, baselines). The best value per column is bold green and circled with a green ring.

### Charts
Recharts with chalk-2 13px ticks, dotted faint grid, crisp lines; past values solid, forecasts dashed (6 4) with hollow board-filled dots; bars use `url(#hatch-<key>)` chalk hatching from `hatchDefs()`; suspect register readings are hollow orange points; missing values are gaps (`connectNulls={false}`); `isAnimationActive={false}` everywhere. The Leaflet map uses dimmed, inverted, tinted tiles; SJCET is the largest node, in yellow, NOAA stations blue, reanalysis nodes chalk.

### Coverage Heatmap
One row per register year, one 3px column per day of year; green at three opacities for how many fields were recorded, orange for suspect days, empty board-2 for no reading. Consecutive same-colour days are one rectangle with a `<title>` giving the date range.

### Chalk Tray (signature)
The footer is a wooden tray: a wood to wood-2 gradient under a lighter wooden lip and a soft shadow, with four chalk sticks (white, yellow, pink, blue) at the right on md and up; footer text is wood-text 14px.

## Do's and Don'ts

### Do:
- **Do** style with Tailwind utilities; put a repeated class list in `classes.ts`, not in a stylesheet.
- **Do** style Recharts through props and `theme.ts` colours, and Leaflet through arbitrary variants on the map container.
- **Do** separate content with chalk rules along the top of a region; draw an outline only for notes and controls.
- **Do** fill bars with the matching `#hatch-*` pattern and a crisp stroke of the same chalk.
- **Do** show a chosen option by circling it in yellow, and the best figure in a column by circling it in green.
- **Do** keep each quantity and model in its fixed chalk across every page.
- **Do** leave missing values as gaps or a dash with a "not recorded" title; never draw them as zero.
- **Do** add `motion-reduce:animate-none` to anything that animates (skeleton pulse, refresh spinner).

### Don't:
- **Don't** add CSS beyond the Tailwind import and `@theme` in `index.css`.
- **Don't** use SVG filters, noise textures, fixed backgrounds or large masks; they made Firefox-based browsers stall.
- **Don't** add a light theme or a theme toggle; the board is the only surface.
- **Don't** wrap regions in filled, shadowed cards.
- **Don't** set data values, axis ticks or tooltips in the hand font.
- **Don't** add decorative motion or chart entrance animation.
- **Don't** introduce colours outside the `@theme` palette.
- **Don't** strike through suspect points in dense charts; mark them hollow orange.
