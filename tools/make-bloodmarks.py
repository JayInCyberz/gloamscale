#!/usr/bin/env python3
"""The mods a Bloodvial can put on an item, by the vial that brings them.

usage: make-bloodmarks.py mods.json renderer/src/web/gloam/bloodmarks-data.ts
Source: https://raw.githubusercontent.com/repoe-fork/poe2/master/data/mods.json
"""
import json, re, sys

VIALS = {
    "conquerors_karui_mod": "Bloodvial of Komaki",
    "conquerors_ezomyte_mod": "Bloodvial of Eldra",
    "conquerors_maraketh_mod": "Bloodvial of Rithva",
    "conquerors_vampire_mod": "Bloodvial of Sevira",
}
rows = []
for mod in json.load(open(sys.argv[1], encoding="utf8")).values():
    if mod["domain"] != "conquerors" or not mod.get("text"): continue
    tags = [w["tag"] if w["weight"] else "!" + w["tag"] for w in mod["spawn_weights"]]
    while tags and tags[-1][0] == "!": tags.pop()
    vials = [VIALS[t] for t in mod["implicit_tags"] if t in VIALS]
    if not tags or not vials: continue
    text = re.sub(r"\[(?:[^|\]]*\|)?([^\]]*)\]", r"\1", mod["text"])
    # the game fills in a name here
    text = text.replace("Legacy of Legacy of &lt;Utility Flask&gt;", "One random Legacy, as on Mageblood")
    # a line the game only wraps goes on with a small letter
    text = re.sub(r"\n(?=[a-z])", " ", text)
    text = re.sub(r"\((-\d+)-(\d+)\)", r"(\1 to \2)", text)
    rows.append([vials, text.split("\n"), tags])
rows.sort(key=lambda r: (r[0], r[2], r[1]))
with open(sys.argv[2], "w", encoding="utf8") as f:
    f.write("// Made by tools/make-bloodmarks.py, don't edit by hand.\n")
    f.write("/** [vials that bring it, its lines, the base tags it can land on; \"!\" = not on these] */\n")
    f.write("export const BLOODMARKS: Array<[string[], string[], string[]]> = ")
    f.write(json.dumps(rows, ensure_ascii=False) + ";\n")
print(len(rows), "mods")
