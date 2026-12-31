"""Writes renderer/public/data/gloam/exchange-names.json: what the ids in GGG's
currency exchange feed are called.
usage: make-exchange-names.py <repoe-fork/poe2's data/base_items.json> <hours of the feed ...>
Get a few hours from https://web.poecdn.com/api/currency-exchange/poe2/<unix hour>
first, so that nothing traded is left out. Run again when a patch adds items."""
import json, pathlib, sys

data = pathlib.Path(__file__).parent.parent / "renderer/public/data"
bases = json.loads(pathlib.Path(sys.argv[1]).read_text())
known = set()
for line in (data / "en/items.ndjson").read_text().splitlines():
    known.add(json.loads(line).get("refName"))
traded = set()
for hour in sys.argv[2:]:
    for m in json.loads(pathlib.Path(hour).read_text())["markets"]:
        traded.update(m["market_id"].split("|"))
KINDS = ("Currency", "SoulCores", "MapFragments", "Expedition", "Ultimatum", "Heist/HeistCoin", "Pinnacle")
out = {}
for key, item in sorted(bases.items()):
    name = item["name"]
    kind = key.removeprefix("Metadata/Items/")
    if name and (key in traded or (name in known and kind.startswith(KINDS))):
        out[key] = name
missing = traded - out.keys()
assert not missing, missing
(data / "gloam/exchange-names.json").write_text(json.dumps(out, ensure_ascii=False, separators=(",", ":")))
print(len(out), "names,", len(traded), "of them traded")
