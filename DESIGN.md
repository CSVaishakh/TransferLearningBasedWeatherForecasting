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
  rule: "rgb(236 235 227 / 0.5)"
  rule-faint: "rgb(236 235 227 / 0.2)"
  line: "rgb(236 235 227 / 0.11)"
  yellow: "#f2d46b"
  pink: "#f59bb0"
  blue: "#8fc7f0"
  teal: "#7fd3c0"
  green: "#a8dc8e"
  violet: "#c7b3f2"
  orange: "#f3a65a"
  salmon: "#ff9a85"
  wood: "#4a3426"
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
  chalk: "4px 7px 5px 8px / 7px 4px 8px 5px"
  tag: "3px 6px 4px 6px"
  pill: "9999px"
spacing:
  region-top: "22px"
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
    rounded: "{rounded.pill}"
    padding: "6px 14px"
  chip-selected:
    textColor: "{colors.chalk}"
  nav-link:
    textColor: "{colors.chalk-2}"
    typography: "{typography.nav}"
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

The whole app is one ruled slate board on which the project is explained to a seminar audience. Pages are not stacks of cards; they are regions of the same board, separated by hand-drawn chalk rules along their top edge, written in a hand face for headings and a highly legible sans for every figure. The board itself carries a faint 40px ruled grid, chalk-dust grain and a few half-erased smudges; a wooden chalk tray with four sticks of chalk closes the foot of every page.

The hand belongs to structure, never to data. Rules, outlines, underlines and selection rings pass through one SVG displacement filter (`#chalk`) so their edges roughen and break into grain; numbers, chart lines and points stay crisp vector. Bars are the one data mark that takes chalk, and only as diagonal hatching, not as filtered texture. This was the direction's stated risk: the world turns into a classroom costume the moment chalk texture touches the numbers.

There is a single dark theme (the board); no light mode. Density is a lecture slide's, not a dashboard's: generous gaps between regions (40px rows, 48px columns), short readable measures (68 to 82ch), and one idea per region with a plain-language takeaway sentence under its heading.

**Key Characteristics:**
- One ruled slate board; regions divided by chalk rules, no boxed cards.
- Kalam for headings, navigation and day names; Atkinson Hyperlegible Next for every figure and all reading text.
- A closed palette: board, chalk and eight chalk colours, each bound to a fixed data role.
- Chalk filter on structure only; data stays crisp, bars get chalk hatching.
- Selection is shown by circling in chalk; the best value is circled in green.
- One authored motion: the page title's yellow underline writes itself in.

## Colors

A closed board-and-chalk palette: dark green slate, three chalk greys, and eight coloured chalks where every colour means one quantity or one model on every page. Tailwind's default palette is wiped (`--color-*: initial`); nothing outside this list exists.

### Primary
- **Chalk Yellow** (yellow): the lecturer's accent. The page title underline, selection rings on nav and chips, links, focus outline, text selection, the "Day n" label, and the default 1→2→3 model on every chart.

### Secondary (data chalks, each bound to one meaning)
- **Pink Chalk** (pink): maximum temperature everywhere; climatology in model charts.
- **Blue Chalk** (blue): minimum temperature everywhere; the from-scratch model.
- **Teal Chalk** (teal): rainfall and rain probability; the scratch-continued model.
- **Green Chalk** (green): "within tolerance" and the best value in a table column; the 1→3 model.
- **Orange Chalk** (orange): register readings flagged suspect; the 1→2→3-continued model.
- **Violet Chalk** (violet): XGBoost.
- **Salmon** (salmon): errors and misses (forecast off by more than 1.5 °C, API failure, strike-through on past days).

### Neutral
- **Slate Board** (board): page background and the fill behind hollow points.
- **Raised Slate** (board-2) and **Worn Slate** (board-3): tooltips, popups, map ground, brush tracks, scrollbar thumb; the only surface shifts.
- **Chalk White** (chalk): primary text and headings.
- **Rubbed Chalk** (chalk-2): secondary text, axis ticks, inactive nav.
- **Faint Chalk** (chalk-3): captions, units, table headers, persistence model.
- **Chalk Rule / Faint Rule / Grid Line** (rule, rule-faint, line): region rules and outlines, dashed dividers and chip borders, table and chart grid lines.
- **Tray Wood** (wood, wood-2, wood-text): the footer tray only.

