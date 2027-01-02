#!/usr/bin/env python3
"""What a level adds to each skill gem, in the game's own words, from the game's own
data (github.com/repoe-fork/poe2, MIT).

    python3 tools/make-levels.py skill_gems.json skills.json

Writes renderer/public/data/gloam/gem-levels.json: for each gem its lines with a number
that changes, as [line with {} for each of those, the numbers at level 1, 2, 3, ...].
Run it again after each patch.
"""
import json, pathlib, re, sys

gems, skills = (json.loads(pathlib.Path(p).read_text(encoding="utf-8")) for p in sys.argv[1:3])
out_file = pathlib.Path(__file__).parent.parent / "renderer/public/data/gloam/gem-levels.json"
# a gem goes to 20, and gear adds some
TOP = 25
NUMBER = re.compile(r"\d+(?:\.\d+)?")


def clean(s):
    s = re.sub(r"\[([^\]|]*)\|([^\]]*)\]", r"\2", s)
    s = re.sub(r"\[([^\]]*)\]", r"\1", s)
    return re.sub(r"\s+", " ", s).strip()


def lines(per_level):
    """the same line at every level, with the numbers that change taken out"""
    at = [(per_level.get(str(n)) or {}).get("stat_text") or {} for n in range(1, TOP + 1)]
    # a new line in the text often only breaks a long one
    at = [[clean(x) for v in t.values() for x in re.split(r"\n(?=[\[(]*[A-Z+\d])", v)] for t in at]
    if len({len(t) for t in at}) > 1:
        return
    for texts in zip(*at):
        bare = {NUMBER.sub("#", t) for t in texts}
        if len(bare) != 1:
            continue
        rows = [NUMBER.findall(t) for t in texts]
        moves = [i for i in range(len(rows[0])) if len({r[i] for r in rows}) > 1]
        if not moves:
            continue
        seen = iter(range(len(rows[0])))
        text = NUMBER.sub(lambda m: "{}" if (i := next(seen)) in moves else m[0], texts[0])
        yield [text, *[[float(r[i]) if "." in r[i] else int(r[i]) for r in rows] for i in moves]]


out = {}
for key, gem in sorted(gems.items()):
    name = (gem.get("base_item") or {}).get("display_name")
    short = key.rsplit("/", 1)[1]
    if (not name or gem.get("gem_type") == "support" or short.startswith("Unique")
            or name.startswith("[DNT") or name in out
            or gem["base_item"].get("release_state") != "released"):
        continue
    said = []
    for i in gem.get("grants_skills") or []:
        for st in skills.get(i, {}).get("stat_sets") or []:
            if (st.get("per_level") or {}).get("1"):
                said += [x for x in lines(st["per_level"]) if x not in said]
    # the cost: the first skill is the one you press
    first = skills.get((gem.get("grants_skills") or [""])[0], {}).get("per_level") or {}
    cost = [(first.get(str(n), {}).get("costs") or {}).get("Mana") for n in range(1, TOP + 1)]
    if None not in cost and len(set(cost)) > 1:
        said.append(["Costs {} Mana", cost])
    if said:
        out[name] = said
out_file.write_text(json.dumps(out, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
print(len(out), "gems,", out_file.stat().st_size // 1024, "KB")
