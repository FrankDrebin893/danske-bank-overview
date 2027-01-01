import os
import tempfile
import unittest
from pathlib import Path

from danske_bank_overview.statement import (
    StatementError,
    balance_breaks,
    load_statements,
    parse_amount,
    parse_file,
)

from .helpers import line, write_statement


class ParseAmountTest(unittest.TestCase):
    def test_danish_format(self):
        self.assertEqual(parse_amount("-1.375,70"), -137570)
        self.assertEqual(parse_amount("20,70"), 2070)
        self.assertEqual(parse_amount("-100.000,00"), -10000000)
        self.assertEqual(parse_amount("0,05"), 5)

    def test_rejects_other_formats(self):
        for value in ("", "1375.70", "12,5", "abc"):
            with self.assertRaises(StatementError):
                parse_amount(value)


class ParseFileTest(unittest.TestCase):
    def setUp(self):
        self.dir = Path(self.enterContext(tempfile.TemporaryDirectory()))

    def test_text_ending_in_backslash(self):
        path = self.dir / "BankStatement-a.csv"
        write_statement(
            path,
            [
                line("06.08.2024", "Just Eat.dk\\ \\Copenhagen\\", "-124,70", "875,30"),
                line("07.08.2024", '\\"danmark\\"', "20,70", "896,00"),
            ],
        )
        first, second = parse_file(path)
        self.assertEqual(first.text, "Just Eat.dk Copenhagen")
        self.assertEqual(first.amount, -12470)
        self.assertEqual(first.balance, 87530)
        self.assertEqual(first.bank_category, "Dagligvarer")
        self.assertEqual(second.text, '"danmark"')

    def test_skips_rows_that_never_completed(self):
        path = self.dir / "BankStatement-a.csv"
        write_statement(
            path,
            [
                line("01.09.2025", "Rema", "-100,00", "900,00"),
                line("01.09.2025", "Til Danske Indlån", "-10.000,00", "", status="Slettet"),
                line("02.09.2025", "Kab", "-225,00", "", status="Afvist"),
                line("03.09.2025", "Netto", "-50,00", "850,00"),
            ],
        )
        transactions = parse_file(path)
        self.assertEqual([tx.text for tx in transactions], ["Rema", "Netto"])
        self.assertEqual(balance_breaks(transactions), [])

    def test_rejects_other_csv_files(self):
        path = self.dir / "BankStatement-a.csv"
        path.write_text("Id\tBogføringsdag\n1\t2026-01-01\n", encoding="utf-8")
        with self.assertRaises(StatementError):
            parse_file(path)

    def test_overlapping_exports_are_merged_once(self):
        rows = [
            line("01.09.2025", "Rema", "-100,00", "900,00"),
            line("02.09.2025", "Netto", "-50,00", "850,00"),
            line("02.09.2025", "Netto", "-50,00", "800,00"),
            line("03.09.2025", "Lidl", "-25,00", "775,00"),
        ]
        write_statement(self.dir / "BankStatement-old.csv", rows[:3])
        write_statement(self.dir / "BankStatement-new.csv", rows[1:])
        transactions, warnings = load_statements(self.dir)
        self.assertEqual([tx.balance for tx in transactions], [90000, 85000, 80000, 77500])
        self.assertEqual(warnings, [])

    def test_newest_export_wins(self):
        # The same postings exported twice; in between, one was given another category in the bank.
        before = [
            line("01.09.2025", "Rema", "-100,00", "900,00"),
            line("02.09.2025", "Ukendt butik", "-50,00", "850,00", category="Øvrige udgifter", subcategory="Andet"),
        ]
        after = [
            before[0],
            line("02.09.2025", "Ukendt butik", "-50,00", "850,00", category="Fornøjelser og fritid", subcategory="Hobby"),
        ]
        # Named so that the file order and the age disagree: the age is what counts.
        write_statement(self.dir / "BankStatement-b.csv", before)
        write_statement(self.dir / "BankStatement-a.csv", after)
        os.utime(self.dir / "BankStatement-b.csv", (1_000_000_000, 1_000_000_000))
        os.utime(self.dir / "BankStatement-a.csv", (1_000_000_500, 1_000_000_500))
        transactions, warnings = load_statements(self.dir)
        self.assertEqual([tx.text for tx in transactions], ["Rema", "Ukendt butik"])
        self.assertEqual((transactions[1].bank_category, transactions[1].bank_subcategory), ("Fornøjelser og fritid", "Hobby"))
        self.assertEqual(warnings, [])

    def test_gap_between_exports_is_reported(self):
        write_statement(self.dir / "BankStatement-old.csv", [line("01.09.2025", "Rema", "-100,00", "900,00")])
        write_statement(self.dir / "BankStatement-new.csv", [line("05.09.2025", "Lidl", "-25,00", "500,00")])
        transactions, warnings = load_statements(self.dir)
        self.assertEqual(len(transactions), 2)
        self.assertEqual(len(warnings), 1)
        self.assertIn("5. september 2025", warnings[0])

    def test_utf8_export_is_read_too(self):
        path = self.dir / "BankStatement-a.csv"
        write_statement(path, [line("01.09.2025", "Føtex Vanløse", "-100,00", "900,00")], encoding="utf-8")
        self.assertEqual(parse_file(path)[0].text, "Føtex Vanløse")


if __name__ == "__main__":
    unittest.main()
