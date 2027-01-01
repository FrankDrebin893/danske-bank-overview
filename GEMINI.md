# GEMINI.md

This file provides guidance to Gemini / AI coding agents when working with this repository.

## What this is

A local, single-user tool that holds salary up against spending from Danske Bank CSV exports and answers "am I meeting my monthly savings target on average?", where everything not spent counts as set aside. Spending is sorted by nothing but the categories the postings have in the bank's own app: there is no budget, no text rules and nothing is edited in the app. Python standard library only, vanilla JS UI with no build step. `PRODUCT.md` holds the product constraints and is binding: data never leaves the machine (no external scripts, fonts or services), Danish UI and number formats, desktop browser only.

The user's real bank statements (`data/`) and personal `config/overview.json` live outside the repo in `%APPDATA%\Hojte\DanskeBankOverview` on Windows (`DANSKE_BANK_OVERVIEW_HOME` or `--data-dir` to override). Legacy in-repo `data/` and `config/overview.json` are gitignored. Never copy real statement contents into examples, fixtures, commits or anything shared; tests build synthetic ledgers instead (`tests/helpers.py`).

## Commands

```
python app.py                    # serve on http://127.0.0.1:8765 (--port N to change)
python -m unittest               # all tests
python -m unittest tests.test_statement
python -m unittest tests.test_overview.OverviewTest.test_every_period_reconciles
```

There is no linter, formatter or dependency file. Lines run to about 120 characters.

`RealOverviewTest` in `tests/test_overview.py` resolves the active workspace via `default_workspace_dir()` and checks whatever exports are present (skipping when none are found). It asserts that the balance is continuous and every month reconciles.

## Architecture

One pipeline, rebuilt from the files on every request (nothing is cached or stored in a database):

```
data/*.csv ─ statement.py ─► Transaction[]
config/overview.json ─ overview.py ─► Entry[] (kind + line), Period[] (calendar months), report dicts
                       service.py (Workspace.state) ─► one JSON blob
                       server.py ─► GET /api/state, static web/
```

`Workspace` in `service.py` is the only place that touches the filesystem layout. The UI (`web/app.js`) fetches `/api/state` once and renders both views (or the first-run setup screen when `configured` is false) from that blob. Only `POST /api/setup` (creates `config/overview.json`) and `POST /api/upload` (validates and stores a CSV in `data/`) mutate workspace files; all other writes answer 404.

### Things that are not obvious from one file

