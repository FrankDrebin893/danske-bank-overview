"""Salary against spending, month by month, sorted by nothing but the bank's own categories.

A handful of bank categories are named in config/overview.json as salary, savings, extra income
or left out; everything else is spending under the category and subcategory the bank gave it.
Months are calendar months: the salary paid in January is held against January's spending.
"""

from __future__ import annotations

from collections import defaultdict
from dataclasses import dataclass, field
from datetime import date

from .config import to_ore
from .statement import Transaction

SALARY = "salary"
SAVINGS = "savings"
EXTRA = "extra"
EXCLUDED = "excluded"  # marked "Udeladt" in the bank: neither income nor spending
SPEND = "spend"
KINDS = (SALARY, SAVINGS, EXTRA, EXCLUDED)
CONDITIONS = ("bank_category", "bank_subcategory", "sign")
NO_CATEGORY = "Uden kategori"
NO_SUBCATEGORY = "Uden underkategori"
COLOR_SLOTS = 6  # the validated palette in web/style.css; a category beyond it is drawn in the neutral


@dataclass(frozen=True)
class Entry:
    tx: Transaction
    kind: str
    category: str | None  # line id, "<Kategori> / <Underkategori>", when kind is SPEND


@dataclass
class Period:
    id: str  # "2026-10"
    entries: list[Entry] = field(default_factory=list)
    has_salary: bool = False
    open: bool = False  # the last month in the export before salary arrives: more postings may follow

    @property
    def start(self) -> date:
        return self.entries[0].tx.date

    @property
    def end(self) -> date:
        return self.entries[-1].tx.date


def _kroner(ore: int) -> float:
    return round(ore / 100, 2)


def _sum(entries: list[Entry], kind: str) -> int:
    return sum(entry.tx.amount for entry in entries if entry.kind == kind)


def month_id(year: int, month: int) -> str:
    return f"{year:04d}-{month:02d}"


def line_id(tx: Transaction) -> str:
    return f"{tx.bank_category or NO_CATEGORY} / {tx.bank_subcategory or NO_SUBCATEGORY}"


def rule_matches(rule: dict, tx: Transaction) -> bool:
    if not any(rule.get(condition) for condition in CONDITIONS):
        return False
    if rule.get("bank_category") and rule["bank_category"] != tx.bank_category:
        return False
    if rule.get("bank_subcategory") and rule["bank_subcategory"] != tx.bank_subcategory:
        return False
    if rule.get("sign") == "+" and tx.amount <= 0:
        return False
    if rule.get("sign") == "-" and tx.amount >= 0:
        return False
    return True


def classify(transactions: list[Transaction], rules: list[dict]) -> list[Entry]:
    """First matching rule wins; what no rule names is spending, money back included."""
    entries = []
    for tx in transactions:
        kind = next((rule["kind"] for rule in rules if rule.get("kind") in KINDS and rule_matches(rule, tx)), SPEND)
        entries.append(Entry(tx, kind, line_id(tx) if kind == SPEND else None))
    return entries


def category_tree(entries: list[Entry], colors: list[str] = ()) -> list[dict]:
    """Bank categories with their subcategories, the same for every month, biggest spending first.

    A category named in `colors` gets that position as its colour slot, so the colour follows the
    category and never its rank.
    """
    slots = {name: index for index, name in enumerate(colors[:COLOR_SLOTS], start=1)}
    totals: dict[str, dict[str, int]] = defaultdict(lambda: defaultdict(int))
    for entry in entries:
        if entry.kind == SPEND:
            totals[entry.tx.bank_category or NO_CATEGORY][entry.category] += entry.tx.amount
    tree = []
    for name, lines in sorted(totals.items(), key=lambda item: (sum(item[1].values()), item[0])):
        ordered = sorted(lines, key=lambda line: (lines[line], line))
        tree.append({"id": name, "name": name, "color": slots.get(name), "lines": [{"id": line, "name": line.split(" / ", 1)[1]} for line in ordered]})
    return tree


def calendar_months(entries: list[Entry]) -> list[Period]:
    """Calendar months, each with the salary paid in it. The last month is still running until salary arrives."""
    months: dict[str, Period] = {}
    for entry in entries:
        label = month_id(entry.tx.date.year, entry.tx.date.month)
        months.setdefault(label, Period(label)).entries.append(entry)
    periods = [months[label] for label in sorted(months)]
    for period in periods:
        period.has_salary = any(entry.kind == SALARY and entry.tx.amount > 0 for entry in period.entries)
    if periods:
        periods[-1].open = not periods[-1].has_salary
    return periods


def period_report(period: Period, tree: list[dict], target: int) -> dict:
    counts: dict[str, int] = defaultdict(int)
    spent: dict[str, int] = defaultdict(int)
    for entry in period.entries:
        if entry.kind == SPEND:
            counts[entry.category] += 1
            spent[entry.category] += entry.tx.amount

    groups = []
    for group in tree:
        ids = [line["id"] for line in group["lines"]]
        groups.append(
            {
                "id": group["id"],
                "name": group["name"],
                "color": group["color"],
                "actual": _kroner(-sum(spent[line] for line in ids)),
                "count": sum(counts[line] for line in ids),
                "lines": [{**line, "actual": _kroner(-spent[line["id"]]), "count": counts[line["id"]]} for line in group["lines"]],
            }
        )

    salary = _sum(period.entries, SALARY)
    extra = _sum(period.entries, EXTRA)
    excluded = _sum(period.entries, EXCLUDED)  # net, signed as on the account
    savings_moved = -_sum(period.entries, SAVINGS)
    spend = -sum(spent.values())
    balance_start = period.entries[0].tx.balance - period.entries[0].tx.amount
    balance_end = period.entries[-1].tx.balance

    return {
        "id": period.id,
        "start": period.start.isoformat(),
        "end": period.end.isoformat(),
        "open": period.open,
        "has_salary": period.has_salary,
        "groups": groups,
        "salary": _kroner(salary),
        "spend": _kroner(spend),
        # What was not spent counts as set aside, whichever account it ended up in.
        "saved": _kroner(salary - spend),
        "target": _kroner(target),
        "savings_moved": _kroner(savings_moved),
        "extra": _kroner(extra),
        "excluded": _kroner(excluded),
        "balance_start": _kroner(balance_start),
        "balance_end": _kroner(balance_end),
        "reconciles": balance_start + salary + extra + excluded - savings_moved - spend == balance_end,
    }


def build_overview(
    transactions: list[Transaction], rules: list[dict], target_kroner, colors: list[str] = ()
) -> tuple[list[dict], list[tuple[Period, dict]]]:
    entries = classify(transactions, rules)
    tree = category_tree(entries, colors)
    target = to_ore(target_kroner)
    return tree, [(period, period_report(period, tree, target)) for period in calendar_months(entries)]
