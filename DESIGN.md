---
name: DanskeBankOverview
description: The month as a payslip. Numbered lines in fixed columns that add up, in sight, to one boxed figure.
colors:
  accent: "#0b6b4f"
  accent-deep: "#084f3a"
  accent-wash: "#e3efeb"
  critical: "#b3261e"
  paper: "#ffffff"
  band: "#e6ecf1"
  band-deep: "#dce4eb"
  wash: "#f2f5f7"
  ink: "#15181c"
  ink-2: "#454f5a"
  muted: "#5a6672"
  rule: "#c5ced6"
  control: "#76828e"
  meter: "#6b7f91"
typography:
  display:
    fontFamily: "Bahnschrift, 'DIN Alternate', 'Segoe UI Variable Text', system-ui, sans-serif"
    fontSize: "40px"
    fontWeight: 600
    lineHeight: 1.2
    letterSpacing: "-0.01em"
  headline:
    fontFamily: "Bahnschrift, 'DIN Alternate', 'Segoe UI Variable Text', system-ui, sans-serif"
    fontSize: "22px"
    fontWeight: 600
    lineHeight: 1.2
  title:
    fontFamily: "Bahnschrift, 'DIN Alternate', 'Segoe UI Variable Text', system-ui, sans-serif"
    fontSize: "14px"
    fontWeight: 600
    lineHeight: 1.45
  body:
    fontFamily: "Bahnschrift, 'DIN Alternate', 'Segoe UI Variable Text', system-ui, sans-serif"
    fontSize: "14px"
    fontWeight: 400
    lineHeight: 1.45
  label:
    fontFamily: "Bahnschrift, 'DIN Alternate', 'Segoe UI Variable Text', system-ui, sans-serif"
    fontSize: "12px"
    fontWeight: 400
    lineHeight: 1.45
rounded:
  none: "0"
  control: "2px"
spacing:
  space-1: "4px"
  space-2: "8px"
  space-3: "12px"
  space-4: "16px"
  space-5: "24px"
  space-6: "40px"
components:
  button:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.ink}"
    typography: "{typography.body}"
    rounded: "{rounded.control}"
    padding: "5px 9px"
  button-hover:
    backgroundColor: "{colors.wash}"
  button-active:
    backgroundColor: "{colors.band}"
  button-primary:
    backgroundColor: "{colors.accent}"
    textColor: "{colors.paper}"
    typography: "{typography.title}"
    rounded: "{rounded.control}"
    padding: "5px 9px"
  button-primary-hover:
    backgroundColor: "{colors.accent-deep}"
  button-primary-disabled:
    backgroundColor: "{colors.band}"
    textColor: "{colors.muted}"
  button-ghost:
    backgroundColor: "transparent"
    textColor: "{colors.ink}"
    rounded: "{rounded.control}"
    padding: "5px 9px"
  button-ghost-hover:
    backgroundColor: "{colors.wash}"
  button-link:
    backgroundColor: "transparent"
    textColor: "{colors.ink}"
    typography: "{typography.body}"
    padding: "4px 0"
  field:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.ink}"
    typography: "{typography.body}"
    rounded: "{rounded.control}"
    padding: "5px 9px"
  tab:
    backgroundColor: "transparent"
    textColor: "{colors.ink-2}"
    typography: "{typography.body}"
    rounded: "{rounded.none}"
    padding: "0 14px"
    height: "46px"
  tab-hover:
    backgroundColor: "{colors.wash}"
    textColor: "{colors.ink}"
  tab-current:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.paper}"
    typography: "{typography.title}"
  tag:
    backgroundColor: "transparent"
    textColor: "{colors.ink-2}"
    typography: "{typography.label}"
    rounded: "{rounded.none}"
    padding: "0 6px"
  column-head:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.ink-2}"
    typography: "{typography.label}"
    padding: "7px 10px 6px"
  band-cell:
    backgroundColor: "{colors.band}"
    textColor: "{colors.ink}"
    padding: "4px 10px"
    width: "108px"
  band-cell-row-hover:
    backgroundColor: "{colors.band-deep}"
  result-cell:
    backgroundColor: "{colors.band}"
    textColor: "{colors.ink}"
    typography: "{typography.display}"
    rounded: "{rounded.none}"
    padding: "12px 16px 16px"
  postings:
    backgroundColor: "{colors.wash}"
    textColor: "{colors.ink}"
    padding: "6px 10px"
  notice:
    backgroundColor: "{colors.accent-wash}"
    textColor: "{colors.ink}"
    rounded: "{rounded.none}"
    padding: "8px 10px"
  warning:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.ink}"
    rounded: "{rounded.none}"
    padding: "12px 16px"
  tooltip:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.paper}"
    typography: "{typography.label}"
    rounded: "{rounded.none}"
    padding: "8px 10px"
