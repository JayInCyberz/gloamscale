#!/usr/bin/env python3
"""What an Orb of Sacrifice turns each corruption enchantment into.

usage: make-sacrifice.py mods.json renderer/src/web/gloam/sacrifice-data.ts
Source: https://raw.githubusercontent.com/repoe-fork/poe2/master/data/mods.json
"""
import json, re, sys

mods = json.load(open(sys.argv[1], encoding="utf8"))
def said(mod):
    text = re.sub(r"\[(?:[^|\]]*\|)?([^\]]*)\]", r"\1", mod["text"])
    return " ".join(text.split())
rows, jewels = {}, {}
for name, mod in mods.items():
    if not name.startswith("Corruption") or name.startswith("CorruptionUpgrade"): continue
    up = mods.get("CorruptionUpgrade" + name[len("Corruption"):])
    if not up or not mod.get("text") or not up.get("text"): continue
    to = jewels if "Jewel" in name else rows
    if to.setdefault(said(mod), said(up)) != said(up):
        sys.exit(f"{said(mod)} becomes {to[said(mod)]} or {said(up)}")
with open(sys.argv[2], "w", encoding="utf8") as f:
    f.write("// Made by tools/make-sacrifice.py from the game's own data, github.com/repoe-fork/poe2 (MIT).\n")
    for what, name, of in (("gear", "RAISED", rows), ("a jewel", "RAISED_JEWEL", jewels)):
        f.write(f"/** an enchantment a Vaal Orb puts on {what}, and what an Orb of Sacrifice makes of it */\n")
        f.write(f"export const {name}: Record<string, string> = {json.dumps(of, ensure_ascii=False)};\n")
print(len(rows), "on gear,", len(jewels), "on jewels")
