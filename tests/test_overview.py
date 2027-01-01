import unittest
from pathlib import Path

from danske_bank_overview.overview import EXCLUDED, EXTRA, SALARY, SAVINGS, SPEND, build_overview, classify
from danske_bank_overview.service import Workspace, default_workspace_dir

from .helpers import Ledger

RULES = [
    {"bank_category": "Udeladt", "kind": "excluded"},
    {"bank_category": "Løn og pension", "bank_subcategory": "Løn", "kind": "salary"},
    {"bank_category": "Pension, opsparing og investering", "kind": "savings"},
    {"bank_category": "Øvrige indtægter", "bank_subcategory": "Gaver", "kind": "extra"},
]


def ledger():
    book = Ledger(opening=10_000_00)
    book.add("2026-01-20", "Rema 1000", -200, "Dagligvarer", "Supermarked")
    book.add("2026-01-30", "Lønoverførsel", 40000, "Løn og pension", "Løn")
    book.add("2026-02-02", "Boligselskab", -8000, "Bolig", "Husleje")
    book.add("2026-02-05", "Rema 1000", -500, "Dagligvarer", "Supermarked")
    book.add("2026-02-06", "Bageren", -50, "Dagligvarer", "Bager")
    book.add("2026-02-10", "Til investering", -20000, "Pension, opsparing og investering", "Værdipapirkøb")
    book.add("2026-02-12", "MobilePay Mor", 1000, "Øvrige indtægter", "Gaver")
    book.add("2026-02-15", "Udlæg for en ven", -3000, "Udeladt", "Udeladt")
    book.add("2026-02-16", "Butik retur", 100, "Øvrige indtægter", "Varer retur")
    book.add("2026-02-20", "Ukendt", -300)
    book.add("2026-02-27", "Lønoverførsel", 41000, "Løn og pension", "Løn")
    book.add("2026-03-02", "Boligselskab", -8000, "Bolig", "Husleje")
    return book.transactions


class OverviewTest(unittest.TestCase):
    def setUp(self):
        self.tree, periods = build_overview(ledger(), RULES, 20000)
        self.reports = {report["id"]: report for _, report in periods}

    def line(self, period, line_id):
        return next(line for group in self.reports[period]["groups"] for line in group["lines"] if line["id"] == line_id)

    def test_kinds_come_from_the_bank_category_alone(self):
        kinds = {entry.tx.text: (entry.kind, entry.category) for entry in classify(ledger(), RULES)}
        self.assertEqual(kinds["Lønoverførsel"], (SALARY, None))
        self.assertEqual(kinds["Til investering"], (SAVINGS, None))
        self.assertEqual(kinds["MobilePay Mor"], (EXTRA, None))
        self.assertEqual(kinds["Udlæg for en ven"], (EXCLUDED, None))
        self.assertEqual(kinds["Bageren"], (SPEND, "Dagligvarer / Bager"))
        self.assertEqual(kinds["Butik retur"], (SPEND, "Øvrige indtægter / Varer retur"))
        self.assertEqual(kinds["Ukendt"], (SPEND, "Uden kategori / Uden underkategori"))

    def test_savings_and_excluded_are_not_spending(self):
        february = self.reports["2026-02"]
        self.assertEqual(february["spend"], 8000 + 500 + 50 + 300 - 100)  # the refund lowers it
        self.assertEqual(february["savings_moved"], 20000)
        self.assertEqual(february["excluded"], -3000)
        self.assertEqual(february["extra"], 1000)
        self.assertEqual(self.line("2026-02", "Øvrige indtægter / Varer retur")["actual"], -100)

    def test_what_is_not_spent_is_saved(self):
        february = self.reports["2026-02"]
        self.assertEqual(february["saved"], 41000 - 8750)
        self.assertEqual(february["target"], 20000)

    def test_months_are_calendar_months_with_the_salary_paid_in_them(self):
        january, february, march = (self.reports[month] for month in ("2026-01", "2026-02", "2026-03"))
        self.assertEqual((january["salary"], january["spend"], january["saved"]), (40000, 200, 39800))
        self.assertEqual((january["has_salary"], january["open"]), (True, False))
        self.assertEqual(february["salary"], 41000)
        # The last month in the export is still running, and its salary has not come yet.
        self.assertEqual((march["has_salary"], march["open"], march["saved"]), (False, True, -8000))

    def test_last_month_closes_once_salary_is_paid(self):
        _, periods = build_overview(ledger()[:-1], RULES, 20000)
        reports = {report["id"]: report for _, report in periods}
        february = reports["2026-02"]
        self.assertEqual((february["has_salary"], february["open"]), (True, False))

    def test_colour_follows_the_category_not_its_rank(self):
        tree, periods = build_overview(ledger(), RULES, 20000, ["Dagligvarer", "Findes ikke", "Bolig"])
        self.assertEqual({group["name"]: group["color"] for group in tree}, {"Bolig": 3, "Dagligvarer": 1, "Uden kategori": None, "Øvrige indtægter": None})
        for _, report in periods:
            self.assertEqual([group["color"] for group in report["groups"]], [3, 1, None, None])
        self.assertTrue(all(group["color"] is None for group in self.tree))

    def test_every_period_reconciles(self):
        self.assertEqual(list(self.reports), ["2026-01", "2026-02", "2026-03"])
        self.assertTrue(all(report["reconciles"] for report in self.reports.values()))

    def test_every_month_carries_the_same_categories_biggest_first(self):
        self.assertEqual([group["name"] for group in self.tree], ["Bolig", "Dagligvarer", "Uden kategori", "Øvrige indtægter"])
        self.assertEqual([line["name"] for line in self.tree[1]["lines"]], ["Supermarked", "Bager"])
        shape = [[line["id"] for line in group["lines"]] for group in self.tree]
        for report in self.reports.values():
            self.assertEqual([[line["id"] for line in group["lines"]] for group in report["groups"]], shape)
        self.assertEqual(self.line("2026-03", "Dagligvarer / Bager"), {"id": "Dagligvarer / Bager", "name": "Bager", "actual": 0, "count": 0})


class RealOverviewTest(unittest.TestCase):
    """The active workspace config/overview.json against real exports, when present."""

    @classmethod
    def setUpClass(cls):
        repo_root = Path(__file__).resolve().parent.parent
        workspace = default_workspace_dir(repo_root)
        if not list((workspace / "data").glob("*.csv")):
            raise unittest.SkipTest(f"no export in {workspace / 'data'}")
        cls.overview = Workspace(workspace).state()

    def test_balance_is_continuous(self):
        self.assertEqual(self.overview["warnings"], [])

    def test_every_period_reconciles(self):
        self.assertTrue(self.overview["periods"])
        for report in self.overview["periods"]:
            self.assertTrue(report["reconciles"], report["id"])


if __name__ == "__main__":
    unittest.main()
