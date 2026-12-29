#!/usr/bin/env python3
"""Turns the game's atlas tree export into the small file Farm > Atlas loads.

usage: make-atlas.py Atlas.json renderer/public/data/gloam/atlas-tree.json 1.0.1.2.2 2026-12-28
Source: github.com/repoe-fork/poe2 (MIT), data/passive_skill_trees/Atlas.json
"""
import json, math, re, sys

src, out, version, date = sys.argv[1:5]
t = json.load(open(src))
P = {v["hash"]: v for v in t["passives"].values()}
TREES = {
    "AtlasGenericStart": "main", "AtlasBreachStart": "breach", "AtlasRitualStart": "ritual",
    "AtlasDeliriumStart": "delirium", "AtlasAbyssStart": "abyss",
    "AtlasIncursionStart_": "temple", "AtlasExpeditionStart": "expedition",
}
# the export has no text for these, so they are worded from their stat ids
WORDS = {
    "Citadels": "Powerful bosses in City maps improve the Citadel",
    "Starkness of Heart": "Strongboxes don't change what attributes items need",
    "Outskirts": "Content bonuses spread around City maps after a Citadel",
    "Remnants": "One more Remnant in Expeditions",
    "Explosives": "One more Explosive in Expeditions",
    "Double": "25% chance for Remnants to pass on two Runic Modifiers",
    "Default": "Remnants pass on one Runic Modifier",
    "Nothing": "Remnants pass on no Runic Modifiers",
    "Minor Breach": "A Breachstone adds a Modifier to one revealed Map",
    "Speed": "Changes how Azmeri Spirits move: faster",
    "Stability": "Changes how Azmeri Spirits move: stable",
    "Desecration": "",
    "Double Desecration": "10% chance for Tier 5 Rares from Abyssal monsters to have two Desecrated Modifiers",
    "Sockets": "Tier 5 Rares from Abyssal monsters have the most Sockets",
}

def clean(s):
    # "[Critical|Critical Hit Chance]" shows the second half
    s = re.sub(r"\[([^\]|]*)\|([^\]]*)\]", r"\2", s)
    return re.sub(r"\[([^\]]*)\]", r"\1", s).replace("\n", " ").strip()

def lines(n):
    # a list stays in the sentence that opens it, other line breaks start a new one
    s = "\n".join(n["stat_text"])
    s = s.replace("be be ", "be ")  # a slip in the game's text
    s = re.sub(r"\n- ", "; ", s).replace(":; ", ": ")
    return [clean(x) for x in s.split("\n") if x.strip()]

pos, edges = {}, set()
for g in t["groups"]:
    for n in g["passives"]:
        a = 2 * math.pi * n["position_clockwise"] / t["skills_per_orbit"][n["radius"]]
        r = t["orbit_radii"][n["radius"]]
        pos[n["hash"]] = (g["x"] + math.sin(a) * r, g["y"] - math.cos(a) * r)
for g in t["groups"]:
    for n in g["passives"]:
        for c in n["connections"]:
            if c in pos: edges.add((min(c, n["hash"]), max(c, n["hash"])))
near = {h: set() for h in pos}
for a, b in edges: near[a].add(b); near[b].add(a)

options = {}
for h, n in P.items():
    if h in pos: continue
    parent, label = n["name"].split(": ", 1)
    text = " / ".join(lines(n))
    if not text or text == label:
        text = WORDS.get(label, "")
        if parent == "Cultivate the Sea": text = f"Ocean and Island areas also count as {label} areas"
    if parent == "Traveller's Woe": text = f"{label} Rituals are 100% more likely"
    options.setdefault(parent, []).append({"n": label.rstrip("."), "s": text})

trees = {}
for root in t["roots"]:
    todo, seen = [root], {root}
    for x in todo:
        for y in sorted(near[x]):
            if y not in seen: seen.add(y); todo.append(y)
    nodes = []
    for h in todo:
        n = P[h]
        row = {"i": h, "n": clean(n["name"]), "x": round(pos[h][0]), "y": round(pos[h][1])}
        if lines(n): row["s"] = lines(n)
        if n["name"] in options: row["o"] = sorted(options.pop(n["name"]), key=lambda o: o["n"])
        if h == root: row["k"] = "s"
        elif n["is_free"]: row["k"] = "f"
        elif "o" in row or n["is_keystone"]: row["k"] = "o"
        elif n["is_notable"]: row["k"] = "n"
        nodes.append(row)
    trees[TREES[P[root]["id"]]] = {"nodes": nodes, "edges": sorted(e for e in edges if e[0] in seen)}
assert not options, options
json.dump({"version": version, "date": date, "trees": trees}, open(out, "w"), ensure_ascii=False, separators=(",", ":"))
for k, v in trees.items():
    print(k, sum(n.get("k") not in ("s", "f") for n in v["nodes"]), "points,", sum(n.get("k") == "o" and "o" not in n for n in v["nodes"]), "without options")
