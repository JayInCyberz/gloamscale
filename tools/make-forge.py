#!/usr/bin/env python3
"""What the Verisium Anvil makes of a plain base: its Runic Ward, its defences, the cost.

usage: make-forge.py PathOfBuilding-PoE2/src pages-dir renderer/src/web/gloam/forge-data.ts
pages-dir: poe2db.tw/us/Verisium and /Exceptional_Verisium as Verisium.html and
Exceptional_Verisium.html, which have the cost
"""
import glob, html, json, re, sys

src, pages, out = sys.argv[1:4]
bases = {}
kinds = {}  # name -> every base of that name, for the uniques
for path in glob.glob(src + "/Data/Bases/*.lua"):
    for block in open(path, encoding="utf8").read().split("\nitemBases[")[1:]:
        block = block.split("\n}")[0]
        name = re.search(r'\n\tname = "([^"]+)"', block)
        armour = re.search(r"\n\tarmour = \{([^}]*)\}", block)
        weapon = re.search(r"\n\tweapon = \{([^}]*)\}", block)
        built = re.search(r'\n\timplicit = "([^"]*)"', block)
        level = re.search(r"\n\treq = \{[^}]*level = (\d+)", block)
        if name:
            stats = armour or weapon
            kinds.setdefault(name[1], []).append({
                "id": re.match(r'"([^"]+)"', block)[1],
                "stats": {k: float(v) for k, v in re.findall(r"(\w+) = ([\d.]+)", stats[1])} if stats else {},
                "built": built[1].split("\\n") if built else [],
                "level": int(level[1]) if level else 0,
            })
        if name and armour:
            n = dict(re.findall(r"(\w+) = ([\d.]+)", armour[1]))
            had = bases.setdefault(name[1], n)
            # one name, several bases: the first is the plain one
of = lambda name: [int(float(bases[name].get(k, 0))) for k in ("Armour", "Evasion", "EnergyShield", "Ward")]

STATS = [("Armour",), ("Evasion",), ("EnergyShield",), ("Ward",), ("PhysicalMin", "PhysicalMax"),
         ("ColdMin", "ColdMax"), ("FireMin", "FireMax"), ("LightningMin", "LightningMax"),
         ("ChaosMin", "ChaosMax"), ("CritChanceBase",), ("AttackRateBase",), ("BlockChance",)]
def num(x): return int(x) if x == int(x) else x
def change(a, b):
    """[which of STATS, now, then] where they differ"""
    out = []
    for i, keys in enumerate(STATS):
        now, then = ([num(s.get(k, 0)) for k in keys] for s in (a, b))
        if now != then: out.append([i, *("-".join(map(str, x)) for x in (now, then))])
    return out
def letters(s): return re.sub(r"[^a-z0-9.]", "", s.lower().replace("\u2014", "-"))
CRESTS = ["Medved's Crest of the Circle", "Vorana's Crest of the Scythe", "Uhtred's Crest of the Chalice", "Olroth's Crest of the Sun"]
def unique(made, parts, text):
    """A unique's recipe: [name, base, made, its id, Verisium, Exceptional, crest, what changes, implicits]"""
    base = max((b for b in kinds if parts[0].endswith(" " + b)), key=len, default=None)
    if not base or made not in kinds or parts[0].startswith("["): return None
    costs = {p.rsplit(" ", 1)[0]: int(p.rsplit(" ", 1)[1]) for p in parts[1:]}
    crest = [c for c in costs if c in CRESTS]
    if len(crest) != 1 or set(costs) - set(CRESTS) - {"Verisium", "Exceptional Verisium"}: return None
    said = letters(text)
    flat = text.replace(" ", "")
    def fits(b):
        """how much of what the page says is this base's: its lines, then its numbers"""
        lines = sum(len(l) if letters(l) in said else -len(l) for l in b["built"])
        stats = ["-".join(str(num(b["stats"][k])) for k in keys) for keys in STATS if keys[0] in b["stats"]]
        return lines + sum(1 if x in flat else -1 for x in stats) / 10 + (f"Level{b['level']}" in flat) / 100
    good = sorted(((fits(b), b["id"], b) for b in kinds[made]), key=lambda g: g[0])
    # two as good as each other: no telling which
    if len(good) > 1 and good[-1][0] == good[-2][0]: return None
    b, a = good[-1][2], kinds[base][0]
    return [parts[0][:-len(base) - 1], base, made, b["id"].removeprefix("Metadata/Items/"), costs.get("Verisium", 0), costs.get("Exceptional Verisium", 0),
            CRESTS.index(crest[0]), change(a["stats"], b["stats"]), [l for l in b["built"] if l not in a["built"]], [l for l in a["built"] if l not in b["built"]]]

rows, odd, uniques = {}, [], []
for metal in ("Verisium", "Exceptional_Verisium"):
    page = open(f"{pages}/{metal}.html", encoding="utf8").read()
    for card in page.split('<div class="col">')[1:]:
        m = re.search(r"Runeforging: (.*?)</div>", card, re.S)
        if not m: continue
        made = html.unescape(re.sub(r"<[^>]+>", "", card.split("</a>")[0])).strip()
        parts = [" ".join(html.unescape(re.sub(r"<[^>]+>", " ", p)).split()) for p in m[1].split(", ")]
        # uniques bring a name of their own before the base, and ask for a Crest
        if len(parts) != 2 or made != "Runeforged " + parts[0]:
            if "Crest" in parts[-1]:
                u = unique(made, parts, html.unescape(re.sub(r"<[^>]+>", "", card.split("Runeforging:")[0])))
                if not u: odd.append((made, parts))
                elif u[1] != u[2] and u not in uniques: uniques.append(u)
            continue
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
    f.write("export const CRESTS = " + json.dumps(CRESTS) + ";\n")
    f.write("/** name, base now, base then, its id, Verisium, Exceptional Verisium, which Crest, what\n")
    f.write(" * changes (which stat, now, then), what is built in then and not now, and what goes */\n")
    f.write("export type UniqueRow = [string, string, string, string, number, number, number, Array<[number, string, string]>, string[], string[]];\n")
    f.write("export const UNIQUES: UniqueRow[] = [\n" + "".join("  " + json.dumps(u, ensure_ascii=False) + ",\n" for u in sorted(uniques, key=lambda u: u[:2])) + "];\n")
print(len(uniques), "recipes of uniques;", len(rows), "bases;", len(odd), "not understood", odd[:5])
