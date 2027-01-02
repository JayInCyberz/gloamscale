#!/usr/bin/env python3
"""Adds the Alloys to the crafting file: each puts one sure mod on a rare item.

usage: make-alloys.py mods.json pages-dir renderer/public/data/gloam/craft.json
Run it after make-craft.py, which writes that file anew. Once more is fine too.

mods.json: raw.githubusercontent.com/repoe-fork/poe2/master/data/mods.json
pages-dir: poe2db.tw/us/<Name> of every Alloy, saved as <Name>.html. Their table
says which kind of item gets which mod, which mods.json doesn't.
"""
import glob, html, json, os, re, sys

mods_f, pages, out = sys.argv[1:4]
KIND = {
    "Foci": "Focus", "Staves": "Staff", "Quarterstaves": "Quarterstaff",
    "Body Armours": "Body Armour", "Helmets": "Helmet", "Gloves": "Gloves",
    "Boots": "Boots", "Traps": "TrapTool", "Crossbows": "Crossbow",
}
plain = lambda t: re.sub(r"\[(?:[^\]|]*\|)?([^\]]*)\]", r"\1", t)
# letters and digits in any order: the two sites space a mod differently, and
# turn the two lines of some around
key = lambda t: "".join(sorted(re.sub(r"[^a-z0-9]", "", t.lower())))

alloy = {}
for mid, m in json.load(open(mods_f, encoding="utf8")).items():
    if mid.startswith("Alloy") and m["generation_type"] in ("prefix", "suffix"):
        assert alloy.setdefault(key(plain(m["text"])), (mid, m))[0] == mid, mid

data = json.load(open(out, encoding="utf8"))
kinds = {k for k, _ in data["sets"]}
# take out what an earlier run put in; it always stands at the end
first = next((i for i, m in enumerate(data["mods"]) if m[3] == "Alloy"), len(data["mods"]))
data["mods"] = data["mods"][:first]
data["swap"] = [s for s in data["swap"] if not s[0].endswith("Alloy")]

# the two essences of 1.0.1 aren't in Essence.lua; their mods are in the file.
# Which kind gets which: poe2db.tw/us/Bloodbound_Essence, read on 2 January 2027
CASTER = ["Staff", "Wand"]
MARTIAL = ["One Hand Sword", "One Hand Axe", "One Hand Mace", "Two Hand Sword",
           "Two Hand Axe", "Two Hand Mace", "Spear", "Bow", "Quarterstaff",
           "Dagger", "Crossbow", "Flail", "Talisman"]
for name, group, on in (
    ("Essence of the Sanguar", "CorruptedBloodOnEmpoweredSpellHit", CASTER),
    ("Bloodbound Essence", "LocalCorruptedBloodOnCrit", MARTIAL),
):
    i = next(i for i, m in enumerate(data["mods"]) if m[1] == group)
    # one sentence that the game breaks in two
    data["mods"][i][4] = [" ".join(data["mods"][i][4])]
    data["swap"] = [s for s in data["swap"] if s[0] != name] + [[name, {k: i for k in on}]]

at = {}
for f in sorted(glob.glob(pages + "/*.html")):
    page = open(f, encoding="utf8").read()
    name = html.unescape(re.search(r"<title>([^<]*?Alloy)", page)[1])
    table = next(t for t in re.findall(r"<table.*?</table>", page, re.S) if "Pre/Suf" in t)
    on = {}
    for row in re.findall(r"<tr.*?</tr>", table, re.S)[1:]:
        cells = [html.unescape(re.sub(r"<[^>]+>", "", c)) for c in re.findall(r"<td.*?</td>", row, re.S)]
        kind = KIND.get(cells[0].strip()) or cells[0].strip().removesuffix("s")
        # no player has ever held a trap tool
        if kind not in kinds: assert kind == "Trap" or kind == "TrapTool", kind; continue
        found = alloy.get(key(cells[1]))
        if not found: print("  no such mod:", name, kind, cells[1]); continue
        mid, m = found
        if mid not in at:
            at[mid] = len(data["mods"])
            data["mods"].append([m["generation_type"][0], m["groups"][0], m["required_level"], "Alloy",
                                 plain(m["text"]).split("\n"), []])
        on[kind] = at[mid]
    print(name, {k: data["mods"][i][4] for k, i in on.items()})
    data["swap"].append([name, on])
json.dump(data, open(out, "w", encoding="utf8"), ensure_ascii=False, separators=(",", ":"))