---

# Design System: DanskeBankOverview

## Overview

> **Scope.** The app is two read-only views, the year and the month, sorted by the bank's own categories. The budget editor, per-line budgets, meters, tabs and the notice strip described in earlier versions are gone; where a passage below still speaks of a budget line or a budget target, read it as a category line and the monthly savings target.

**Creative North Star: "The Payslip"**

The month is a payslip: the Danish lønseddel and Skat's årsopgørelse, built as a working tool rather than dressed up as paper. Every view is a white sheet of numbered lines in fixed columns, and the lines add up, in sight, to one figure that is boxed. Trust comes from the arithmetic being visible: a sum read left to right at the top, the same sum proved line by line beneath it, and a reconciliation that can be opened and checked against the bank's own balance.

The structure is drawn with ink rules and nothing else. There are no cards, no rounded panels and no surfaces stacked on surfaces. A heavy rule opens a table, a light rule closes its column heads, a single rule sits above a total and a double rule under the result. One pale steel band runs down the single column that holds what actually happened, so the eye can travel that column from the first line to the boxed result without reading a head. Colour is nearly absent: bank green for what was kept and the action that commits a choice, red for the few things that need acting on.

It is dense, quiet and light only. Text is one DIN face in four sizes and two weights with tabular figures, in Danish, with Danish number formats. It is built for a desktop browser; narrow screens drop columns so the sheet still reads, but they are not a design target.

**Key Characteristics:**
- White sheet, ink rules, no cards and no radius on structure.
- One tinted band per table, down the column of what actually happened.
- The result is always band-tinted and framed in 2px ink.
- One DIN face, four sizes (12, 14, 22, 40), two weights (400, 600), tabular lining figures.
- Bank green for what was kept and the primary action; red only for what needs acting on.
- Budget lines are numbered like a payslip (groups in hundreds, lines counted from one) and keep the same number in every view.
- State changes only: 140ms ease-out, and one authored moment when a line's postings unfold.

## Colors

A white sheet, ink in three strengths, one cool steel tint for the column of fact, and two signal colours used sparingly.

