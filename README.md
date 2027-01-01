# DanskeBankOverview

A lightweight, **local-only personal budget and savings tracker for Danske Bank CSV exports**.

DanskeBankOverview holds your monthly salary up against your actual spending using nothing but the categories already assigned in the Danske Bank app — no duplicate categorization, no database, no external services, and no dependencies beyond the Python standard library.

> **Note:** The web interface is in Danish and formatted for Danske Bank's CSV export format. All screenshots below use **synthetic sample data**.

## Screenshots

### Year overview (`#year/2026`)
Average salary vs. spending against your monthly savings target, plus a month-by-month chart of what was set aside.

![Year overview](docs/year-view.png)

### Spending breakdown & monthly ledger
Stacked monthly spending by bank category and a ledger comparing each month against your target.

![Spending breakdown and monthly ledger](docs/year-ledger.png)

### Month view (`#month/2026-12`)
A single calendar month with balance reconciliation, category breakdown strip, averages for the year, and expandable drill-down to the underlying transactions.

![Month view](docs/month-view.png)

## Why it works this way

- **The bank's app is the single source of truth.** Categorize postings in Danske Bank's app (and mark anything that shouldn't count as **Udeladt**). There are no text rules or editing screens to maintain in DanskeBankOverview.
- **Not spent = saved.** What you set aside is simply `salary − spending`, regardless of which account the money sits in. Transfers to/from savings and investment accounts are shown separately so moving money between your own accounts never skews the number.
- **Reconciled to the running balance.** Every calendar month is checked against the account's starting and ending balance in exact øre:
  `balance_start + salary + extra + excluded − savings_moved − spend == balance_end`
- **Private by design.** Runs strictly on `127.0.0.1` with zero external scripts, fonts, analytics, or network calls. Your statements and config are stored in your OS app-data folder (`%APPDATA%\Hojte\DanskeBankOverview` on Windows), completely outside the git repository.

## Quick start

Requires **Python 3.10+**. No third-party packages or build step needed.

```bash
python app.py
```

Open `http://127.0.0.1:8765` in a desktop browser.

- **First run:** If no `config/overview.json` exists yet, DanskeBankOverview shows a setup screen asking for your monthly savings goal (and lets you upload your first Danske Bank CSV right away).
- **CLI flags:** `--port N` changes the port; `--data-dir PATH` (or the `DANSKE_BANK_OVERVIEW_HOME` env var) overrides where `data/` and `config/` are stored.

## Where your data lives

By default, DanskeBankOverview stores your personal files outside the repository:
- **Windows:** `%APPDATA%\Hojte\DanskeBankOverview`
- **macOS:** `~/Library/Application Support/Hojte/DanskeBankOverview`
- **Linux:** `~/.local/share/hojte/danske-bank-overview` (or `$XDG_DATA_HOME/hojte/danske-bank-overview`)

*(For backwards compatibility, if `config/overview.json` or `data/*.csv` already exist in the repository folder, DanskeBankOverview keeps using them automatically.)*

## Monthly workflow

1. Categorize your transactions in the **Danske Bank** app, marking reimbursements/pass-throughs as **Udeladt** if they shouldn't count as income or spending.
2. Export your account statement as CSV.
3. Click **Importer CSV** in the top bar (or copy the file into your workspace's `data/` folder).
   - You can keep older exports. Overlapping exports are deduplicated automatically using each transaction's date, raw text, amount, and running balance.
   - Where files overlap, the **newest file (by modification time) wins**, so recategorizing a transaction in Danske Bank's app and re-exporting automatically updates it.
4. The page reloads automatically with your updated figures.

## How numbers are calculated

- **Calendar months:** Each month holds the salary paid in that calendar month against that month's spending. The latest month in the export is marked open (in progress) until a salary arrives and is excluded from the yearly average until then.
- **Spending:** Cash basis, in the month paid. Refunds/returns reduce spending in their category.
- **Savings transfers:** Transfers to and from savings/investment accounts (configured via rules) are excluded from `saved` and shown under *Ikke medregnet*.
- **Extra income:** Gifts, interest, and other one-off inflows are shown separately under *Ekstra indtægter* and do not inflate what was set aside from salary.
- **Excluded (`Udeladt`):** Neither income nor spending; included only in the balance reconciliation.
- **CSV parsing:** Only rows with status `Udført` are kept (pending rows have no running balance). Files are decoded as UTF-8 with a `cp1252` fallback and parsed without Python's `csv` module so trailing backslashes in card-payment text fields don't break quoting.

## Configuration

The setup screen creates `config/overview.json` automatically with sensible Danske Bank defaults. You can edit it by hand anytime — see [`config/overview.example.json`](config/overview.example.json):

```json
{
  "savings_target": 4000,
  "category_colors": [
    "Bolig",
    "Dagligvarer",
    "Transport",
    "Fornøjelser og fritid",
    "Tøj, sko og personlig pleje",
    "Øvrige udgifter"
  ],
  "rules": [
    {"bank_category": "Udeladt", "kind": "excluded"},
    {"bank_category": "Løn og pension", "bank_subcategory": "Løn", "kind": "salary"},
    {"bank_category": "Pension, opsparing og investering", "kind": "savings"},
    {"bank_category": "Formueafkast", "bank_subcategory": "Værdipapirsalg", "kind": "savings"},
    {"bank_category": "Øvrige indtægter", "bank_subcategory": "Opsparing", "kind": "savings"},
    {"bank_category": "Øvrige indtægter", "bank_subcategory": "Gaver", "kind": "extra"},
    {"bank_category": "Øvrige indtægter", "bank_subcategory": "Andet", "kind": "extra"},
    {"bank_category": "Formueafkast", "kind": "extra"}
  ]
}
```

- `savings_target` — monthly savings goal in whole DKK (`kr.`).
- `category_colors` — up to six Danske Bank top-level category names that receive their own colour slot and icon; all other categories share *Andre kategorier*.
- `rules` — first-match-wins rules mapping `bank_category` (and optional `bank_subcategory` / `sign`) to `salary`, `savings`, `extra`, or `excluded`. Everything else is treated as spending.

## Project structure

| Path | Description |
|---|---|
| `app.py` | CLI entry point (`python app.py [--port N] [--data-dir PATH]`) |
| `danske_bank_overview/config.py` | Default Danske Bank config and JSON read/write helpers |
| `danske_bank_overview/statement.py` | Danske Bank CSV parser, cp1252/UTF-8 decoding, overlap deduplication |
| `danske_bank_overview/overview.py` | Categorization rules, calendar-month grouping, balance reconciliation |
| `danske_bank_overview/service.py` | Workspace resolution (`%APPDATA%` / legacy), onboarding setup, validated CSV import |
| `danske_bank_overview/server.py` | Local HTTP/1.1 server (`GET /api/state`, `POST /api/setup`, `POST /api/upload`, static UI, localhost guard) |
| `web/` | Vanilla JS + CSS UI (no build step, no external assets) |
| `config/overview.example.json` | Example config with default Danske Bank rules and category colours |
| `tests/` | Unit tests using synthetic ledgers (plus an optional reconciliation check against local `data/`) |

## Tests

```bash
python -m unittest
```

`tests/test_overview.py` also includes a `RealOverviewTest` that automatically verifies balance continuity and reconciliation against whatever CSVs are in `data/`, and skips itself when no export is present.