### Named Rules
**The One Chalk Per Meaning Rule.** A quantity or model keeps its chalk on every page: Tmax is pink, Tmin is blue, rain is teal, suspect is orange, and each model has exactly one colour (`--color-m-*`). Never reuse a data chalk decoratively.

**The Closed Box Rule.** New colours are not added ad hoc; a new data role is aliased to an existing chalk in `@theme`.

## Typography

**Display Font:** Kalam (with Segoe Print, cursive)
**Body Font:** Atkinson Hyperlegible Next (with Atkinson Hyperlegible, system-ui, sans-serif)

**Character:** A lecturer's handwriting for what is written on the board (titles, region headings, nav, day names, definition terms), paired with a typeface built for legibility for anything a reader must read precisely. Weights are 400 and 700 for Kalam; 400, 500 and 700 for Atkinson.

### Hierarchy
- **Display** (Kalam 700, 34px mobile / 44px desktop, 1.25): the page title, once per page, with the yellow chalk underline.
- **Headline** (Kalam 700, 26px, 1.25): region headings, with a short static chalk mark beneath; an optional note follows in 15px sans, chalk-3.
- **Title** (Kalam 700, 23px; 19px for day badges; 18px for definition terms in yellow): day names and small hand labels.
- **Figure** (Atkinson 700, 34px for headline temperatures, 21px for secondary figures; tabular lining numerals): every number.
- **Body** (Atkinson 400, 16px, 1.5): reading text, capped at 68ch under titles, 75ch in definitions, 82ch for takeaways.
- **Label** (Atkinson 400, 14px; 15px for controls and tables, 13px for chart ticks): units, captions, table headers. Sentence case, no tracking, no uppercase.

### Named Rules
**The Hand Writes, The Sans Counts Rule.** Kalam never sets a number that is read as data; every figure, table cell, axis tick and tooltip is Atkinson with tabular numerals.

## Layout

