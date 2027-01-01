#!/usr/bin/env python3
"""Lines of items that are written otherwise in the game's text than in the list of
stats: a space next to a line break, a plus sign, a minus in front of the number.
Run after the list was renewed for a patch, then
node renderer/src/assets/make-index-files.mjs.

usage: add-line-forms.py
"""
import json, pathlib, re

data = pathlib.Path(__file__).parent.parent / "renderer/public/data"
PLUS = "explicit.stat_1291132817"  # +1 to Armour per Strength
MINUS = "explicit.stat_153446468"  # -1.5 seconds to Minion Revival timer
for path in sorted(data.glob("*/stats.ndjson")):
    out, changed = [], 0
    for line in path.read_text(encoding="utf-8").split("\n"):
        if not line: out.append(line); continue
        row = json.loads(line)
        was = json.dumps(row)
        for stat in row.get("stats", [row]):
            ids = [i for list_ in (stat["trade"].get("ids") or {}).values() for i in list_]
            for m in stat["matchers"]:
                for key in ("string", "advanced"):
                    if key in m: m[key] = re.sub(r" *\n *", "\n", m[key])
            def also(text):
                if not any(m["string"] == text for m in stat["matchers"]): stat["matchers"].append({"string": text})
            first = stat["matchers"][0]["string"]
            if PLUS in ids and not re.search(r"\+1", first): also(re.sub(r"1", "+1", first, count=1))
            if MINUS in ids and "-#" in first: also(first.replace("-#", "#"))
        if json.dumps(row) != was:
            changed += 1
            line = json.dumps(row, ensure_ascii=False)
        out.append(line)
    path.write_text("\n".join(out), encoding="utf-8", newline="\n")
    print(path.parent.name, changed)