### Primary
- **Bank Green** (`accent`, #0b6b4f): the primary action (Gem, Gem budget), the "sat til side" chart series, good verdicts and their check mark, the focus ring, the caret and the unsaved marker on the Budget tab. In the stylesheet it is also reachable as `--good-text`, `--series` and `--focus`; all four are this one colour.
- **Bank Green, Pressed** (`accent-deep`, #084f3a): hover and active state of the primary button only.

### Secondary
- **Overrun Red** (`critical`, #b3261e): deviations worth acting on, the overrun segment of a meter, the frame and icon of a failed reconciliation and of a warning, invalid field borders and save errors. Also reachable as `--bad-text`.

### Neutral
- **Sheet White** (`paper`, #ffffff): the page, every field and button at rest, text on ink and on green.
- **Column Band Steel** (`band`, #e6ecf1): the band column in every table, the fill of the result, a pressed button, and the blank face of a primary button that has nothing to save yet.
- **Band, Hovered** (`band-deep`, #dce4eb): the band cell of a line that can be opened, while its row is hovered.
- **Posting Wash** (`wash`, #f2f5f7): unfolded postings under an opened line, and hover on buttons, tabs, rows and chart columns.
- **Form Ink** (`ink`, #15181c): text, the heavy and light rules, the current tab, the tooltip, the result frame.
- **Secondary Ink** (`ink-2`, #454f5a): column heads, ranges, explanations, quiet deviations, the meter's tick and the dashed budget target.
- **Line-number Grey** (`muted`, #5a6672): line numbers, operators in the sum, posting counts, axis labels, idle lines. 5.9:1 on the sheet and 4.9:1 on the band.
- **Hairline** (`rule`, #c5ced6): the rule between groups, between postings and between cells of the sum, and chart gridlines. Never text.
- **Field Outline** (`control`, #76828e): the 1px border of buttons, fields and tags (3.9:1 on the sheet), and the link underline.
- **Meter Steel** (`meter`, #6b7f91): the fill of a budget meter, and a year-chart bar for a month that fell short of its budget target.

### Named Rules
**The Band Rule.** Each table has exactly one band column, and it is the column of what actually happened: Faktisk, Sat til side, Gns., Brugt i snit. It runs unbroken from the column head to the last row and parts only where an opened line's postings unfold. The result is filled with the same tint.

**The Green Is Kept Rule.** Bank green means money kept or the act that commits a choice. It is never used to decorate, to mark a section or to colour a neutral figure.

**The Red Needs Acting On Rule.** Red appears only where something needs acting on: an overrun above both 50 kr. and 10 % of the line, a closed month's result on the wrong side of its target, a reconciliation that fails, a save that fails or a field that is invalid. Small deviations and everything under budget stay in secondary ink.

## Typography

**Display Font:** Bahnschrift (with DIN Alternate, Segoe UI Variable Text, system-ui)
**Body Font:** the same face

**Character:** DIN is the face of forms and number plates: narrow, even and built for figures. One family carries everything, so hierarchy comes from weight, rules and position rather than from a second typeface. It is read from the machine, never loaded from outside it.

### Hierarchy
- **Display** (600, 40px, 1.2, -0.01em): the terms of the month's sum and of the year's, nothing else. Operators in the same row are 40px at weight 400 in line-number grey; the unit "kr." after the result drops to 14px. 32px below 720px. The year's sum, a digit longer, stacks below 960px.
- **Headline** (600, 22px, 1.2): the view's title (the month, Året, Budget) and the result figure in the budget totals.
- **Title** (600, 14px, 1.45): section headings above a table, the product name, group lines, totals, the result line, cell captions in the sum, the current tab, the primary button.
- **Body** (400, 14px, 1.45): lines, amounts, controls, explanations. Running text is held to 75ch.
- **Label** (400, 12px, 1.45): column heads, line numbers, posting counts, dates and bank categories beside a posting, tags, axis labels, legend, tooltip.

### Named Rules
**The Four Sizes Rule.** 12, 14, 22 and 40px, at 400 or 600. No fifth size, no third weight, no uppercase and no letter-spacing other than the -0.01em on the 40px figure. A column head is a small sentence-case word between two rules, not a tracked caption.

**The Tabular Figures Rule.** All text is set with tabular lining figures, and every amount is right-aligned and never wraps. Numbers use Danish formats (13.325 and 236,14 kr.), a true minus sign, and a plus sign on overruns.

## Layout

One centred column, 1180px at most, with a 20px gutter (12px below 860px). The top bar is sticky, 48px tall, and ends in a 2px ink rule; the current view stands on that rule as a filled ink tab. Within a view, blocks are 24px apart and each titled section starts 40px below the last, with its heading 8px above its table. Spacing comes from the six-step scale (4, 8, 12, 16, 24, 40px); table cells sit on their own tighter metric of 10px horizontal padding with 4px vertical on a line and 7 to 8px on a total or result.

The sheet's columns are fixed stops, shared by every table that shows the same thing: 44px for the line number, a 32px inset where the opening chevron sits before the name, 108px for each amount column and 148px for the meter. Postings under an opened line are set in by number plus inset (76px) and keep the amount tab stop, so they add up under the band column they belong to. The year view is the year's sum, the chart, a ledger on the sheet's own stops with one line per finished month, and a category grid on a fixed layout (240px first column, 122px last, one column per finished month). A line in the grid opens like a line in the month: its postings unfold under its name, one stretch per budget month. The budget editor is the sheet with fields in it beside a 300px totals panel that stays in view.

The month view reads top to bottom as one argument: title and payday range with the month stepper at the right; the sum in ruled cells ending in the boxed result; the reconciliation line; then the sheet, which ends in the same boxed figure.

Responsive behaviour is subtraction. From 1101px up, column heads stay in view under the top bar. Below 1000px the totals panel goes under the budget. Below 860px the top bar wraps and the meter column goes. Below 720px the sum stacks one term to a ruled row, the figure drops to 32px and the line-number column goes, so all three amounts stay on the screen. Wide tables scroll sideways inside their own container below 1101px.

### Named Rules
**The Tab Stop Rule.** Amount columns are 108px in every sheet and a budget line carries the same number in the month, the year and the budget. A new table joins the existing stops instead of choosing its own.

## Elevation & Depth

Flat. The sheet has one surface and depth is never used to group or rank anything: structure is ruled, fact is tinted, state is a change of fill. Sticky layers (the top bar and, on wide screens, the column heads) sit opaque over the scrolling sheet with a rule under them, not a shadow.

### Shadow Vocabulary
- **Tooltip lift** (`box-shadow: 0 4px 12px rgba(21, 24, 28, 0.2)`): the hover tooltip on meters and chart columns, the only element that floats over the sheet. It is an ink slab with paper text; the shadow belongs to it alone.

### Named Rules
**The Ruled Not Raised Rule.** Nothing on the sheet is lifted. If something needs separating, it gets a rule or a tint; if it needs emphasis, it gets weight or the result frame.

## Shapes

Square. Structure has no radius at all: tables, the sum, the result frame, tabs, tags, notices, warnings, the tooltip and the joined month stepper are all cut at right angles. Only free-standing controls (buttons, selects, text and number fields) carry a 2px radius, just enough to read as something to press on a ruled page.

Lines are the form language, and each weight has one job:

- **2px ink** opens: under the top bar, above column heads, above the sum, and as the frame of the result.
- **1px ink** closes: under column heads, above a total, under the sum, and as the zero line of the chart.
- **3px double ink** goes under the result and under the last line of the reconciliation proof.
- **1px hairline** separates without summing: between groups, between postings, between cells of the sum, and as chart gridlines.
- **2px dashed secondary ink** is the budget target across the chart.

Icons are one drawn family on a 16px grid with a round 1.75px stroke in the current text colour (12px for the small variant): check, alert, chevron, left, right, close, up, down, plus, arrow. The select's own arrow is drawn in the same stroke.

### Named Rules
**The Rule Weights Rule.** A heavy rule opens, a light rule closes, a single rule goes above a total and a double rule under the result. Lines inside a group carry no rules of their own.

**The Result Frame Rule.** A 2px frame closes around only two things: the figure a view ends in (ink, with the band tint) and an alarm (red, unfilled). Sections are separated by rules and space, never by a frame.

## Components

### Buttons
Plain form controls: outlined, quiet, and green only when they commit something.
- **Shape:** barely eased corners (2px), 1px field-outline border, 5px 9px padding, body text.
- **Default:** paper fill, ink text. Hover turns the fill to wash and the border to ink; pressed is the band tint; disabled is 45 % opacity.
- **Primary:** bank green fill and border, paper text at 600. Hover and pressed go to the pressed green. Disabled it is not a faded green: it becomes a blank band-tinted field with line-number grey text at full opacity, until there is something to save.
- **Ghost:** no border and no fill, for the icon-only remove action and "Tilføj linje"; hover gives the wash fill. An icon sits 6px before its label.
- **Link:** no border, ink text with a 1px field-outline underline 3px below; on hover the underline takes the text colour. Used for secondary actions inside prose and rows (Fortryd, Vis afstemning, Luk).
- **Focus:** every control gets a 2px bank green outline at 2px offset. Transitions are 140ms ease-out on fill and border.

### Tags and markers
- **Tag:** a 12px sentence-case note in secondary ink inside a 1px field-outline box, 0 6px padding, square. States a fact about a line ("i gang", "ingen løn i perioden"), never a status colour.

### Inputs / Fields
- **Style:** paper fill, 1px field-outline border, 2px radius, 5px 9px padding. Selects draw their arrow in the icon stroke at the right. Number fields are right-aligned.
- **Hover / Focus:** border goes to ink on hover; focus is the 2px green outline.
- **Invalid:** border and outline both turn overrun red.
- **Stepper:** previous, a month select and next joined into one control: no radius, borders overlapping by 1px, 8px padding on the arrow buttons.

### Navigation
The top bar is the product name (14px/600), which leads to the year. There are no tabs: the year opens a month through its chart and its ledger, and a month leads back through "Hele <år>".

### The sum
The month's result as one sum read left to right across ruled cells, between a 2px ink rule above and a 1px ink rule below: løn, minus forbrug, minus engangsudgifter when there are any, equals sat til side. Each cell has a 14px/600 caption, the figure at 40px/600 and optional 12px notes beneath; cells are divided by hairlines. From the second cell on, the operator (minus, equals) stands before the figure at 40px/400 in line-number grey. The last cell is the result: band-tinted, framed in 2px ink, overlapping the rules above and below so the frame reads as part of them.

### The sheet
The table every view is built from.
- **Column heads:** 12px secondary ink between a 2px and a 1px ink rule; amount heads right-aligned; the band column's head is tinted too.
- **Lines:** no rules, 4px 10px cells, the number at 12px in line-number grey. A line that can be opened shows a chevron in the inset before its name and its posting count after it in parentheses; the row hovers to wash (band-deep in the band cell) and the chevron turns 90 degrees when open.
- **Group lines:** 600, with a hairline above and 10px of air; the first group has no hairline.
- **Total:** 600 with a 1px ink rule above. **Result:** 600 with a 1px ink rule above and a 3px double rule below, its band cell framed in 2px ink.
- **Idle lines** (nothing budgeted, nothing spent) drop to line-number grey at 400. Rows outside the sum follow after 24px of air under a 12px note.
- **Deviation:** a signed number in secondary ink at 400. It turns 600 and red only for an overrun worth acting on, and 600 and green or red only on the rows that give the verdict on the whole month.

### Postings
The signature interaction: a numbered line opens in place and its postings unfold inside the sheet, the band parting around them. They sit on the wash tint, set in under the line's name, with hairlines between rows, 6px 10px cells and their amounts on the sheet's own tab stop. They arrive with the one authored motion: a 140ms top-down reveal (clip-path with opacity from 0.4, cubic-bezier(0.16, 1, 0.3, 1)). Postings are read only; one that no rule recognises carries the bank's own category beside it, at 12px in line-number grey.

### Reconciliation
Directly under the sum: a check icon in bank green with "Stemmer med kontoudtoget" at 600, then the balance, how many postings have no category, and a link that opens the proof. The proof is a small left-aligned table with operators in line-number grey, its amounts in a band column, a 1px ink rule above the computed balance and a 3px double rule under the last line. When it fails, the whole block is framed in 2px red with 16px padding, the alert icon turns red and the explanation moves up to full ink.

### Warning
- **Warning:** a 2px red frame with a red alert icon, ink text, the technical detail in secondary ink and one action at the end. It sits above the view, outside it, so unsaved choices stay on screen.

### Category colours
Six bank categories carry a colour of their own, by name: blue `#2a78d6`, orange `#eb6834`, teal `#17a3a3`, yellow `#eda100`, magenta `#c2408f`, violet `#4a3aa7`, in that fixed order; every other category shares meter steel. They mark identity only. In the sheet and the grid a category is a tinted block: an icon in the colour's dark shade in the chevron's place, the category's own line washed at 14 % of the colour, and its lines a fainter mix that deepens on every second line, while the band column keeps its own tint. In the charts they are fills with a 10px square in the legend: the stacked columns of "Forbrug pr. måned" in the year, and the one-line strip "Forbruget fordelt på kategorier" in the month. Segments are square with a 2px paper gap. Text stays ink beside its square. Bank green and overrun red are never used for a category.

### Year chart
One bar per finished month on a 230px plot, bank green for a month that reached its budget target and meter steel for one that fell short, at most 22px wide, hairline gridlines with an ink zero line, 12px axis labels in line-number grey and a 2px dashed line for the budget target. A month still in progress is not drawn; the year's header names it instead. A column hovers to wash and shows the tooltip: an ink slab, 12px paper text, title at 600, label and value rows with a square 8px colour key.

## Do's and Don'ts

### Do:
- **Do** build every new table on the sheet: column heads between a 2px and a 1px ink rule, a single rule above a total, a 3px double rule under the result.
- **Do** give each table one band column for what actually happened, and frame the figure the view ends in with 2px ink on the band tint.
- **Do** take colours from the existing tokens. `muted` is the lightest text allowed (5.9:1 on the sheet, 4.9:1 on the band) and `control` the lightest outline (3.9:1).
- **Do** keep amounts right-aligned in tabular figures on the 108px stops, in Danish formats with a true minus sign.
- **Do** number budget lines the payslip way and keep a line's number the same in every view.
- **Do** keep deviations quiet in secondary ink, and let them turn red only above both 50 kr. and 10 %.
- **Do** draw icons from the one stroke family (16px grid, round 1.75px stroke, current colour).
- **Do** limit motion to 140ms ease-out on state changes, and switch all of it off under reduced motion.
- **Do** keep text to 75ch where it runs as sentences.

### Don't:
- **Don't** put content in cards, rounded panels or tinted boxes; sections are separated by rules and space.
- **Don't** add radius to structure. Only buttons and fields are eased, by 2px.
- **Don't** add a second band column to a table, or use the band tint as a general background.
- **Don't** use green for decoration or red for anything that does not need acting on.
- **Don't** add a fifth text size, a third weight, uppercase or tracked captions.
- **Don't** load a font, script or image from outside the machine.
- **Don't** add a dark theme; the sheet is light only by decision.
- **Don't** add shadows to anything on the sheet; the tooltip's is the only one.
- **Don't** replace the visible sum with a lone hero number, or the meter with a progress bar on every line: a line that is on its budget draws nothing.
