#!/usr/bin/env python3
"""Turns the game's list of areas into the small file the "Right now" box loads.

usage: make-zones.py world_areas.json WorldAreas.lua renderer/public/data/gloam/zones.json 1.0.1.2.3
Sources: github.com/repoe-fork/poe2 (MIT), data/world_areas.json; the names of
the bosses from Path of Building (MIT), src/Data/WorldAreas.lua
"""
import json, re, sys

areas, lua, out, version = sys.argv[1:5]
A = json.load(open(areas))
text = open(lua, encoding="utf-8").read()
BOSSES = {}
for m in re.finditer(r'^worldAreas\["([^"]+)"\] = \{\n(.*?)^\}', text, re.S | re.M):
    b = re.search(r"bossVarieties = \{(.*?)\n\t\}", m[2], re.S)
    if b:
        names = re.findall(r'"((?:[^"\\]|\\.)*)"', b[1])
        BOSSES[m[1]] = list(dict.fromkeys(n for n in names if "DNT" not in n))

SKIP = re.compile(r"DNT|^NULL$|WorldMap|Filming|^Design|^Programming|Login|^G_login|^BlackTest|^CharacterSelect")
zones = {}
for id, a in A.items():
    if SKIP.search(id) or SKIP.search(a["name"]) or not a["name"]:
        continue
    town = a["is_town"] or id in ("G_Endgame_Town", "CurrentTown")
    hideout = "hideout" in id.lower() and not id.startswith("MapHideout")
    z = {"n": a["name"]}
    if town or hideout:
        z["t"] = 1
    if a["act"] <= 6 and not hideout:
        z["a"] = a["act"]
    if BOSSES.get(id):
        z["b"] = BOSSES[id]
    if a["has_waypoint"] and "a" in z and not town:
        z["w"] = 1
    # the log writes them in small letters
    zones[id.lower()] = z
json.dump({"version": version, "zones": zones}, open(out, "w"), ensure_ascii=False, separators=(",", ":"), sort_keys=True)
maps = [k for k in zones if k.startswith("map")]
print(len(zones), "areas,", len(maps), "maps,", sum("b" in zones[k] for k in maps), "of them with a boss")
print("no boss:", [k for k in maps if "b" not in zones[k]])
