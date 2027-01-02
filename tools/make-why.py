#!/usr/bin/env python3
"""What "Why it works" and "How the game works" read: what each skill and support
leaves behind or uses up, the numbers of each support, and the game's own words for
its rules. From the game's own data (github.com/repoe-fork/poe2, MIT) and Path of
Building's copy of the game's keyword popups (MIT).

    python3 tools/make-why.py skill_gems.json skills.json KeywordPopups.lua 1.0.1

The last one is the patch the files are from. Writes
renderer/public/data/gloam/why.json. Run it again after each patch.
"""
import json, pathlib, re, sys

gems, skills = (json.loads(pathlib.Path(p).read_text(encoding="utf-8")) for p in sys.argv[1:3])
popups = pathlib.Path(sys.argv[3]).read_text(encoding="utf-8")
out = pathlib.Path(__file__).parent.parent / "renderer/public/data/gloam/why.json"


def clean(s):
    s = re.sub(r"\[([^\]|]*)\|([^\]]*)\]", r"\2", s or "")
    s = re.sub(r"\[([^\]]*)\]", r"\1", s)
    return re.sub(r"\s+", " ", s).strip()


def texts(gem):
    """its description, and its lines at level 20"""
    said, lines = [clean(gem.get("support_text"))], []
    for i in gem.get("grants_skills") or []:
        k = skills.get(i) or {}
        said.append(clean((k.get("active_skill") or {}).get("description")))
        for st in k.get("stat_sets") or []:
            per = st.get("per_level") or {}
            for at in (per.get("20") or per.get("1") or {}, st.get("static") or {}):
                lines += [clean(t) for t in (at.get("stat_text") or {}).values()]
    once = lambda x: [t for t in dict.fromkeys(x) if t]
    return once(said), once(lines)


