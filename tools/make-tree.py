#!/usr/bin/env python3
"""Turns Path of Building's tree.json into the small file the Tree tab loads.

usage: make-tree.py tree.json renderer/public/data/gloam/passive-tree.json 1_0
Source: github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2, src/TreeData/<version>/tree.json
"""
import json, math, re, sys

src, out, version = sys.argv[1:4]
t = json.load(open(src))
C = t["constants"]
radii, angles = C["orbitRadii"], C["orbitAnglesByOrbit"]
nodes = {int(k): v for k, v in t["nodes"].items()}

def clean(s):
    # "[Critical|Critical Hit Chance]" shows the second half
    s = re.sub(r"\[([^\]|]*)\|([^\]]*)\]", r"\2", s)
    return re.sub(r"\[([^\]]*)\]", r"\1", s)

def kind(n):
    if n.get("isKeystone"): return "k"
    if n.get("isJewelSocket"): return "j"
    if n.get("isAttribute"): return "a"
    if n.get("isNotable"): return "n"
    if n.get("isAscendancyStart") or n.get("classesStart"): return "s"
    return ""

rows, pos = [], {}
for i, n in sorted(nodes.items()):
    if n.get("isOnlyImage"): continue
    g = t["groups"][n["group"] - 1]
    a, r = angles[n["orbit"]][n["orbitIndex"]], radii[n["orbit"]]
    x, y = g["x"] + math.sin(a) * r, g["y"] - math.cos(a) * r
    pos[i] = (x, y, n["group"], n["orbit"], g)
    row = {"i": i, "n": clean(n["name"]), "x": round(x), "y": round(y)}
    if n["stats"]: row["s"] = [clean(s) for s in n["stats"]]
    if kind(n): row["k"] = kind(n)
    if n.get("ascendancyName"): row["a"] = n["ascendancyName"]
    if n.get("classesStart"): row["c"] = n["classesStart"]
    if n.get("isFreeAllocate"): row["f"] = 1
    if n.get("unlockConstraint"): row["l"] = n["unlockConstraint"].get("ascendancy", "?")
    if n.get("isSwitchable"):
        o = {k: {"n": clean(v["name"]), "s": [clean(s) for s in v.get("stats", [])]}
             for k, v in n["options"].items() if "name" in v}
        if o: row["o"] = o
    rows.append(row)

edges, seen = [], set()
for i, n in sorted(nodes.items()):
    for c in n["connections"]:
        j = c["id"]
        key = (min(i, j), max(i, j))
        if i not in pos or j not in pos or key in seen: continue
        seen.add(key)
        (x1, y1, g1, o1, g), (x2, y2, g2, o2, _) = pos[i], pos[j]
        orbit, centre = c["orbit"], None
        if orbit and abs(orbit) < len(radii):
            r = radii[abs(orbit)]
            dx, dy = x2 - x1, y2 - y1
            d = math.hypot(dx, dy)
            if 0 < d < 2 * r:
                p = math.sqrt(r * r - d * d / 4) * (1 if orbit > 0 else -1)
                centre = (x1 + dx / 2 + p * dy / d, y1 + dy / 2 - p * dx / d)
        elif orbit == 0 and g1 == g2 and o1 == o2 and o1:
            centre = (g["x"], g["y"])
        edges.append([i, j] + ([round(centre[0]), round(centre[1])] if centre else []))

classes = {c["integerId"]: {"n": c["name"], "a": {a["internalId"]: a["name"] for a in c["ascendancies"]}}
           for c in t["classes"]}
json.dump({"version": version, "classes": classes, "nodes": rows, "edges": edges},
          open(out, "w"), separators=(",", ":"), ensure_ascii=False)
print(len(rows), "nodes", len(edges), "edges")
