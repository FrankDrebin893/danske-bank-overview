"""The hand-editable JSON file in config/: the savings target and what the bank's categories mean."""

from __future__ import annotations

import json
from copy import deepcopy
from pathlib import Path

DEFAULT_SETTINGS = {
    "savings_target": 4000,
    "category_colors": [
        "Bolig",
        "Dagligvarer",
        "Transport",
        "Fornøjelser og fritid",
        "Tøj, sko og personlig pleje",
        "Øvrige udgifter",
    ],
    "rules": [
        {"bank_category": "Udeladt", "kind": "excluded"},
        {"bank_category": "Løn og pension", "bank_subcategory": "Løn", "kind": "salary"},
        {"bank_category": "Pension, opsparing og investering", "kind": "savings"},
        {"bank_category": "Formueafkast", "bank_subcategory": "Værdipapirsalg", "kind": "savings"},
        {"bank_category": "Øvrige indtægter", "bank_subcategory": "Opsparing", "kind": "savings"},
        {"bank_category": "Øvrige indtægter", "bank_subcategory": "Gaver", "kind": "extra"},
        {"bank_category": "Øvrige indtægter", "bank_subcategory": "Andet", "kind": "extra"},
        {"bank_category": "Formueafkast", "kind": "extra"},
    ],
}


def default_settings(savings_target: int | None = None) -> dict:
    settings = deepcopy(DEFAULT_SETTINGS)
    if savings_target is not None:
        settings["savings_target"] = int(savings_target)
    return settings


def load_json(path: Path, default):
    if not path.exists():
        return default
    with path.open(encoding="utf-8") as handle:
        return json.load(handle)


def save_json(path: Path, data: dict) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix(path.suffix + ".tmp")
    tmp.write_text(json.dumps(data, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    tmp.replace(path)


def to_ore(kroner) -> int:
    return round(float(kroner) * 100)
