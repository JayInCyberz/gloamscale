#!/usr/bin/env python3
"""What every skill gem is, for characters of any build. From the game's own data
(github.com/repoe-fork/poe2, MIT) and Path of Building's jewel mods (MIT).

    python3 tools/make-skills.py skill_gems.json skills.json ModJewel.lua

Writes renderer/src/web/gloam/skill-data.ts and jewel-data.ts. Run it again after
each patch.
"""
import json, pathlib, re, sys

gems, skills, jewels = (pathlib.Path(p).read_text(encoding="utf-8") for p in sys.argv[1:4])
gems, skills = json.loads(gems), json.loads(skills)
here = pathlib.Path(__file__).parent.parent / "renderer/src/web/gloam"

KEEP = """Attack Spell Melee Projectile Area Minion CreatesMinion CreatesCompanion DamageOverTime
Fire Cold Lightning Chaos Physical Hit Persistent Herald Aura Mark AppliesCurse Warcry Travel
SummonsTotem ThrowsTrap Grenade Channel Meta Banner Shapeshift Cooldown Offering Buff
GrantsStealth CommandsMinions GeneratesCharges EmpowersOtherSkill""".split()


def clean(s):
    s = re.sub(r"\[([^\]|]*)\|([^\]]*)\]", r"\2", s or "")
    s = re.sub(r"\[([^\]]*)\]", r"\1", s)
    return re.sub(r"\s+", " ", s).strip()


def damage(set_, level):
    """what one hit or second of it does at this level"""
    at = (set_.get("per_level") or {}).get(str(level)) or {}
    if at.get("damage_multiplier"):
        return at["damage_multiplier"]
    for text in (at.get("stat_text") or {}).values():
        m = re.search(r"Deals ([\d.]+)(?: to ([\d.]+))? \S*(?: Damage| damage)", clean(text))
        if m:
            return (float(m[1]) + float(m[2] or m[1])) / 2
    return None


by_id = {k.rsplit("/", 1)[1]: v for k, v in gems.items()}
name_of = lambda v: (v.get("base_item") or {}).get("display_name")
rows, used = {}, set()
for key, gem in gems.items():
    name = name_of(gem)
    short = key.rsplit("/", 1)[1]
    if not name or gem.get("gem_type") == "support" or short.startswith("Unique"):
        continue
    if (gem["base_item"].get("release_state") or "") == "unreleased" or name.startswith("[DNT"):
        continue
    granted = [skills[i] for i in gem.get("grants_skills") or [] if i in skills]
    active = [s["active_skill"] for s in granted if s.get("active_skill")]
    if not active or name in rows:
        continue
    types = {t for a in active for t in a.get("types") or []}
    first = set(active[0].get("types") or [])
    # what it triggers on the side says little about the element you build for
    kinds = {"Fire", "Cold", "Lightning", "Chaos", "Physical"}
    if first & kinds:
        types -= kinds - first
    # "Consumes a Cold Infusion if possible" does not make it a cold skill
    said = clean(active[0].get("description")) or ""
    side = {k for k in kinds & types if f"{k} Infusion" in said and not re.search(rf"{k} (?!Infusion)", said)}
    if side < (kinds & types):
        types -= side
    # a reserved skill you also press counts as pressed
    if any("Persistent" not in (a.get("types") or []) and "InbuiltTrigger" not in (a.get("types") or []) for a in active):
        if "CreatesMinion" not in first:
            types.discard("Persistent")
    grows = 0
    for s in granted:
        for st in s.get("stat_sets") or []:
            low, high = damage(st, 10), damage(st, 20)
            # the skill's own hit comes first, what it triggers after
            if low and high and high > low and not grows:
                grows = (high / low) ** 0.1 - 1
    ways = []
    for ref in gem.get("recommended_supports") or []:
        n = name_of(by_id.get(ref.rsplit("/", 1)[1], {}))
        if n and n not in ways:
            ways.append(n)
    used.update(ways)
    text = clean(active[0].get("description"))
    text = " ".join(re.split(r"(?<=[.!]) ", text)[:2])
    rows[name] = [
        " ".join(t for t in KEEP if t in types),
        ",".join(active[0].get("weapon_restrictions") or []),
        round(grows, 3),
        text,
        ways,
    ]

texts = {}
for gem in gems.values():
    n = name_of(gem)
    # those no skill recommends too: a build or a drop can still have them
    out_of_game = (gem.get("base_item") or {}).get("release_state") == "unreleased"
    if n and gem.get("support_text") and (n in used or not (out_of_game or n.startswith("[DNT"))):
        texts.setdefault(n, clean(gem["support_text"]))
# the game's data marks it as not released, and Path of Building has it; at the end,
# because the skills name their supports by number
LATE = {"Oisin's Oath": "Supports any Skill that Hits, causing it to Leech Mana based on Elemental damage instead of Physical damage."}
order = sorted(n for n in texts if n not in LATE) + sorted(LATE)
texts.update(LATE)
at = {n: i for i, n in enumerate(order)}
dump = lambda x: json.dumps(x, ensure_ascii=False, separators=(",", ":"))
out = ["// Made by tools/make-skills.py from the game's own data, github.com/repoe-fork/poe2 (MIT).",
       "/** kinds, weapons it needs, damage each level adds, what it does, supports the game suggests (by number) */",
       "export type SkillRow = [string, string, number, string, number[]];",
       "export const SKILL_ROWS: Record<string, SkillRow> = {"]
for n, r in sorted(rows.items()):
    r[4] = [at[w] for w in r[4] if w in at]
    out.append(f"  {dump(n)}: {dump(r)},")
out += ["};", "/** each support and what it does, in the game's words */",
        "export const SUPPORT_ROWS: Array<[string, string]> = ["]
out += [f"  {dump([n, texts[n]])}," for n in order] + ["];", ""]
(here / "skill-data.ts").write_text("\n".join(out), encoding="utf-8")

BASE = {"strjewel": "Ruby", "dexjewel": "Emerald", "intjewel": "Sapphire"}
mods = []
for m in re.finditer(
    r'\["(\w+)"\] = \{ type = "(\w+)", affix = "[^"]*", "([^"]+)"(?:, "[^"]+")*, statOrder.*?weightKey = \{(.*?)\}, weightVal = \{(.*?)\}.*?tradeHashes = \{ \[(\d+)\]',
    jewels):
    if m[1].startswith("JewelRadius"):
        continue
    keys = re.findall(r'"(\w+)"', m[4])
    vals = [v.strip() for v in m[5].split(",") if v.strip()]
    bases = [BASE[k] for k, v in zip(keys, vals) if v != "0" and k in BASE]
    if not bases:
        continue
    top = re.search(r"(?:\([\d.]+-)?([\d.]+)\)?", m[3])
    ref = re.sub(r"[+-]?(?:\([\d.]+-[\d.]+\)|[\d.]+)", "#", m[3], count=1)
    mods.append([m[2][0].lower(), bases, f"explicit.stat_{m[6]}", ref, float(top[1])])
(here / "jewel-data.ts").write_text(
    "// Made by tools/make-skills.py from Path of Building's ModJewel.lua (MIT).\n"
    "/** side, jewels it can be on, the trade site's name for it, the line, its top roll */\n"
    'export type JewelRow = ["p" | "s", string[], string, string, number];\n'
    "export const JEWEL_ROWS: JewelRow[] = [\n" + "".join(f"  {dump(r)},\n" for r in mods) + "];\n", encoding="utf-8")
print(len(rows), "skills,", len(texts), "supports,", len(mods), "jewel mods")
