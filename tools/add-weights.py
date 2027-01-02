#!/usr/bin/env python3
"""Puts how often each mod comes up into craft.json, and the mods only an Abyss bone brings.

usage: add-weights.py pages-dir renderer/public/data/gloam/craft.json
pages-dir: poe2db.tw/us/<kind>, one file for each kind of item, Daggers.html and so on

The game's files don't say it. poe2db shows what players measured: thousands of
recombined items, compiled by Krakenbul of the Prohibited Library Discord. The
numbers are steps (1000, 500, 250), not exact. Run it after make-craft.py and
make-alloys.py. A mod nobody measured gets what its place among the tiers mostly means.
A third argument writes what was found there, and leaves craft.json alone.
"""
import collections, glob, html, json, os, re, statistics, sys

pages, out = sys.argv[1:3]
data = json.load(open(out, encoding="utf8"))

def plain(text):
    text = html.unescape(re.sub(r"<[^>]+>", " ", text)).replace("\u2014", "-").replace("\u2013", "-")
    return re.sub(r"[^a-z0-9.%-]", "", text.lower())

found = collections.defaultdict(dict)
lords = {}
for f in sorted(glob.glob(pages + "/*.html")):
    s = open(f, encoding="utf8").read()
    i = s.find("new ModsView(")
    if i < 0: continue
    view = json.JSONDecoder().raw_decode(s[i + 13:])[0]
    page = os.path.basename(f)[:-5]
    for m in view.get("normal") or []:
        side = {"1": "p", "2": "s"}.get(str(m["ModGenerationTypeID"]))
        w = int(float(m.get("DropChance") or 0))
        if side and w: found[side, int(m["Level"]), plain(m["str"])][page] = w
    for m in view.get("desecrated") or []:
        side = {"1": "p", "2": "s"}[str(m["ModGenerationTypeID"])]
        family = m["ModFamilyList"]
        if isinstance(family, str): family = re.findall(r"'([^']+)'", family)
        lines = [" ".join(html.unescape(re.sub(r"<[^>]+>", "", x)).replace("\u2014", "-").split())
                 for x in re.split(r"<br\s*/?>", m["str"])]
        key = side, (family or [re.sub(r"[^A-Za-z]", "", lines[0])])[0], int(m["Level"]), m["Name"], tuple(x for x in lines if x)
        lords.setdefault(key, set()).add(page)
if len(sys.argv) > 3:
    json.dump([[*k, v] for k, v in found.items()], open(sys.argv[3], "w"))

# a 1 says "it can come up, nobody counted it"
KINDS = {"Staves": "Staff", "Foci": "Focus", "Quarterstaves": "Quarterstaff", "Body_Armours": "Body Armour",
         "Boots": "Boots", "Gloves": "Gloves"}
def sets_of(page):
    kind, attr = re.match(r"(.+?)((?:_(?:str|dex|int))*)$", page).groups()
    kind = KINDS.get(kind) or kind.replace("_", " ").removesuffix("s")
    tag = attr[1:] + "_armour"
    return [i for i, (k, tags) in enumerate(data["sets"]) if k == kind and (not attr or tag in tags)]
at = {page: sets_of(page) for page in {p for got in found.values() for p in got}}
print("no such kind here:", sorted(p for p, sets in at.items() if not sets))

# the better tiers of what was counted are rarer, in about these steps
STEPS = [100, 200, 500]
tiers = collections.defaultdict(set)
for m in data["mods"]: tiers[m[0], m[1]].add(m[2])
def guess(side, group, level):
    above = sum(1 for x in tiers[side, group] if x > level)
    if len(tiers[side, group]) < 3: return 500
    return STEPS[above] if above < len(STEPS) else 1000

counted = guessed = 0
for m in data["mods"]:
    side, group, level, name, lines, on = m[:6]
    del m[6:]
    got = {p: w for p, w in found.get((side, level, plain("".join(lines))), {}).items() if w > 1}
    counted += bool(got)
    guessed += not got
    w = round(statistics.median(got.values())) if got else guess(side, group, level)
    m.append(w)
    own = {str(i): x for p, x in sorted(got.items()) for i in at[p] if x != w}
    if own: m.append(own)
data["lords"] = [[*key[:4], list(key[4]), sorted({i for p in on for i in (at.get(p) or sets_of(p))})]
                 for key, on in sorted(lords.items())]
data["lords"] = [m for m in data["lords"] if m[5]]  # traps are not in the game yet
print(len(data["lords"]), "only from bones")
print(counted, "counted,", guessed, "guessed by their place among the tiers")
if len(sys.argv) < 4:
    json.dump(data, open(out, "w", encoding="utf8"), ensure_ascii=False, separators=(",", ":"))
