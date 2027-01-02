#!/usr/bin/env python3
"""What a Liquid Emotion puts on a jewel, and the mods only a Preserved Cranium brings.

usage: make-liquids.py pages-dir renderer/src/web/gloam/liquid-data.ts
pages-dir: poe2db.tw/us/<jewel> as Ruby.html, Emerald.html, Sapphire.html and Diamond.html
"""
import html, json, re, sys

pages, out = sys.argv[1:3]
JEWELS = ["Ruby", "Emerald", "Sapphire", "Diamond"]

def lines(text):
    got = []
    for part in re.split(r"<br\s*/?>", text):
        part = html.unescape(re.sub(r"<[^>]+>", "", part)).replace("\u2014", "-").replace("\u2013", "-")
        part = " ".join(part.split())
        # the one line the page has no words for
        part = re.sub(r"^minion area of effect \+% \[(\d+),(\d+)\]$", r"Minions have (\1-\2)% increased Area of Effect", part)
        if part: got.append(part)
    return got

liquids, bones = {}, []
for jewel in JEWELS:
    page = open(f"{pages}/{jewel}.html", encoding="utf8").read()
    view = json.JSONDecoder().raw_decode(page[page.index("new ModsView(") + 13:])[0]
    side = lambda m: {"1": "p", "2": "s"}[str(m["ModGenerationTypeID"])]
    for m in view["liquid"]:
        name = " ".join(re.sub(r"<[^>]+>", "", m["Name"]).split())
        liquids.setdefault(name, []).append([jewel, side(m), lines(m["str"])[0]])
    own = [[side(m), lines(m["str"])] for m in view["desecrated"]]
    if bones and bones != own: sys.exit(f"{jewel} has other bone mods than the rest")
    bones = own

with open(out, "w", encoding="utf8") as f:
    f.write("// Made by tools/make-liquids.py from poe2db.tw, don't edit by hand.\n")
    f.write('type Side = "p" | "s";\n')
    f.write("/** Liquid Emotion: [jewel, side, the line it puts there] */\n")
    f.write("export const LIQUIDS: Record<string, Array<[string, Side, string]>> = ")
    f.write(json.dumps(liquids, ensure_ascii=False) + ";\n")
    f.write("/** [side, lines] of what only a Preserved Cranium brings, the same on every jewel */\n")
    f.write("export const CRANIUM: Array<[Side, string[]]> = ")
    f.write(json.dumps(bones, ensure_ascii=False) + ";\n")
print(len(liquids), "liquids,", len(bones), "bone mods")