A single centred board, max 1440px, with 18px side gutters on mobile and 40px from `md`. The shell is a three-row grid: board header (logo, nav, today's date at top-right, closed by a chalk rule), main, and the wooden tray footer.

Pages open with a page head (title left, mode chips right, wrapping on narrow screens), then regions. Region grids are fixed recipes: three columns (1 / 2 at md / 3 at xl), two columns (1 / 2 at md), and a main split (1.55fr : 1fr at xl). All use 48px column gaps and 40px row gaps. Each region starts 22px below its top chalk rule. Inside a region, dashed faint rules divide sub-blocks with about 14px above. Breakpoints are Tailwind defaults (md 768px, lg 1024px, xl 1280px).

## Elevation & Depth

The board is flat. Depth is conveyed by drawing, not lifting: chalk rules, chalk outlines and tonal steps from board to board-2 to board-3. Shadows exist only on things that genuinely float over the board, and only in third-party layers.

### Shadow Vocabulary
- **Floating note** (`box-shadow: 0 8px 24px rgb(0 0 0 / 0.45)`): Recharts tooltips.
- **Map popup** (`box-shadow: 0 6px 20px rgb(0 0 0 / 0.45)`): Leaflet popups.

### Named Rules
**The Nothing Lifts Off The Board Rule.** Regions, buttons and chips have no shadow; a box on the board is a chalk outline, not a raised card.

## Shapes

Hand-drawn imperfection, applied through geometry and the `#chalk` filter. Outlines use an uneven elliptical radius (`rounded.chalk`) so no box is perfectly regular; error tags use a lopsided small radius (`rounded.tag`). Selection rings are wobbly ellipses (radii around 46 to 58%) rotated -1.4deg; the best-value circle is a true ellipse rotated -3deg at 85% opacity. Lines are 1.5 to 2px; dashed lines mean "optional, inactive or not recorded". Chips are full pills with dashed borders.

## Components

### Buttons
- **Shape:** a chalk-drawn box (1.6px chalk-rule outline through `#chalk`, uneven radius), transparent fill.
- **Primary:** chalk text, 15px medium, 8px 16px padding, an optional 14px stroke icon.
- **Hover / Focus:** the outline and text turn yellow over a 6% yellow wash (160ms, ease-chalk `cubic-bezier(0.22, 1, 0.36, 1)`); focus is the global 2px yellow outline offset 3px. Disabled drops to 60% opacity with a progress cursor.

### Chips
- **Style:** pill with a 1.5px dashed faint-rule border, chalk-2 text, 15px medium.
- **State:** selected (`aria-pressed`) loses the dashed border and is circled in yellow chalk, text turns chalk. Used for mode, variable and model choices.

### Cards / Containers
- **Regions, not cards:** a region is a chalk rule along the top, 22px top padding, no background, no border box.
- **Notes:** an informational callout is a dashed chalk outline (20px 18px padding) with an inline icon; a green dashed outline marks a positive control.

### Inputs / Fields
- **Inline select:** written on a dashed 1.5px chalk-3 baseline, transparent, bold 15px chalk text.
- **Native controls** take yellow `accent-color` and caret; the date picker icon is inverted to chalk.

### Navigation
- Kalam 18px (20px from md) with 17px stroke icons at 80% opacity. Inactive chalk-2, hover chalk; the active route is circled in yellow chalk. A short vertical chalk tick and a small "Team tools" label separate the placeholder Review Tool. Today's date sits top-right in Kalam chalk-2.

### Day Column (signature)
One forecast day as a ruled column: Kalam day name and a yellow "Day n" with its own chalk underline; a weather icon (rain teal, sun yellow) beside max/min in 34px pink/blue figures; rainfall and a hatched teal probability bar under a dashed divider; observed values with error tags (green check within 1.5 °C, salmon cross beyond, dashed chalk-3 when not recorded). Past days strike the badge through in salmon.

### Data Table
15px rows with 10px 12px cells, header in chalk-3 14px over a 1.5px rule, faint row lines, tabular numerals. The best value per column is bold green and circled in green chalk.

### Charts
Recharts with chalk-2 13px ticks, dotted faint grid, crisp 2.5px lines with 3px dots; forecasts are dashed (6 4) with hollow board-filled dots; bars use `url(#hatch-<role>)` chalk hatching with a crisp stroke; suspect register readings are hollow orange points; missing values are gaps (`connectNulls={false}`). The Leaflet map is grayscale-inverted and tinted to sit on the slate.

### Chalk Tray (signature)
The footer is a wooden tray drawn with SVG turbulence grain, a dusted ledge and four chalk sticks (white, yellow, pink, blue) on md and up; footer text is wood-text 14px.

## Do's and Don'ts

### Do:
- **Do** separate content with chalk rules along the top of a region; draw an outline only for notes and controls.
- **Do** route every hand-drawn stroke through `filter: url(#chalk)`, and keep it off numbers, chart lines and points.
- **Do** fill bars with the matching `#hatch-*` pattern and a crisp stroke of the same chalk.
- **Do** show a chosen option by circling it in yellow chalk, and the best figure in a column by circling it in green.
- **Do** keep each quantity and model in its fixed chalk across every page.
- **Do** leave missing values as gaps or a dash with a "not recorded" title; never draw them as zero.
- **Do** honour `prefers-reduced-motion`: the title underline and skeleton shimmer stop.

### Don't:
- **Don't** add a light theme or a theme toggle; the board is the only surface.
- **Don't** wrap regions in filled, shadowed cards.
- **Don't** apply the chalk filter or hand font to data values, axis ticks or tooltips.
- **Don't** add motion beyond the page title's underline drawing in (900ms, 150ms delay).
- **Don't** introduce colours outside the `@theme` palette.
- **Don't** strike through suspect points in dense charts; mark them hollow orange.
