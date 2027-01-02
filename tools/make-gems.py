#!/usr/bin/env python3
"""Which uncut gem each support is cut from, which skills come from a gem and
what attributes they lean on,
from Path of Building's data (MIT).

    python3 tools/make-gems.py path/to/PathOfBuilding-PoE2/src/Data/Gems.lua

The supports' files are read from the folder Skills beside it.

Writes renderer/src/web/gloam/gem-data.ts. Run it again after each patch.
"""
import json, pathlib, re, sys

text = pathlib.Path(sys.argv[1]).read_text(encoding="utf-8")
out = {}
skills = set()
attrs = {}
for block in re.findall(r'\n\t\["Metadata/Items/Gems?/[^"]+"\] = \{(.*?)\n\t\},', text, re.S):
    name = re.search(r'\bname = "([^"]+)"', block)
    tier = re.search(r"\bTier = (\d+)", block)
    kind = re.search(r'\bgemType = "([^"]+)"', block)
    if name and tier and kind and kind.group(1) == "Support" and 1 <= int(tier.group(1)) <= 5:
        out.setdefault(name.group(1), int(tier.group(1)))
    if name and kind and kind.group(1) != "Support":
        skills.add(name.group(1))
        req = [int(m.group(1)) if (m := re.search(rf"\breq{a} = (\d+)", block)) else 0 for a in ("Str", "Dex", "Int")]
        if any(req):
            attrs.setdefault(name.group(1), req)
# what a support adds to the Spirit its skill takes
spirit = {}
for a in ("str", "dex", "int"):
    lua = (pathlib.Path(sys.argv[1]).parent / f"Skills/sup_{a}.lua").read_text(encoding="utf-8")
    for block in re.split(r'\nskills\["', lua)[1:]:
        name = re.search(r'\bname = "([^"]+)"', block)
        flat = re.search(r"\bspiritReservationFlat = (\d+)", block)
        if name and flat and name.group(1) in out:
            spirit[name.group(1)] = int(flat.group(1))
# what a support asks for or takes away, which no damage number shows
catch, mana, when = {}, {}, {}
NUMBERS = {
    "moved": ("skill_unusable_until_moved_X_distance", 10),
    "still": ("skill_cannot_be_used_unless_stationary_for_X_ms", 1000),
    "combo": ("support_combo_finisher_required_number_of_combo_stacks", 1),
    "blocks": ("ancestral_aid_required_count_of_recent_blocks", 1),
    "glory": ("active_skill_requires_X_glory", 1),
    "cooldown": ("support_hourglass_display_cooldown_time_ms", 1000),
    "manaFlask": ("consume_%_of_maximum_mana_flask_charges_on_skill_use", 1),
    "lifeFlask": ("consume_%_of_maximum_life_flask_charges_on_skill_use", 1),
    "life": ("sacrifice_%_life_on_skill_use", 1),
    "drains": ("lose_%_of_life_es_and_mana_when_skill_is_used", 1),
    "area": ("support_concentrated_effect_skill_area_of_effect_+%_final", -1),
}
ELEMENTAL = ["Freeze", "Shock", "Ignite"]
STOPS = {
    "cannot_inflict_elemental_ailments": ELEMENTAL,
    "active_skill_never_freeze_shock_ignite": ELEMENTAL,
    "never_freeze": ["Freeze"], "never_shock": ["Shock"], "never_ignite": ["Ignite"],
    "cannot_cause_bleeding": ["Bleeding"], "cannot_poison": ["Poison"],
    "global_cannot_crit": ["Critical"],
}
for a in ("str", "dex", "int"):
    lua = (pathlib.Path(sys.argv[1]).parent / f"Skills/sup_{a}.lua").read_text(encoding="utf-8")
    for block in re.split(r'\nskills\["', lua)[1:]:
        name = re.search(r'\bname = "([^"]+)"', block)
        text = re.search(r'\bdescription = "(.*?)",\n', block)
        if not name or not text or not re.search(r"\bsupport = true", block):
            continue
        name, text = name.group(1), re.sub(r"[\\n\s]+(?=\s)|\\n", "", text.group(1))
        types = re.search(r"addSkillTypes = \{(.*?)\}", block)
        types = re.findall(r"SkillType\.(\w+)", types.group(1)) if types else []
        values = {k: float(v) for k, v in re.findall(r'\{ "([^"]+)", (-?[\d.]+) \}', block)}
        plain = set(re.findall(r'^\s+"([^"]+)",$', block, re.M))
        row = {k: round(values[s] / d, 1) for k, (s, d) in NUMBERS.items() if s in values}
        # a rule with no number of its own
        if "Cooldown" in types or "adding a Cooldown" in text:
            row.setdefault("cooldown", 0)
        if "HasUsageCondition" in types and not row.keys() & {"moved", "still", "combo", "blocks", "glory"}:
            row["combo"] = 0
        if "become unusable if used too" in text:
            row["tires"] = 1
        if "Mana cost into a Life cost" in text:
            row["life"] = 0
        if "can_only_damage_low_life_enemies" in plain:
            row["dying"] = 1
        stops = [x for s, all_ in STOPS.items() if s in plain for x in all_]
        if stops:
            row["stops"] = stops
        if row:
            catch[name] = {k: int(v) if isinstance(v, float) and v == int(v) else v for k, v in row.items()}
        more = re.search(r"\bmanaMultiplier = (-?\d+)", block)
        if more:
            mana[name] = int(more.group(1))
        # damage that only counts while something is so
        for m in re.finditer(r'mod\("(?:Damage|CritChance|CritMultiplier|Speed|DamageGainAs\w+)".*type = "(Actor)?Condition"[^}]*?var = "(\w+)"(?! *, neg)', block):
            pair = f"{'enemy' if m.group(1) else 'you'} {m.group(2)}"
            if pair not in when.setdefault(name, []):
                when[name].append(pair)
