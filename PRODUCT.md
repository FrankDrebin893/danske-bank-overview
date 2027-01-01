# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

One person using it for their own Danske Bank salary account. Nobody else reads or operates it, so it can assume one bank and one salary pattern.

He sits down with it **monthly**: categorise the postings in Danske Bank's app, export, drop the file into `data/` and see what was set aside.

## Product Purpose

DanskeBankOverview holds spending up against salary and answers one question, "am I meeting my monthly savings target on average?", with the spending sorted by the categories the postings already have in the bank.

Success is a month where the number is trusted (it reconciles to the account balance) and the only upkeep is categorising in the bank's app and exporting a CSV.

## Positioning

The overview and the statement are the same ledger. Every month is reconciled to the bank's own running balance, so the "set aside" figure is provably what the account says, not an estimate. Nothing is categorised twice: the bank's app is the only place a posting gets its category.

## Operating Context

- Runs locally with `python app.py` and is opened in a desktop browser on the same PC.
- Input is a CSV export from Danske Bank for one account, placed in `data/`. Exports may overlap; each transaction counts once and the newest file wins.
- One hand-editable file, `config/overview.json`, holds the monthly savings target and the few bank categories that are not spending.
- Nothing is edited in the app. A posting is recategorised, or left out, in Danske Bank's own app and exported again.
- Savings go to investment and savings accounts; transfers to and from them are moves between own accounts, neither spending nor saving.

## Capabilities and Constraints

Confirmed functionality:

- Year view: the average month (salary minus spending against the target), set aside month by month as a chart and a ledger, spending month by month stacked by category in each category's own colour, and spending per category and subcategory by month with drill-down to postings.
- Month view: the month's sum, its spending split by category as a coloured strip, each category and subcategory beside its average for the year, drill-down to postings (read only), what was left out, and reconciliation against the balance.

How the numbers are defined (decided by the user):

- A month is a calendar month, held against the salary paid in it. The last month in the export is in progress until its salary is paid, and stays out of the average until then.
- What is not spent is set aside: salary minus spending, whichever account the money sits in.
- Postings marked "Udeladt" in the bank count as neither income nor spending.
- Transfers to and from savings and investments are left out.
- Gifts, interest and other one-off money in are "ekstra indtægter" and do not raise what was set aside.
- Everything else is spending under the bank's category and subcategory, in the month it is paid. Money back (returns, reimbursements) lowers spending.
- There is no separate treatment of one-offs: a one-off is spending unless it is marked Udeladt in the bank.

Firm constraints:

- **Data never leaves the machine.** No cloud sync, hosted services, analytics, or externally loaded fonts and scripts. `data/` is not in the repository.
- **Danish throughout.** Interface text, dates and number formats.
- **Desktop browser only.** A phone layout must not break, but it is not a design target.
- No dependencies beyond the Python standard library; no build step for the UI.

Terminology in use: sat til side, mål, overført til opsparing, ekstra indtægter, udeladt.

## Evidence on Hand

- Real bank export in `data/` (personal financial data; never to be copied into examples, screenshots for sharing, or anything that leaves the machine).
- No logo, brand assets or prior visual identity exist.

## Product Principles

1. **The number must be trusted.** Anything shown ties back to the statement; when it cannot, say so plainly.
2. **Not spent is saved.** The month ends in what was set aside. Transfers between own accounts are shown, but never as part of that figure.
3. **The bank's app is where categories live.** Nothing is categorised in this tool, and there are no text rules to maintain.
4. **A ten-minute monthly ritual.** Categorise, export, look.
5. **The user's files stay the user's.** Config remains plain, readable and editable by hand.