# what a skill can leave for another one. [name, what makes it, what uses it]
USE = r"(?:[Cc]onsum|[Ee]xpend|[Ss]pend|[Ee]xtract)\w*"
charge = lambda k: (
    f"{k} Charge",
    rf"(?:[Gg]ain|[Gg]enerat|[Gg]rant)\w* (?:an? |\d+ |additional |maximum )*(?:\w+ ){{0,3}}{k} Charge",
    rf"{USE}\b[^.]*\b{k} Charge|per {k} Charge",
)
infusion = lambda k: (
    f"{k} Infusion",
    rf"(?:[Ll]eav|[Cc]reat|[Gg]enerat|[Gg]ain)\w*\b[^.]*\b{k} Infusion",
    rf"{USE}\b[^.]*\b{k} Infusion",
)
LINKS = [
    ("Freeze", r"Freeze Buildup|Freeze Duration|at Freezing|Freezes\b|Freezing (?:them|enemies)",
     rf"{USE}\b[^.]*\bFreeze|(?:hit|against|to|on) (?:a )?Frozen|[Ss]hattering (?:an? )?(?:\w+ )?enem"),
    ("Shock", r"chance to Shock|Magnitude of Shock|Shocks (?:enemies|them)|Shocked Ground|Shocking (?:enemies|them)",
     rf"{USE}\b[^.]*\bShock\b|(?:hit|against|to|on|near) (?:a )?Shocked (?!Ground)|Shocked (?:enemy|enemies|target)"),
    ("Ignite", r"chance to Ignite|Magnitude of Ignite|Ignites (?:enemies|them)|Ignited Ground|Flammability",
     rf"{USE}\b[^.]*\bIgnite|Ignited (?:enemy|enemies|target)"),
    ("Broken Armour", r"\b[Bb]reak(?:s|ing)? (?:\w+ ){0,4}Armour|Armour Break",
     rf"{USE}\b[^.]*\bBroken Armour|(?:with|has|have) (?:Fully )?Broken Armour"),
    ("Impale", r"(?:[Ii]nflict|[Cc]ause)\w* (?:\w+ ){0,2}Impale|\bImpales\b|Impaling", rf"[Ee]xtract|Impaled (?:enem|target)"),
    ("Pin", r"\bPins\b|are Pinning|Pinning (?:them|those|enemies)|Pin Buildup", r"Pinned (?:enem|target)"),
    ("Heavy Stun", r"Stun Buildup|Heavy(?:ily)? Stuns\b", r"Heavy Stunned|Primed for (?:Heavy )?Stun"),
    ("Poison", r"chance to Poison|Magnitude of Poison|Poisons (?:enemies|them)|inflict\w* Poison", rf"Poisoned (?:enem|target)|{USE}\b[^.]*\bPoison\b"),
    ("Bleeding", r"chance to inflict Bleeding|Magnitude of Bleeding|inflict\w* (?:\w+ )?Bleeding", rf"Bleeding (?:enem|target)|{USE}\b[^.]*\bBleeding"),
    ("Exposure", r"(?:inflict|appl)\w* (?:\w+ |\d+% )*Exposure|Exposure on", r"(?:with|affected by|has|have) (?:\w+ )?Exposure"),
    ("Withered", r"(?:inflict|appl)\w* (?:\w+ ){0,3}Withered", r"per (?:\w+ )?Withered"),
    charge("Power"), charge("Frenzy"), charge("Endurance"),
    infusion("Cold"), infusion("Fire"), infusion("Lightning"),
    ("Stealth", r"(?:[Ee]nter|[Gg]ain|[Gg]rant)\w* (?:\w+ )?Stealth", r"from Stealth|while in Stealth|\bAmbush"),
    ("Darkness", r"[Gg]ain\w* (?:\d+ |\w+ ){0,3}Darkness|grants? (?:\w+ )?Darkness", rf"{USE}\b[^.]*\bDarkness|drain\w*[^.]*Darkness"),
    ("Glory", r"[Gg]ain\w* (?:\w+ ){0,3}Glory", r"Requires \d+ Glory|(?:using|[Cc]onsum\w*) Glory|maximum Glory"),
    ("Rage", r"[Gg]ain\w* (?:\d+ |\w+ ){0,3}Rage|[Gg]enerat\w* (?:\w+ )?Rage", rf"{USE}\b[^.]*\bRage|per (?:\d+ )?Rage"),
    ("Combo", r"(?:[Bb]uild|[Gg]ain)\w* (?:\w+ ){0,3}Combo", rf"{USE}\b[^.]*\bCombo|[Rr]equires \d+ Combo"),
    ("Corpse", r"(?:[Cc]reat|[Ss]pawn|[Rr]ais)\w* (?:\w+ ){0,3}Corpse", rf"{USE}\b[^.]*\bCorpse|exploding Corpse|target\w* (?:\w+ )?Corpse"),
    ("Parried", r"\b(?:inflict|appl)\w* (?:\w+ )?Parried|causing them to be Parried", r"Parried (?:enem|target)"),
]
LINKS = [(n, re.compile(a), re.compile(b)) for n, a, b in LINKS]
# what else a skill leaves on an enemy or on you, for "In a fight"
BRINGS = [
    ("Chill", r"Magnitude of Chill|\bChills\b|\bto Chill\b|create\w* Chilled Ground|leave Chilled Ground"),
    ("Electrocute", r"Electrocut(?:e|ion) [Bb]uildup|[Cc]ontributes? to Electrocution|build up Electrocution|becomes Electrocuted"),
    ("Blind", r"\bBlinds\b|\bBlind enemies|\bBlinding\b|enemies Blind\b|are Blinded|to be Blinded"),
    ("Critical Weakness", r"(?:[Ii]nflict|[Aa]ppl)\w* (?:\w+ ){0,3}Critical Weakness"),
    ("Maim", r"\bMaims\b|\bMaim (?:on|targets|enemies|them)|\bMaiming\b|are Maimed"),
    ("Hinder", r"\bHinders\b|\bHinder (?:[Ee]nemies|targets|them)|\bHindering\b|are Hindered"),
    ("Intimidate", r"\bIntimidates\b|\bIntimidating\b|are Intimidated|Intimidate (?:enemies|them)"),
    ("Curse", r"^Curse (?:all )?(?:targets|enemies)|Curse targets|Curses (?:all )?(?:targets|enemies)"),
    ("Onslaught", r"(?:[Gg]ain|[Gg]rant)\w*[^.]*\bOnslaught"),
]
BRINGS = [(n, re.compile(a)) for n, a in BRINGS]
NOT = re.compile(r"\b(?:cannot|[Cc]annot|[Nn]o longer|on you|less|against|already|full life|Full Life|Supports Curse|Consume Maim)\b")

