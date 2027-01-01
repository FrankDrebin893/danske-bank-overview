"""Run with `python app.py`, then open http://127.0.0.1:8765."""

import argparse
from pathlib import Path

from budgethelper.server import serve
from budgethelper.service import default_workspace_dir

if __name__ == "__main__":
    repo_root = Path(__file__).resolve().parent
    parser = argparse.ArgumentParser(description="Månedligt budget mod kontoudtog")
    parser.add_argument("--port", type=int, default=8765)
    parser.add_argument("--data-dir", type=Path, help="Mappe til data/ og config/ (standard: %%APPDATA%%\\BudgetHelper)")
    args = parser.parse_args()
    workspace_root = args.data_dir.expanduser().resolve() if args.data_dir else default_workspace_dir(repo_root)
    serve(workspace_root, args.port, web_dir=repo_root / "web")
