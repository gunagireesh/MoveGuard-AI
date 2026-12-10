"""Prepare reviewed feedback examples for Adaption (Phase 6B). Does NOT upload or train anything.

Reads drafts/*.jsonl, keeps ONLY rows whose metadata.review_status is "approved" and that name a
real human reviewer, and writes a two-column JSONL (prompt, completion) that matches Adaption's
column_mapping {"prompt": "prompt", "completion": "completion"}.

    ml\\.venv\\Scripts\\python adaption\\export_for_adaption.py            # dry run: counts only
    ml\\.venv\\Scripts\\python adaption\\export_for_adaption.py --write    # writes adaption/export/approved_prompt_completion.jsonl

While every example is "pending_human_review", nothing is exported.
"""
import argparse
import json
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent


def load(paths):
    for p in paths:
        for n, line in enumerate(p.read_text(encoding="utf-8").splitlines(), 1):
            if line.strip():
                yield p.name, n, json.loads(line)


def is_approved(row):
    m = row.get("metadata", {})
    return m.get("review_status") == "approved" and bool(m.get("reviewed_by")) and bool(m.get("review_date"))


def to_prompt(row):
    return row["instruction"] + "\n\nFindings (JSON):\n" + json.dumps(row["input"], ensure_ascii=False, sort_keys=True)


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("--write", action="store_true", help="write the export file (default: dry run)")
    args = ap.parse_args(argv)
    rows = list(load(sorted((HERE / "drafts").glob("*.jsonl"))))
    approved = [r for _, _, r in rows if is_approved(r)]
    status = {}
    for _, _, r in rows:
        s = r.get("metadata", {}).get("review_status", "missing")
        status[s] = status.get(s, 0) + 1
    print(f"examples: {len(rows)}  by review status: {status}  approved and exportable: {len(approved)}")
    if not approved:
        print("Nothing to export: examples need human review and approval first.")
        return 0
    if args.write:
        out = HERE / "export" / "approved_prompt_completion.jsonl"
        out.parent.mkdir(exist_ok=True)
        with out.open("w", encoding="utf-8", newline="\n") as f:
            for r in approved:
                f.write(json.dumps({"id": r["id"], "prompt": to_prompt(r), "completion": r["response"]}, ensure_ascii=False) + "\n")
        print(f"wrote {out}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
