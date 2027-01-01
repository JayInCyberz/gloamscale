#!/usr/bin/env python3
"""Adds currency, runes and keys that the item list lacks but the exchange trades,
so that a copy of one can be read. Run after the item list was renewed for a patch,
and after make-exchange-names.py. Then make-art.py finds the missing pictures.

usage: add-names.py base_items.json
Source: raw.githubusercontent.com/repoe-fork/poe2/master/data/base_items.json
"""
import json, pathlib, re, sys

data = pathlib.Path(__file__).parent.parent / "renderer/public/data"
path = data / "en/items.ndjson"
traded = set(json.loads((data / "gloam/exchange-names.json").read_text()).values())
rows, art = {}, {}
for line in path.read_text().splitlines():
    row = json.loads(line)
    if row["namespace"] == "ITEM": rows[row["refName"]] = row
    art.setdefault(row.get("icon", "").split("/")[-1], row.get("icon"))
KIND = {"StackableCurrency": "Currency", "SoulCore": "SoulCore", "VaultKey": "VaultKey"}
# the trade site's own names, where they aren't just the name in small letters
TAG = [(r"^Thaumaturgic Flux \(Level (\d+)\)$", r"thaumaturgic-flux-\1"), (r"^Zarokh's Reliquary Key: (.+)$", r"\1")]
# what the smaller rune of a kind gives, read on poe2db.tw/us/Lesser_Charging_Rune
SMALLER = {"Lesser Charging Rune": ("Charging Rune", [8])}
added = []
for item in json.loads(pathlib.Path(sys.argv[1]).read_text()).values():
    name, kind = item["name"], KIND.get(item["item_class"])
    if name not in traded or name in rows or not kind or item["release_state"] != "released" or "[DNT" in name: continue
    tag = name
    for was, now in TAG: tag = re.sub(was, now, tag)
    tag = re.sub(r"[^a-z0-9]+", "-", tag.lower().replace("'", "")).strip("-")
    row = {"name": name, "refName": name, "namespace": "ITEM", "icon": art.get(pathlib.Path(item["visual_identity"]["dds_file"]).stem + ".png", "%NOT_FOUND%"),
           "tags": [t for t in item["tags"] if t not in ("currency", "default")], "tradeTag": tag,
           "craftable": {"category": kind}, "w": item["inventory_width"], "h": item["inventory_height"]}
    if name in SMALLER:
        like, values = SMALLER[name]
        row["augment"] = [{**a, "values": values} for a in rows[like]["augment"]]
    rows[name] = row
    added.append(row)
with path.open("a") as f:
    for row in added: f.write(json.dumps(row, ensure_ascii=False) + "\n")
print("added", ", ".join(r["name"] for r in added) or "nothing")
