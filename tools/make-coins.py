#!/usr/bin/env python3
"""What a Prospero's Coin can have, from Path of Building's copy of the game's mods
(MIT). Of a prefix with an old and a new roll the new one is kept.

    python3 tools/make-coins.py PathOfBuilding-PoE2/src/Data/ModAssassinCoin.lua

Writes renderer/public/data/gloam/coins.json: [["p", ["line", ...]], ...], p for a
prefix and s for a suffix. Run it again after each patch.
"""
import json, pathlib, re, sys

out = pathlib.Path(__file__).parent.parent / "renderer/public/data/gloam/coins.json"
QUOTED = r'"((?:[^"\\]|\\.)*)"'
rows = {}
for line in pathlib.Path(sys.argv[1]).read_text(encoding="utf-8").splitlines():
    m = re.match(
        r'\s*\["AssassinCoin\w+"\] = \{ type = "(Prefix|Suffix)", affix = "[^"]*", '
        r"((?:" + QUOTED + r", )+)statOrder.*?weightVal = \{ (\d+)",
        line,
    )
    # a weight of 0 can't drop
    if not m or m[4] == "0":
        continue
    lines = [t.replace("\\n", " ") for t in re.findall(QUOTED, m[2])]
    rows[m[1], re.sub(r"[\d.()+-]+", "#", "|".join(lines))] = [m[1][0].lower(), lines]
if len(rows) < 150:
    sys.exit(f"Only {len(rows)} mods read: has the file changed?")
out.write_text(json.dumps(list(rows.values()), ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
print(len(rows), "mods,", out.stat().st_size // 1024, "kB")