catches = "\n".join(f"  {json.dumps(n)}: {json.dumps(r)}," for n, r in sorted(catch.items()))
manas = "\n".join(f"  {json.dumps(n)}: {r}," for n, r in sorted(mana.items()))
whens = "\n".join(f"  {json.dumps(n)}: {json.dumps(r)}," for n, r in sorted(when.items()))
costs = "\n".join(f"  {json.dumps(n)}: {s}," for n, s in sorted(spirit.items()))
names = "\n".join(f"  {json.dumps(n)}," for n in sorted(skills))
weights = "\n".join(f"  {json.dumps(n)}: {json.dumps(r)}," for n, r in sorted(attrs.items()))
rows = "\n".join(f"  {json.dumps(n)}: {t}," for n, t in sorted(out.items()))
target = pathlib.Path(__file__).parent.parent / "renderer/src/web/gloam/gem-data.ts"
target.write_text(
    "// Made by tools/make-gems.py from Path of Building's Gems.lua (MIT).\n"
    "/** the level of the uncut support gem each support is cut from */\n"
    f"export const SUPPORT_TIER: Record<string, number> = {{\n{rows}\n}};\n"
    "/** the Spirit a support adds to what its buff takes */\n"
    f"export const SUPPORT_SPIRIT: Record<string, number> = {{\n{costs}\n}};\n"
    "/** what a support asks for or takes away: see support-catch.ts */\n"
    "export interface SupportCatch {\n"
    "  /** metres to move, seconds to stand still, Combo, blocked hits, Glory, seconds\n"
    "   * of cooldown; 0 when the game gives no number */\n"
    "  moved?: number;\n  still?: number;\n  combo?: number;\n  blocks?: number;\n"
    "  glory?: number;\n  cooldown?: number;\n"
    "  /** percent of your flask charges, of your life, or of life, shield and mana */\n"
    "  manaFlask?: number;\n  lifeFlask?: number;\n  life?: number;\n  drains?: number;\n"
    "  /** percent less area */\n  area?: number;\n"
    "  /** it stops working when used too often */\n  tires?: number;\n"
    "  /** it only hurts enemies on low life */\n  dying?: number;\n"
    "  /** what its hits can't do any more */\n  stops?: string[];\n}\n"
    f"export const SUPPORT_CATCH: Record<string, SupportCatch> = {{\n{catches}\n}};\n"
    "/** percent more mana the skill costs with it */\n"
    f"export const SUPPORT_MANA: Record<string, number> = {{\n{manas}\n}};\n"
    "/** whose state its damage waits for */\n"
    f"export const SUPPORT_WHEN: Record<string, string[]> = {{\n{whens}\n}};\n"
    "/** skills that come from a gem, so its level asks for a character level */\n"
    f"export const SKILL_GEMS = new Set([\n{names}\n]);\n"
    "/** how much each skill gem leans on strength, dexterity and intelligence, out of 100 */\n"
    f"export const GEM_ATTRS: Record<string, [number, number, number]> = {{\n{weights}\n}};\n", encoding="utf-8")
print(len(out), "supports,", len(spirit), "of them take Spirit,", len(skills), "skill gems")
