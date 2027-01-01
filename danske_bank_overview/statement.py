"""Parser for Danske Bank's CSV export.

The export is semicolon separated with every field quoted:
"Dato";"Kategori";"Underkategori";"Tekst";"Beløb";"Saldo";"Status";"Afstemt"
"""

from __future__ import annotations

import hashlib
import re
from dataclasses import dataclass
from datetime import date
from pathlib import Path

HEADER = ["Dato", "Kategori", "Underkategori", "Tekst", "Beløb", "Saldo", "Status", "Afstemt"]
COMPLETED = "Udført"
FILE_PATTERN = "*.csv"
MONTHS = [
    "januar", "februar", "marts", "april", "maj", "juni",
    "juli", "august", "september", "oktober", "november", "december",
]  # fmt: skip

_AMOUNT = re.compile(r"^-?[\d.]+,\d{2}$")


class StatementError(ValueError):
    pass


@dataclass(frozen=True)
class Transaction:
    id: str
    date: date
    bank_category: str
    bank_subcategory: str
    text: str  # cleaned for display and rule matching
    amount: int  # øre, negative is money out
    balance: int  # øre, account balance after this transaction


def parse_amount(value: str) -> int:
    """'-1.375,70' -> -137570 (øre)."""
    value = value.strip()
    if not _AMOUNT.match(value):
        raise StatementError(f"not a Danish amount: {value!r}")
    kroner, ore = value.lstrip("-").replace(".", "").split(",")
    total = int(kroner) * 100 + int(ore)
    return -total if value.startswith("-") else total


def parse_date(value: str) -> date:
    day, month, year = value.strip().split(".")
    return date(int(year), int(month), int(day))


def split_line(line: str) -> list[str]:
    # Not the csv module: card payments end their text in a backslash
    # ("Just Eat.dk\ \Copenhagen\"), which csv reads as an escaped quote.
    line = line.strip()
    if len(line) < 2 or line[0] != '"' or line[-1] != '"':
        raise StatementError(f"unexpected line: {line!r}")
    return [field.strip() for field in line[1:-1].split('";"')]


def clean_text(raw: str) -> str:
    text = raw.replace('\\"', '"').replace("\\", " ")
    return re.sub(r"\s+", " ", text).strip()


def _transaction_id(day: str, raw_text: str, amount: str, balance: str) -> str:
    # The running balance makes otherwise identical purchases distinct.
    key = "|".join((day, raw_text, amount, balance))
    return hashlib.sha1(key.encode("utf-8")).hexdigest()[:12]


def _read(path: Path) -> str:
    data = path.read_bytes()
    try:
        return data.decode("utf-8-sig")
    except UnicodeDecodeError:
        return data.decode("cp1252")


def parse_file(path: Path) -> list[Transaction]:
    lines = [line for line in _read(path).splitlines() if line.strip()]
    # Every CSV in data/ is read, so one that is something else is named and left out.
    skipped = f"{path.name} er ikke en eksport fra Danske Bank og er ikke læst."
    try:
        header = split_line(lines[0]) if lines else None
    except StatementError:
        header = None
    if header != HEADER:
        raise StatementError(skipped)
    transactions = []
    for number, line in enumerate(lines[1:], start=2):
        try:
            fields = split_line(line)
        except StatementError:
            fields = []
        if len(fields) != len(HEADER):
            raise StatementError(f"{skipped} Linje {number} har ikke {len(HEADER)} felter.")
        day, category, subcategory, raw_text, amount, balance, status, _ = fields
        if status != COMPLETED:
            continue  # deleted or rejected payments never touched the balance
        transactions.append(
            Transaction(
                id=_transaction_id(day, raw_text, amount, balance),
                date=parse_date(day),
                bank_category=category,
                bank_subcategory=subcategory,
                text=clean_text(raw_text),
                amount=parse_amount(amount),
                balance=parse_amount(balance),
            )
        )
    return transactions


def merge(files: list[list[Transaction]]) -> list[Transaction]:
    """Combine exports that may overlap in time, keeping each transaction once.

    Where they overlap, the copy from the later file in `files` is the one kept, so a category
    changed in the bank shows up once the statement is exported again.
    """
    latest = {tx.id: tx for transactions in files for tx in transactions}
    seen: set[str] = set()
    merged: list[Transaction] = []
    for transactions in sorted((f for f in files if f), key=lambda f: (f[0].date, f[-1].date)):
        for tx in transactions:
            if tx.id not in seen:
                seen.add(tx.id)
                merged.append(latest[tx.id])
    merged.sort(key=lambda tx: tx.date)  # stable: keeps the bank's order within a day
    return merged


def balance_breaks(transactions: list[Transaction]) -> list[Transaction]:
    """Transactions whose balance does not follow from the one before (a gap in the data)."""
    return [
        current
        for previous, current in zip(transactions, transactions[1:])
        if previous.balance + current.amount != current.balance
    ]


def load_statements(data_dir: Path, pattern: str = FILE_PATTERN) -> tuple[list[Transaction], list[str]]:
    warnings = []
    files = []
    # Oldest export first: merge() lets the newest one win where they overlap.
    for path in sorted(data_dir.glob(pattern), key=lambda p: (p.stat().st_mtime, p.name)):
        try:
            files.append(parse_file(path))
        except StatementError as error:
            warnings.append(str(error))
    transactions = merge(files)
    for tx in balance_breaks(transactions):
        day = f"{tx.date.day}. {MONTHS[tx.date.month - 1]} {tx.date.year}"
        warnings.append(
            f"Der mangler posteringer i kontoudtoget lige før {day} ({tx.text}), så saldoen hænger ikke sammen. "
            "Eksportér perioden igen fra banken, læg filen i data/, og genindlæs siden."
        )
    return transactions, warnings
