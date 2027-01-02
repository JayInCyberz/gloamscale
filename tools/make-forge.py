#!/usr/bin/env python3
"""What the Verisium Anvil makes of a plain base: its Runic Ward, its defences, the cost.

usage: make-forge.py PathOfBuilding-PoE2/src pages-dir renderer/src/web/gloam/forge-data.ts
pages-dir: poe2db.tw/us/Verisium and /Exceptional_Verisium as Verisium.html and
Exceptional_Verisium.html, which have the cost
"""
import glob, html, json, re, sys

src, pages, out = sys.argv[1:4]
bases = {}
for path in glob.glob(src + "/Data/Bases/*.lua"):
    for block in open(path, encoding="utf8").read().split("\nitemBases[")[1:]:
        name = re.search(r'\n\tname = "([^"]+)"', block)
        armour = re.search(r"\n\tarmour = \{([^}]*)\}", block)
        if name and armour:
            n = dict(re.findall(r"(\w+) = ([\d.]+)", armour[1]))
            had = bases.setdefault(name[1], n)
            # one name, several bases: the first is the plain one
of = lambda name: [int(float(bases[name].get(k, 0))) for k in ("Armour", "Evasion", "EnergyShield", "Ward")]

rows, odd = {}, []
for metal in ("Verisium", "Exceptional_Verisium"):
    page = open(f"{pages}/{metal}.html", encoding="utf8").read()
    for card in page.split('<div class="col">')[1:]:
        m = re.search(r"Runeforging: (.*?)</div>", card, re.S)
        if not m: continue
        made = html.unescape(re.sub(r"<[^>]+>", "", card.split("</a>")[0])).strip()
        parts = [" ".join(html.unescape(re.sub(r"<[^>]+>", " ", p)).split()) for p in m[1].split(", ")]
        # uniques bring a name of their own before the base, and ask for a Crest
        if len(parts) != 2 or made != "Runeforged " + parts[0]: continue
        cost = re.fullmatch(re.escape(metal.replace("_", " ")) + r" (\d+)", parts[1])
        if not cost or made not in bases or parts[0] not in bases: odd.append((made, parts)); continue
        if not of(made)[3]: continue
        rows.setdefault(parts[0], [int(cost[1]), metal.startswith("E"), of(parts[0])[:3], of(made)])
with open(out, "w", encoding="utf8") as f:
    f.write("// Made by tools/make-forge.py from Path of Building's tables (MIT) and poe2db.tw.\n")
    f.write("/** base: what it costs, whether in Exceptional Verisium, its armour, evasion and\n")
    f.write(" * energy shield now, and those forged, with the Runic Ward last */\n")
    f.write("export const FORGED: Record<string, [number, boolean, number[], number[]]> = ")
    f.write(json.dumps(dict(sorted(rows.items())), ensure_ascii=False) + ";\n")
print(len(rows), "bases;", len(odd), "not understood", odd[:5])
