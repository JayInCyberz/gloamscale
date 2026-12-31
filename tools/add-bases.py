"""Adds bases that the item list lacks to renderer/public/data/en/items.ndjson, from
Path of Building for PoE2. A piece with an unknown base can't be read at all.
usage: add-bases.py <PathOfBuilding-PoE2's src/Data/Bases>
Run after the item list was renewed for a patch."""
import json, pathlib, re, sys

path = pathlib.Path(__file__).parent.parent / "renderer/public/data/en/items.ndjson"
lines = path.read_text().splitlines()
rows = {}
for line in lines:
    row = json.loads(line)
    if row["namespace"] == "ITEM":
        rows.setdefault(row.get("refName"), row)
KINDS = {"Gloves": (2, 2), "Boots": (2, 2), "Helmet": (2, 2), "Body Armour": (2, 3)}
new = {}
for file in sorted(pathlib.Path(sys.argv[1]).glob("*.lua")):
    for body in re.findall(r"^itemBases\[.*?\n\}", file.read_text(), re.M | re.S):
        name = re.search(r'\tname = "(.*?)"', body)[1]
        if name in rows or name in new:
            continue
        # the smith's versions differ in the numbers on them only, which the piece itself tells
        plain = re.sub(r"^Rune(forged|mastered) ", "", name)
        if plain != name and plain in rows:
            new[name] = (plain, {**rows[plain], "name": name, "refName": name,
                                 "tags": [*rows[plain].get("tags", []), "runeforged"]})
        elif "Fists of Stone" in name:
            # the Martial Artist's gloves turn into these
            kind = re.search(r'\ttype = "(.*?)"', body)[1]
            w, h = KINDS[kind]
            tags = re.findall(r"(\w+_armour|runeforged) = true", body)
            new[name] = (None, {"name": name, "refName": name, "namespace": "ITEM", "icon": "%NOT_FOUND%",
                                "tags": tags, "craftable": {"category": kind}, "w": w, "h": h})
out = []
for line in lines:
    out.append(line)
    row = json.loads(line)
    if row["namespace"] == "ITEM":
        for name, (plain, add) in new.items():
            if plain == row.get("refName"):
                out.append(json.dumps(add, ensure_ascii=False))
                new[name] = (plain, None)
out += [json.dumps(add, ensure_ascii=False) for _, add in new.values() if add]
path.write_text("\n".join(out) + "\n")
print("added", ", ".join(new))
