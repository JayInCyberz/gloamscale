#!/usr/bin/env python3
"""Puts the numbers of runes, soul cores and idols the way the game shows them:
the item list keeps life a second per minute and some times in milliseconds.
Run after the item list was renewed for a patch; running it twice changes nothing.

usage: add-rune-values.py
"""
import json, pathlib, re

data = pathlib.Path(__file__).parent.parent / "renderer/public/data"
PER_MINUTE = re.compile(r"(Regenerat(e|ed|ion)|^Lose) .*per second", re.I)

def shown(n, line):
    if "# metres" in line and n == 0.03: return 0.3  # poe2db.tw/us/Rune_of_Liberation
    if "# second" in line and abs(n) >= 1000: n = n / 1000
    elif PER_MINUTE.search(line) and n >= 20: n = round(n / 60, 4)
    return int(n) if n == int(n) else n

# the lines are told apart by their English words, so that list goes first
for path in sorted(data.glob("*/items.ndjson"), key=lambda p: (p.parent.name != "en", p)):
    changed = []
    rows = path.read_text().splitlines()
    for at, line in enumerate(rows):
        if '"augment":' not in line: continue
        row = json.loads(line)
        groups = {}
        for a in row.get("augment") or []: groups.setdefault(tuple(a["categories"]), []).append(a)
        was = json.dumps(row)
        if path.parent.name != "en":
            groups = {}
            for a, b in zip(row.get("augment") or [], english.get(row["refName"], [])):
                if a["categories"] == b["categories"]: a["values"] = b["values"]
        for lines in groups.values():
            # each line holds the numbers of all of them; one without a number has a place too
            owner = [a["string"] for a in lines for _ in range(max(1, a["string"].count("#")))]
            new = [shown(n, owner[i]) if i < len(owner) else n for i, n in enumerate(lines[0]["values"])]
            for a in lines: a["values"] = new
        if json.dumps(row) != was:
            changed.append(row["refName"])
            rows[at] = json.dumps(row, ensure_ascii=False, separators=(", ", ": ") if '": ' in line else (",", ":"))
    path.write_text("\n".join(rows) + "\n")
    print(path.parent.name, "changed", len(changed), ", ".join(changed))
    if path.parent.name == "en":
        english = {}
        for line in rows:
            if '"augment":' in line:
                row = json.loads(line)
                english[row["refName"]] = row.get("augment") or []
