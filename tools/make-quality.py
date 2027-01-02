#!/usr/bin/env python3
"""What 20% quality adds to each skill gem, in the game's own words, from the game's
own data (github.com/repoe-fork/poe2, MIT).

    python3 tools/make-quality.py skill_gems.json skills.json

Writes renderer/src/web/gloam/quality-data.ts. Run it again after each patch.
"""
import json, pathlib, re, sys

gems, skills = (json.loads(pathlib.Path(p).read_text(encoding="utf-8")) for p in sys.argv[1:3])
out_file = pathlib.Path(__file__).parent.parent / "renderer/src/web/gloam/quality-data.ts"
FULL = 20


def clean(s):
    s = re.sub(r"\[([^\]|]*)\|([^\]]*)\]", r"\2", s)
    s = re.sub(r"\[([^\]]*)\]", r"\1", s)
    return re.sub(r"\s+", " ", s).strip()


# how the game turns a number into the one you read
BY = {"divide_by_ten": 10, "divide_by_one_hundred": 100, "milliseconds_to_seconds": 1000,
      "per_minute_to_per_second": 60, "negate": 1}
# a whole amount, where quality only adds to it or takes from it: "every 5 seconds"
WHOLE = re.compile(r"(every|at least|within|up to|total of|Consumes?|Grants you|Creates?) \{|take \{|cost an additional \{")


def amount(n, how):
    by = next((v for k, v in BY.items() if how.startswith(k)), None) if how else 1
    if by is None:
        return None
    return f"{abs(n) * FULL / 1000 / by:.2f}".rstrip("0").rstrip(".")


rows, odd = {}, {}
for key, gem in gems.items():
    name = (gem.get("base_item") or {}).get("display_name")
    short = key.rsplit("/", 1)[1]
    if not name or gem.get("gem_type") == "support" or short.startswith("Unique") or name.startswith("[DNT"):
        continue
    said = []
    for i in gem.get("grants_skills") or []:
        for st in [skills.get(i, {})] + (skills.get(i, {}).get("stat_sets") or []):
            for q in (st.get("static") or {}).get("quality_stats") or []:
                stats = q.get("stats") or {}
                text = clean(q.get("stat") or "")
                if WHOLE.search(text):
                    text = ""
                # "Explosion radius is 1.5 metres" is what it has; this is what comes on top
                text = re.sub(r"^(.+?) is (\{[^}]*\}) (metres|seconds)$",
                              lambda m: f"+{m[2]} {m[3].lower()} to {m[1]}", text)
                for k, v in stats.items():
                    text = re.sub(r"\{" + re.escape(k) + r"(?:[:/]([^}]*))?\}",
                                  lambda m: amount(v, m[1]) or m[0], text)
                if not text or "{" in text or not any(stats.values()):
                    odd.setdefault(name, q)
                elif text not in said:
                    said.append(text)
    if said and name not in rows:
        rows[name] = said
dump = lambda x: json.dumps(x, ensure_ascii=False)
out_file.write_text(
    "// Made by tools/make-quality.py from the game's own data, github.com/repoe-fork/poe2 (MIT).\n"
    "/** what 20% quality adds to each skill gem */\n"
    "export const AT_20: Record<string, string[]> = {\n"
    + "".join(f"  {dump(n)}: {dump(r)},\n" for n, r in sorted(rows.items()))
    + "};\n",
    encoding="utf-8",
)
print(len(rows), "gems;", len([n for n in odd if n not in rows]), "without words")
