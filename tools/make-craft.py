#!/usr/bin/env python3
"""Turns Path of Building's mod tables into the small file the crafting helper loads.

usage: make-craft.py ModItem.lua Essence.lua bases-dir renderer/public/data/gloam/craft.json
Source: github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2, src/Data

bases-dir: every file but coin, fishing, flask, incursionlimb and traptool

The tables say where a mod can appear, not how often: every weight is 0 or 1.
"""
import glob, json, re, sys

mods_f, ess_f, bases_dir, out = sys.argv[1:5]
STR = r'"((?:[^"\\]|\\.)*)"'
strings = lambda s: re.findall(STR, s)

mods, ids, used = [], {}, set()
for line in open(mods_f, encoding="utf8"):
    m = re.match(r'\s*\["([^"]+)"\] = \{ type = "(Prefix|Suffix)", affix = "([^"]*)", (.*?), statOrder = \{.*?level = (\d+), group = "([^"]+)", (?:families = \{([^}]*)\}, )?weightKey = \{([^}]*)\}, weightVal = \{([^}]*)\}', line)
    if not m: continue
    mid, side, affix, lines, level, group, family, keys, vals = m.groups()
    keys, vals = strings(keys), [int(v) for v in vals.replace(" ", "").split(",") if v]
    # genesis tree mods only come from the genesis tree
    spawn = [(k, v) for k, v in zip(keys, vals) if not k.startswith("genesis_")]
    if not any(v for _, v in spawn) and not mid.startswith("Essence"): continue
    while spawn and not spawn[-1][1]: spawn.pop()
    used |= {k for k, _ in spawn}
    ids[mid] = len(mods)
    mods.append([side[0].lower(), group, int(level), affix, strings(lines),
                 [k if v else "!" + k for k, v in spawn]])

bases, sets = {}, []
for f in sorted(glob.glob(bases_dir + "/*.lua")):
    for block in open(f, encoding="utf8").read().split("\nitemBases[")[1:]:
        name = re.search(r'\n\tname = "([^"]+)"', block)
        kind = re.search(r'\n\ttype = "([^"]+)"', block)
        tags = re.search(r"\n\ttags = \{([^}]*)\}", block)
        if not (name and kind and tags): continue
        t = sorted(set(re.findall(r"(\w+) = true", tags[1])) & used)
        entry = [kind[1], t]
        if entry not in sets: sets.append(entry)
        bases.setdefault(name[1], sets.index(entry))

essences, swap = [], []
# the essence table writes some kinds differently from the bases
KIND = {"Warstaff": "Quarterstaff", "TowerShield": "Tower Shield", "CrestShield": "Crest Shield"}
for line in open(ess_f, encoding="utf8"):
    m = re.search(r'name = "([^"]+)".*?mods = \{(.*)\}, \},?', line)
    if not m or "the Abyss" in m[1] or "the Breach" in m[1]: continue
    on = {KIND.get(k, k): ids[v] for k, v in re.findall(r'\["([^"]+)"\] = "([^"]+)"', m[2]) if v in ids}
    # the Perfect and special ones go on a rare item and swap out a random mod
    swaps = not re.match(r"(Lesser |Greater )?Essence of (?!Hysteria|Delirium|Horror|Insanity)", m[1])
    if on: (swap if swaps else essences).append([m[1], on])

json.dump({"mods": mods, "bases": bases, "sets": sets, "essences": essences, "swap": swap},
          open(out, "w", encoding="utf8"), ensure_ascii=False, separators=(",", ":"))
print(len(mods), "mods", len(bases), "bases", len(sets), "sets", len(essences), "essences", len(swap), "that swap")
