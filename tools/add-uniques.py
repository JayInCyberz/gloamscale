#!/usr/bin/env python3
"""Puts right what the item list has wrong about unique items: some have no name at
all, some go by an older name that the trade site doesn't know, and some are
placeholders. Run after the item list was renewed for a patch, then
node renderer/src/assets/make-index-files.mjs.

usage: add-uniques.py uniques.json
Source: raw.githubusercontent.com/repoe-fork/poe2/master/data/uniques.json
Base types of the nameless ones: poe2db.tw/us and Path of Building's list.
"""
import json, pathlib, re, sys

data = pathlib.Path(__file__).parent.parent / "renderer/public/data"
RAW = "https://raw.githubusercontent.com/repoe-fork/poe2/master/data/"
game = {u["name"]: u for u in json.loads(pathlib.Path(sys.argv[1]).read_text()).values()}
now = {u["id"]: u["name"] for u in game.values()}
# by base type, in the order of the list
NAMELESS = {
    "Plate Belt": ["Molten Tenet"],
    "Ring": ["Eshtera's Path", "Safrin's Resolve", "Zaida's Longevity"],
    "Burnished Gauntlets": ["Pledge of Absolution"],
    "Rusted Greathelm": ["Horns of Brynden"],
    "Shaman Mantle": ["Reverie"],
    "Full Plate": ["The Biting Gale"],
    "Wayfarer Jacket": ["Vow of Naoma"],
}
for path in sorted(data.glob("*/items.ndjson")):
    rows = [json.loads(l) for l in path.read_text(encoding="utf-8").splitlines()]
    left = {k: list(v) for k, v in NAMELESS.items()}
    out, named, renamed = [], 0, 0
    for row in rows:
        if row["namespace"] != "UNIQUE": out.append(row); continue
        if row.get("refName") == "INCOMPLETE": continue
        if not row.get("refName"):
            base = re.sub(r"^Runemastered ", "", row["unique"]["base"])
            names = left.get(base)
            if not names: sys.exit(f"no name for the unique {base} in {path}")
            # the plain piece comes first, the runemastered one is the same unique
            name = names.pop(0) if len(names) > 1 or base == "Ring" else names[0]
            art = game[name]["visual_identity"]["dds_file"]
            row = {"name": name, "refName": name, **row, "icon": RAW + re.sub(r"\.dds$", ".webp", art)}
            named += 1
        elif row["refName"] not in game and now.get(row["refName"]):
            row["refName"] = now[row["refName"]]
            renamed += 1
        out.append(row)
    path.write_text("".join(json.dumps(r, ensure_ascii=False) + "\n" for r in out), encoding="utf-8", newline="\n")
    print(path.parent.name, named, "named,", renamed, "renamed,", len(rows) - len(out), "placeholders out")