name_of = lambda v: (v.get("base_item") or {}).get("display_name")
links, supports, brings = {}, {}, {}
for key, gem in gems.items():
    name = name_of(gem)
    short = key.rsplit("/", 1)[1]
    if not name or name.startswith("[DNT") or (gem["base_item"].get("release_state") or "") == "unreleased":
        continue
    said, lines = texts(gem)
    makes, uses = [], []
    for sentence in [x for t in said + lines for x in re.split(r"(?<=[.!]) ", t)]:
        for n, make, use in LINKS:
            # one sentence can say both: "Consume Freeze to gain a Power Charge"
            if use.search(sentence):
                uses.append(n)
            elif make.search(sentence) and not re.search(r"\b(?:cannot|[Nn]o longer|on you|less)\b", sentence):
                makes.append(n)
    if (makes or uses) and name not in links:
        links[name] = [sorted(set(makes) - set(uses)), sorted(set(uses))]
    left = {n for t in said + lines for x in re.split(r"(?<=[.!]) ", t)
            for n, make in BRINGS if make.search(x) and not NOT.search(x)}
    if left and name not in brings:
        brings[name] = sorted(left)
    if gem.get("gem_type") == "support" and name not in supports:
        nums = [l for l in lines if re.search(r"\d", l) and not l.startswith("Supports ")]
        supports[name] = [said[0] if said else "", nums[:3]]

# the game's data marks it as not released, and Path of Building has it
supports.setdefault("Oisin's Oath", ["Supports any Skill that Hits, causing it to Leech Mana based on Elemental damage instead of Physical damage.", []])

words = {}
pop = re.compile(r'\t\["(\w+)"\] = \{\n\t\t\["description"\] = "((?:[^"\\]|\\.|\\\n)*)",\n\t\t\["name"\] = "([^"]*)"')
for k, d, n in pop.findall(popups):
    d = d.replace("\\13", "").replace("\\\n", "\n").replace('\\"', '"')
    d = re.sub(r"\n\s*\n+", "\n", "\n".join(clean(x) for x in d.split("\n"))).strip()
    if d and n and not d.startswith("DNT"):
        words[k] = [n, d]
wanted = set(re.findall(r'"(\w+)"', re.search(r"POPUPS = \[(.*?)\]", (out.parents[3] / "src/web/gloam/mechanics.ts").read_text(encoding="utf-8"), re.S)[1]))
lost = wanted - set(words)
if lost:
    sys.exit(f"The game no longer has these words: {sorted(lost)}")
# skills you can cut a gem for; the rest come from an item, a passive or a trigger
cut = sorted({g["base_item"]["display_name"] for g in gems.values() if g.get("gem_type") == "active"
              and g.get("crafting_level") and g["base_item"].get("release_state") == "released"})
out.write_text(json.dumps({
    "patch": sys.argv[4], "links": dict(sorted(links.items())), "brings": dict(sorted(brings.items())), "supports": dict(sorted(supports.items())),
    "words": {k: words[k] for k in sorted(wanted)}, "gems": cut,
}, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
print(len(links), "with links,", len(supports), "supports,", len(wanted), "words,", out.stat().st_size // 1024, "kB")
