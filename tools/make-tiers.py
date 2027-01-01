#!/usr/bin/env python3
"""Every mod a kind of gear can roll, with the tiers and what each gives, best
first; what only comes off an abyssal bone goes last. Redo with each patch.

usage: make-tiers.py mods.json base_items.json > renderer/public/data/gloam/tiers.json
Source: raw.githubusercontent.com/repoe-fork/poe2/master/data
"""
import json, re, sys

mods, bases = (json.load(open(p)) for p in sys.argv[1:3])
KINDS = {"Ring": "Rings", "Amulet": "Amulets", "Belt": "Belts", "Helmet": "Helmets", "Body Armour": "Body Armours",
         "Boots": "Boots", "Gloves": "Gloves", "TowerShield": "Tower Shields", "Targe": "Targes", "CrestShield": "Crest Shields",
         "Buckler": "Bucklers", "Focus": "Foci", "Quiver": "Quivers", "Dagger": "Daggers", "Claw": "Claws", "Bow": "Bows",
         "Crossbow": "Crossbows", "Spear": "Spears", "Flail": "Flails", "Wand": "Wands", "Staff": "Staves",
         "Warstaff": "Quarterstaves", "Sceptre": "Sceptres", "Talisman": "Talismans", "One Hand Sword": "One Hand Swords",
         "Two Hand Sword": "Two Hand Swords", "One Hand Axe": "One Hand Axes", "Two Hand Axe": "Two Hand Axes",
         "One Hand Mace": "One Hand Maces", "Two Hand Mace": "Two Hand Maces", "Jewel": "Jewels"}
RANGE = re.compile(r"\((-?[\d.]+)-(-?[\d.]+)\)|(?<![\w.])-?\d+(?:\.\d+)?")

tags = {}
for b in bases.values():
    if b["release_state"] == "released" and b["item_class"] in KINDS:
        tags.setdefault(KINDS[b["item_class"]], set()).add(tuple(b["tags"]))

def rolls_on(mod, kinds):
    for have in kinds:
        weight = next((s["weight"] for s in mod["spawn_weights"] if s["tag"] in have), 0)
        if weight: return True
    return False

def read(text):
    """ "+(5-8) to [Strength|Strength]" -> "# to Strength", [[5, 8]] """
    text = re.sub(r"\[(?:[^\]|]*\|)?([^\]]*)\]", r"\1", text)
    gives = []
    def one(m):
        lo, hi = (m[1], m[2]) if m[1] else (m[0], m[0])
        gives.append(sorted([float(lo), float(hi)]))
        return "#"
    return re.sub(r"\+#", "#", RANGE.sub(one, text)), gives

out = {}
for kind in KINDS.values():
    rows = {}
    for domain in ("misc" if kind == "Jewels" else "item", "desecrated"):
        known = {text for _, text in rows}
        for mod in mods.values():
            side = {"prefix": "p", "suffix": "s"}.get(mod["generation_type"])
            if mod["domain"] != domain or not side or not mod.get("text") or not rolls_on(mod, tags.get(kind, ())): continue
            text, gives = read(mod["text"])
            # the usual mod of the same words comes first
            if text in known and domain == "desecrated": continue
            tier = [mod["required_level"], mod["name"], gives]
            tiers = rows.setdefault((side, text), [])
            if tier not in tiers: tiers.append(tier)
    out[kind] = [[side, text, sorted(tiers, key=lambda t: (-t[0], [-g[0] for g in t[2]]))] for (side, text), tiers in rows.items()]
print(json.dumps(out, ensure_ascii=False, separators=(",", ":")))