- **Money is integer øre internally** (`Transaction.amount`, `balance`). Conversion to kroner floats happens only in `overview.py` and `service.py` on the way out; the target in `config/overview.json` is in kroner and goes through `config.to_ore`.
- **The CSV is not parsed with the `csv` module.** Card payments end their text field in a backslash (`"Just Eat.dk\ \Copenhagen\"`), which `csv` reads as an escaped quote. `statement.split_line` splits on `";"` by hand. Files are cp1252 (UTF-8 is tried first). Only rows with status `Udført` are kept; the others have no balance.
- **Every `*.csv` at the top level of `data/` is read**, whatever it is called. One that is not a Danske Bank export is left out and named in a warning on the page.
- **Transaction ids are a hash of date, raw text, amount and balance.** The running balance is what makes identical purchases distinct and lets overlapping exports dedupe. The bank's category is not part of the id, and where exports overlap the newest file (by modification time) supplies the transaction (`statement.merge`), so a category changed in the bank's app takes effect on the next export even while older files stay in `data/`.
- **Five kinds:** `salary`, `savings`, `extra`, `excluded`, `spend`. `config/overview.json` lists rules on `bank_category`, `bank_subcategory` and `sign` that name the first four (first match wins); `excluded` is the bank's "Udeladt". Everything no rule names is `spend` under the line id `"<Kategori> / <Underkategori>"`, money back included, so a refund lowers spending and can make a line negative.
- **Months are calendar months** (`overview.calendar_months`): the salary paid in a month is held against that month's spending. `has_salary` says whether one was paid in it, and the last month in the export is `open` (in progress) until salary has been paid in it.
- **Spending is cash, in the month it is paid.** Nothing is spread across months and there is no separate one-off group. `reconciles` checks `balance_start + salary + extra + excluded − savings_moved − spend == balance_end` in exact øre. Keep that identity intact when changing the report.
- **What is not spent is saved.** `saved` is salary − `spend`, and it is the figure the month, the year's sum, the chart and the ledger end in. `target` is the flat `savings_target`. `savings_moved`, `extra` and `excluded` are outside it: they show under "Ikke medregnet" in the month and take part in the reconciliation only.
- **The category tree is built once across the whole file** (`overview.category_tree`, biggest spending first) and every period carries all of it, zeros included. That is what lets the year grid index `p.groups[g].lines[l]` and keeps line numbers stable from month to month.
- **A category's colour belongs to its name, not its rank.** `category_colors` in `config/overview.json` lists up to six bank categories; position in the list is the colour slot (`--cat-1..6` in `web/style.css`), carried as `color` on every group. Everything else shares `--cat-other`. The six hues were run through the dataviz validator in that order (colour-blind separation between neighbours in a stack), which is why stacks are drawn in slot order (`spendParts`) and why adding or reordering a hue means validating again. They are identity only: green and red stay with reached and under target, and text never takes a category colour. In the sheets a coloured category is a tinted block: its own line carries `tr.cathead` and its wash (`--cat-N-wash`), the lines under it `tr.tinted cN` with a fainter mix of the same (deeper on `tr.alt`), and its icon (`CATEGORY_ICONS` by category name, drawn through `icon()`, fallback `tag`) takes `--cat-N-deep`, which passes 4.5:1 on the wash. The band column keeps its own tint through all of it. The section tint is written with `:where()` so the stripe and hover rules still win; keep it that way. The last part of a stack or strip, "Andre kategorier", is the month's spending minus the coloured parts, so the parts always sum to `spend`; a part that is money back has no height.
- **Sign convention in reports:** spending and savings moved are positive numbers (money out); `extra` and `excluded` are signed as on the account.
- **Server guards:** it binds to 127.0.0.1 and rejects requests whose `Host`/`Origin` are not the local address, so other sites open in the browser cannot read the figures. The handler is HTTP/1.1 with `Content-Length` on every response; keep that when adding endpoints. A refused write closes the connection, since its body is left unread.
- **UI rendering:** `web/app.js` builds DOM with the `h()` helper and never uses `innerHTML`, since bank text is untrusted. Views are plain functions returning nodes; `render()` rebuilds the whole view.
- **The address is the router.** View, month and year live in the hash (`#year/2026`, `#month/2026-09`); anything else falls back to the year. Change view state through `go({...})`, never by assigning `ui.view`/`ui.period` and calling `render()`; `go` writes the hash and the `hashchange` handler renders, which is what makes Back, Forward and reload work. There are no tabs: the app name links to the year, the year opens a month through the chart and the ledger, and the month has "Hele <år>".
- **Focus survives re-renders through `data-fk`.** Because `render()` replaces the DOM, any control whose click re-renders needs a stable `data-fk` key; `render()` refocuses the element with the same key, else the nearest ancestor's `data-fk-home`, else the page heading. Set `ui.focus` before rendering to send focus somewhere specific.
- **Open rows and the reconciliation toggle are kept in `sessionStorage`** (`remember()`/`recall()`), so a reload does not lose them. Open-row keys are `m:<line id>` and `k:<kind>` in the month, `y:<year>:<line id>` in the year. Load failures go to the `#alerts` banner via `showProblem()`. Chart colours come from CSS custom properties in `web/style.css`.
- **The look is a payslip (`DESIGN.md`, `web/style.css`), light only.** No cards, no radius on structure, no dark theme. Every view is a white sheet: tables carry `.sheet` (or `.grid` for the year's categories), column heads sit between a heavy and a light ink rule, lines have no rules of their own, a single rule goes above a total (`tr.total`) and a double rule under the result (`tr.result`). The column that holds what actually happened carries `.band` on every cell, header included, so the tint runs unbroken; give a row all its cells rather than a `colspan` when the band should pass through it. The result is always band-tinted and boxed in 2px ink (`.term.net`, `tr.result td.band`); nothing else on a page is boxed. Every second line under a category, and every second month in the ledger, carries `tr.alt` (set in JS, counted afresh per category so an opened line does not shift it): a `--stripe` tint with `--band-stripe` where it crosses the band. Sections are `section.block` with an `h3`, not containers with borders. Postings unfold inside the sheet with their amounts under the band column; only the line just opened plays the unfold (`ui.unfolded`).
- **The year view counts finished months only** (`finishedIn`: not open, and with a salary). A month in progress, or one without a salary, is named under the sum and left out of the average, the chart, the ledger and the category grid. The year's sum is written per month, because the average is the question.
- **Line numbers** come from `groupNo()`/`lineNo()` (the category in hundreds, its subcategories counted from one) and must be the same for a line in the month and the year.
- **Visual conventions:** four text sizes only (`--text-small` 12, `--text` 14, `--text-title` 22, `--text-figure` 40 for the sum) and two weights (400, 600); spacing from `--space-1..6`. The face is Bahnschrift, the DIN that ships with Windows, because nothing may be downloaded. `--muted` and `--control` pass contrast on both the white sheet and the band (4.5:1 text, 3:1 control borders), so use them rather than new greys. `--accent` (green) is for focus and what was kept; `--critical` (red) only for a month under its target or one that does not reconcile. Icons are drawn through `icon(name)` from the `ICONS` paths, not typed as symbols. What was set aside against the target goes through `gain()` and `delta()`. Visually hidden text uses `.sr`, which is absolutely positioned: any scrolling container holding it must be `position: relative` (`.scroll`), or the page grows sideways.

### Domain terms (Danish, used in UI and config)

sat til side (salary minus spending), mål (the monthly savings target), overført til opsparing (net transfers to savings/investment accounts; not counted as saving), ekstra indtægter (gifts, interest, one-off money in), udeladt (marked as left out in the bank's app; neither income nor spending).
