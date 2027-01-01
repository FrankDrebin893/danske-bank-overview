from datetime import date

from danske_bank_overview.statement import Transaction

HEADER_LINE = '"Dato";"Kategori";"Underkategori";"Tekst";"Beløb";"Saldo";"Status";"Afstemt"'


def line(day, text, amount, balance, status="Udført", category="Dagligvarer", subcategory="Supermarked"):
    padded = f"{category:<40}"
    return f'"{day}";"{padded}";"{subcategory:<40}";"{text}";"{amount}";"{balance}";"{status}";"Nej"'


def write_statement(path, lines, encoding="cp1252"):
    path.write_bytes(("\n".join([HEADER_LINE, *lines]) + "\n").encode(encoding))


class Ledger:
    """Builds transactions with a running balance, like the bank does."""

    def __init__(self, opening=0):
        self.balance = opening
        self.transactions = []

    def add(self, day: str, text: str, kroner: float, category="", subcategory=""):
        amount = round(kroner * 100)
        self.balance += amount
        year, month, dom = (int(part) for part in day.split("-"))
        self.transactions.append(
            Transaction(
                id=f"t{len(self.transactions)}",
                date=date(year, month, dom),
                bank_category=category,
                bank_subcategory=subcategory,
                text=text,
                amount=amount,
                balance=self.balance,
            )
        )
        return self.transactions[-1]
