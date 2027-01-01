#!/usr/bin/env python3
"""Writes what each traded currency, key and fragment does, in the game's own words,
without its markup and without how to click it. Run after add-names.py.

usage: make-says.py base_items.json
Source: raw.githubusercontent.com/repoe-fork/poe2/master/data/base_items.json
"""
import json, pathlib, re, sys

data = pathlib.Path(__file__).parent.parent / "renderer/public/data"
names = {r["refName"] for r in map(json.loads, (data / "en/items.ndjson").read_text().splitlines()) if r["namespace"] == "ITEM" and r.get("tradeTag")}
# read on poe2db.tw/us/<name>, since base_items.json has no words for them
KEYS = [
    (r"Reliquary Key", "Opens a portal at the Reliquary Vault, once."),
    (r"Calamity Fragment$", "Goes into a door of the Burning Monolith."),
]
CLICK = re.compile(r"(Right click this item (?:in your inventory )?(?:then|to) [^.]*\.|Shift click to unstack\.|This item is consumed when triggered\.)\s*")
def clean(t):
    t = re.sub(r"\[(?:[^\]|]*\|)?([^\]]*)\]", r"\1", t or "")
    t = re.sub(r"\s*\n(?=(Replaces|Modifying)\b)", ". ", t)  # a sentence of its own
    t = CLICK.sub("", re.sub(r"\s+", " ", t)).strip()
    return t + "." if t and t[-1] not in ".!" else t
out = {}
for item in json.loads(pathlib.Path(sys.argv[1]).read_text()).values():
    name, p = item["name"], item.get("properties") or {}
    if name not in names or item["release_state"] != "released" or "[DNT" in name: continue
    text = " ".join(x for x in (clean(p.get("description")), clean(p.get("directions"))) if x)
    if text.startswith("Place into an empty"): text = ""  # runes say more by themselves
    text = text or next((s for r, s in KEYS if re.search(r, name)), "")
    if text and len(text) > len(out.get(name, "")): out[name] = text
(data / "gloam/says.json").write_text(json.dumps(dict(sorted(out.items())), ensure_ascii=False, separators=(",", ":")) + "\n")
print(len(out), "of", len(names), "have words")
