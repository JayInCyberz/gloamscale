#!/usr/bin/env python3
"""Which uncut gem each support is cut from, which skills come from a gem and
what attributes they lean on,
from Path of Building's data (MIT).

    python3 tools/make-gems.py path/to/PathOfBuilding-PoE2/src/Data/Gems.lua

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
names = "\n".join(f"  {json.dumps(n)}," for n in sorted(skills))
weights = "\n".join(f"  {json.dumps(n)}: {json.dumps(r)}," for n, r in sorted(attrs.items()))
rows = "\n".join(f"  {json.dumps(n)}: {t}," for n, t in sorted(out.items()))
target = pathlib.Path(__file__).parent.parent / "renderer/src/web/gloam/gem-data.ts"
target.write_text(
    "// Made by tools/make-gems.py from Path of Building's Gems.lua (MIT).\n"
    "/** the level of the uncut support gem each support is cut from */\n"
    f"export const SUPPORT_TIER: Record<string, number> = {{\n{rows}\n}};\n"
    "/** skills that come from a gem, so its level asks for a character level */\n"
    f"export const SKILL_GEMS = new Set([\n{names}\n]);\n"
    "/** how much each skill gem leans on strength, dexterity and intelligence, out of 100 */\n"
    f"export const GEM_ATTRS: Record<string, [number, number, number]> = {{\n{weights}\n}};\n", encoding="utf-8")
print(len(out), "supports,", len(skills), "skill gems")
