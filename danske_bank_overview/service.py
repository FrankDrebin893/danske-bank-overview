"""Glue: read the data and config folders and produce everything the UI shows."""

from __future__ import annotations

import os
import re
import sys
import tempfile
from pathlib import Path

from .config import default_settings, load_json, save_json
from .overview import Period, build_overview
from .statement import load_statements, parse_file

_BAD_NAME = re.compile(r'[\x00-\x1f<>:"/\\|?*]+')
_VALID_RULE_KINDS = {"salary", "savings", "extra", "excluded"}
_VALID_SIGNS = {"in", "out"}


def default_workspace_dir(repo_root: Path) -> Path:
    """Resolve where data/ and config/ live.

    Uses DANSKE_BANK_OVERVIEW_HOME if set; keeps a legacy in-repo install if data/*.csv
    or config/overview.json already exist there; otherwise uses the OS app-data folder.
    """
    env = os.environ.get("DANSKE_BANK_OVERVIEW_HOME")
    if env:
        return Path(env).expanduser().resolve()
    if (repo_root / "config" / "overview.json").exists() or any((repo_root / "data").glob("*.csv")):
        return repo_root
    if os.name == "nt":
        base = Path(os.environ.get("APPDATA", Path.home() / "AppData" / "Roaming"))
        return base / "Hojte" / "DanskeBankOverview"
    if sys.platform == "darwin":
        return Path.home() / "Library" / "Application Support" / "Hojte" / "DanskeBankOverview"
    base = Path(os.environ.get("XDG_DATA_HOME", Path.home() / ".local" / "share"))
    return base / "hojte" / "danske-bank-overview"


def _sanitize_csv_name(filename: str) -> str:
    name = Path(filename or "statement.csv").name.strip()
    name = _BAD_NAME.sub("_", name).strip(" .")
    if not name:
        name = "statement.csv"
    if not name.lower().endswith(".csv"):
        raise ValueError("Filen skal være en .csv-fil fra Danske Bank.")
    return name


def _rows(periods: list[Period]) -> list[dict]:
    rows = []
    for period in periods:
        for entry in period.entries:
            tx = entry.tx
            rows.append(
                {
                    "id": tx.id,
                    "date": tx.date.isoformat(),
                    "period": period.id,
                    "text": tx.text,
                    "amount": round(tx.amount / 100, 2),
                    "kind": entry.kind,
                    "category": entry.category,
                }
            )
    return rows


class Workspace:
    def __init__(self, root: Path):
        self.root = Path(root)
        self.data_dir = self.root / "data"
        self.settings_path = self.root / "config" / "overview.json"

    @property
    def configured(self) -> bool:
        return self.settings_path.exists()

    def setup(self, savings_target: int) -> dict:
        if isinstance(savings_target, bool) or not isinstance(savings_target, (int, float)):
            raise ValueError("Mål pr. måned skal være et tal.")
        target = round(float(savings_target))
        if target < 0:
            raise ValueError("Mål pr. måned kan ikke være negativt.")
        self.data_dir.mkdir(parents=True, exist_ok=True)
        existing = load_json(self.settings_path, None)
        settings = existing if isinstance(existing, dict) else default_settings()
        settings["savings_target"] = target
        if "rules" not in settings:
            settings["rules"] = default_settings()["rules"]
        if "category_colors" not in settings:
            settings["category_colors"] = default_settings()["category_colors"]
        save_json(self.settings_path, settings)
        return settings

    def save_settings(self, payload: dict) -> dict:
        if not isinstance(payload, dict):
            raise ValueError("Ugyldige indstillinger.")
        raw_target = payload.get("savings_target")
        if isinstance(raw_target, bool) or not isinstance(raw_target, (int, float)):
            raise ValueError("Mål pr. måned skal være et tal.")
        target = round(float(raw_target))
        if target < 0:
            raise ValueError("Mål pr. måned kan ikke være negativt.")

        raw_colors = payload.get("category_colors", [])
        if not isinstance(raw_colors, list):
            raise ValueError("Kategorifarver skal være en liste.")
        colors: list[str] = []
        for item in raw_colors:
            name = str(item).strip()
            if name and name not in colors:
                colors.append(name)
        if len(colors) > 6:
            raise ValueError("Du kan højst vælge 6 kategorifarver.")

        raw_rules = payload.get("rules", [])
        if not isinstance(raw_rules, list):
            raise ValueError("Regler skal være en liste.")
        rules: list[dict] = []
        for row in raw_rules:
            if not isinstance(row, dict):
                raise ValueError("Hver regel skal være et objekt.")
            cat = str(row.get("bank_category", "")).strip()
            sub = str(row.get("bank_subcategory", "")).strip()
            kind = str(row.get("kind", "")).strip()
            sign = str(row.get("sign", "")).strip()
            if not cat:
                raise ValueError("Hver regel skal have en bankkategori.")
            if kind not in _VALID_RULE_KINDS:
                raise ValueError(f"Ugyldig regeltype: {kind!r}.")
            if sign and sign not in _VALID_SIGNS:
                raise ValueError(f"Ugyldig fortegnstype: {sign!r}.")
            rule: dict[str, str] = {"bank_category": cat}
            if sub:
                rule["bank_subcategory"] = sub
            if sign:
                rule["sign"] = sign
            rule["kind"] = kind
            rules.append(rule)

        settings = {
            "savings_target": target,
            "category_colors": colors,
            "rules": rules,
        }
        save_json(self.settings_path, settings)
        return settings

    def import_csv(self, filename: str, content: bytes) -> dict:
        if not content:
            raise ValueError("CSV-filen er tom.")
        safe_name = _sanitize_csv_name(filename)
        self.data_dir.mkdir(parents=True, exist_ok=True)
        fd, tmp_name = tempfile.mkstemp(prefix=".upload-", suffix=".csv", dir=self.data_dir)
        tmp_path = Path(tmp_name)
        try:
            with os.fdopen(fd, "wb") as handle:
                handle.write(content)
            # Validate against Danske Bank export format before saving under the real filename.
            transactions = parse_file(tmp_path)
            target = (self.data_dir / safe_name).resolve()
            if self.data_dir.resolve() not in target.parents:
                raise ValueError("Ugyldigt filnavn.")
            tmp_path.replace(target)
        except Exception:
            if tmp_path.exists():
                tmp_path.unlink(missing_ok=True)
            raise
        return {"filename": safe_name, "transactions": len(transactions)}

    def state(self) -> dict:
        configured = self.configured
        settings = load_json(self.settings_path, default_settings())
        target = settings.get("savings_target", 0)
        transactions, warnings = load_statements(self.data_dir)
        tree, periods = build_overview(transactions, settings.get("rules", []), target, settings.get("category_colors", []))
        return {
            "configured": configured,
            "workspace": str(self.root),
            "target": target,
            "settings": {
                "savings_target": target,
                "category_colors": list(settings.get("category_colors", [])),
                "rules": list(settings.get("rules", [])),
            },
            "groups": tree,
            "periods": [report for _, report in periods],
            "transactions": _rows([period for period, _ in periods]),
            "warnings": warnings,
        }
