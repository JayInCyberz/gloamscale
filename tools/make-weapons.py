#!/usr/bin/env python3
"""Writes renderer/src/web/gloam/weapon-bases.ts from Path of Building's base items.

usage: make-weapons.py <folder with src/Data/Bases/*.lua> <out.ts> <date>
Source: github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2 (MIT). Redo each patch.
"""
import glob, os, re, sys

folder, out, date = sys.argv[1:4]
rows = {}
for path in sorted(glob.glob(os.path.join(folder, "*.lua"))):
    for block in open(path).read().split("\nitemBases[")[1:]:
        name = re.search(r'name = "([^"]+)"', block)
        w = re.search(r"\tweapon = \{([^}]*)\}", block)
        if not name or not w:
            continue
        v = {k: float(n) for k, n in re.findall(r"(\w+) = ([\d.]+)", w[1])}
        if not v.get("AttackRateBase"):
            continue
        avg = lambda t: (v.get(t + "Min", 0) + v.get(t + "Max", 0)) / 2
        row = [avg("Physical"), sum(map(avg, ("Fire", "Cold", "Lightning"))),
               v.get("CritChanceBase", 0), v["AttackRateBase"], avg("Chaos")]
        if not row[4]:
            row.pop()
        rows.setdefault(name[1], row)
with open(out, "w") as f:
    f.write(f"""// Weapons before any mods: average physical, average elemental, crit chance,
// attacks a second and, where there is any, average chaos.
// From Path of Building, src/Data/Bases, on {date}, by tools/make-weapons.py.
export const WEAPONS: Record<string, number[]> = {{
""")
    for n, r in rows.items():
        f.write(f'  "{n}": [{", ".join(f"{x:g}" for x in r)}],\n')
    f.write("};\n")
print(len(rows))
