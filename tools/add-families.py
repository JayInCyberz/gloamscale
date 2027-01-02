#!/usr/bin/env python3
"""Puts the families of the mods into craft.json: an item holds one mod of each.

usage: add-families.py ModItem.lua renderer/public/data/gloam/craft.json
Source: github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2, src/Data

Run it after make-craft.py, make-alloys.py and add-weights.py. What those two add
goes by its family already; only groups with another name are written down.
"""
import json, re, sys

src, out = sys.argv[1:3]
data = json.load(open(out, encoding="utf8"))
found = {}
for line in open(src, encoding="utf8"):
    m = re.search(r'group = "([^"]+)", families = \{([^}]*)\}', line)
    if m: found.setdefault(m[1], set()).update(re.findall(r'"([^"]+)"', m[2]))
used = {m[1] for m in data["mods"]}
data["families"] = {g: sorted(f) for g, f in sorted(found.items()) if g in used and f and f != {g}}
json.dump(data, open(out, "w", encoding="utf8"), ensure_ascii=False, separators=(",", ":"))
print(len(data["families"]), "groups with a family of another name")
