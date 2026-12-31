#!/usr/bin/env python3
"""Where the pictures are that GGG's image server has no address for.

usage: make-art.py <clone of repoe-fork/poe2> <clone of PathOfBuilding-PoE2> renderer/public/data
Fills in the missing `icon` of every items.ndjson, and writes gloam/tree-art.json.
Only addresses go in: the app loads the pictures while you look at them.
Sources: github.com/repoe-fork/poe2, github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2.
Redo each patch, after the item data.
"""
import base64, collections, json, os, re, subprocess, sys
from urllib.parse import quote

game, pob, out = sys.argv[1:4]
RAW = "https://raw.githubusercontent.com"
NONE = "%NOT_FOUND%"
read = lambda *p: json.load(open(os.path.join(*p), encoding="utf-8"))


def there(dds):
    return bool(dds) and os.path.exists(f"{game}/data/{webp(dds)}")


def webp(dds):
    return re.sub(r"\.dds$", ".webp", dds)


# ---- what every item looks like, by its English name
looks = collections.defaultdict(list)
for v in [*read(game, "data/base_items.json").values(), *read(game, "data/uniques.json").values()]:
    dds = (v.get("visual_identity") or {}).get("dds_file")
    if dds and dds not in looks[v["name"]]:
        looks[v["name"]].append(dds)

english = [json.loads(l) for l in open(f"{out}/en/items.ndjson", encoding="utf-8")]
signed = {}  # game file -> address on GGG's server
for d in english:
    m = re.match(r"https://web\.poecdn\.com/gen/image/([^/]+)/", d.get("icon") or "")
    if m:
        file = json.loads(base64.b64decode(m[1] + "=="))[2]["f"]
        signed.setdefault(f"Art/{file}.dds".lower(), d["icon"])


def find(name):
    for dds in looks.get(name, []):
        if dds.lower() in signed:
            return signed[dds.lower()]
    for dds in looks.get(name, []):
        if there(dds):
            return f"{RAW}/repoe-fork/poe2/master/data/{quote(webp(dds))}"
    return None


for lang in sorted(os.listdir(out)):
    path = f"{out}/{lang}/items.ndjson"
    if not os.path.exists(path):
        continue
    lines, done, left = open(path, encoding="utf-8").read().split("\n"), 0, 0
    for i, line in enumerate(lines):
        if NONE not in line:
            continue
        url = find(json.loads(line).get("refName"))
        if url:
            lines[i] = line.replace(NONE, url)
            done += 1
        else:
            left += 1
    open(path, "w", encoding="utf-8", newline="\n").write("\n".join(lines))
    print(lang, done, "filled in,", left, "left")

# ---- passive points: a layer of one of Path of Building's picture sheets
VERSION = "1_0"
tree = read(pob, f"src/TreeData/{VERSION}/tree.json")
sha = subprocess.check_output(["git", "-C", pob, "rev-parse", "HEAD"], text=True).strip()
SHEETS = ["skills_64_64_BC1.dds.zst", "skills_128_128_BC1.dds.zst"]
nodes = {}
for i, n in tree["nodes"].items():
    if n.get("classesStart"):
        continue  # a blank or "TEMP" picture: the game draws the class there
    for s, sheet in enumerate(SHEETS):
        layer = tree["ddsCoords"][sheet].get(n["icon"])
        if layer:
            nodes[i] = [s, layer - 1]
json.dump(
    {
        "from": f"{RAW}/PathOfBuildingCommunity/PathOfBuilding-PoE2/{sha}/src/TreeData/{VERSION}/",
        "sheets": SHEETS,
        "nodes": nodes,
    },
    open(f"{out}/gloam/tree-art.json", "w"),
    separators=(",", ":"),
)
print(len(nodes), "of", len(tree["nodes"]), "passive points")
