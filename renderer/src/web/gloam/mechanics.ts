// The rules of combat, for "How the game works" and for "Why it works". What a
// rule says comes from the game's own keyword texts and from the constants in
// Path of Building's data; both are named on the page. `so` is what follows from
// it for you: that part is Claude's, and `thumb` marks a rule of thumb.
export type Group =
  | "Damage"
  | "Ailments and control"
  | "Staying alive"
  | "Skills and gems"
  | "Passives and gear";

export interface Rule {
  id: string;
  group: Group;
  name: string;
  /** the rule in a sentence or two */
  says: string;
  /** worked out with numbers */
  example?: string;
  /** what you do with it */
  so: string;
  thumb?: true;
  /** the game's own texts behind it, by their id in POPUPS */
  words: string[];
  /** where the numbers are from, when the game's texts don't have them */
  from?: "pob";
  also?: string;
}

/** Read into why.json by tools/make-why.py; every id a rule names stands here */
export const POPUPS = [
  "Accuracy",
  "AilmentThreshold",
  "Ailments",
  "Armour",
  "ArmourBreak",
  "Attack",
  "Bleeding",
  "Block",
  "Charges",
  "Charm",
  "Chill",
  "Combo",
  "Companion",
  "Contributes",
  "Conversion",
  "CooldownRecovery",
  "Critical",
  "CriticalDamageBonus",
  "CullingStrike",
  "Curse",
  "DamagingAilments",
  "Darkness",
  "Deflect",
  "DualWield",
  "ESRecharge",
  "Electrocute",
  "ElementalInfusion",
  "EnergyShield",
  "Evasion",
  "Exposure",
  "Flammability",
  "Freeze",
  "Gain",
  "Glory",
  "HeavyStun",
  "Ignite",
  "Impale",
  "Leech",
  "LightStun",
  "LineageSupports",
  "Mark",
  "Meta",
  "Minion",
  "Penetration",
  "Persistent",
  "Pinned",
  "Poison",
  "Power",
  "Presence",
  "Quality",
  "Rage",
  "Recoup",
  "Reservation",
  "Resistances",
  "Shade",
  "Shock",
  "SkillSpeed",
  "Slow",
  "Spell",
  "Spirit",
  "Stealth",
  "StunThreshold",
  "Totem",
  "Trap",
  "Trigger",
  "Ward",
  "Withered",
  "Strength",
  "Dexterity",
  "Intelligence",
];

export const RULES: Rule[] = [
  {
    id: "hit",
    group: "Damage",
    name: "Where a hit starts: attack or spell",
    says: "An attack takes its damage, speed and crit chance from your weapon. A spell brings its own, which grow with the gem's level, and ignores the numbers on the weapon.",
    so: "On an attack build a better weapon is the biggest upgrade there is. On a spell build look for skill levels, spell damage and cast speed instead, and don't pay for damage a second on a weapon.",
    words: ["Attack", "Spell"],
    also: "weapon damage base spell attack",
  },
  {
    id: "more",
    group: "Damage",
    name: "Increased adds up, more multiplies",
    says: "All “increased” damage that applies is added into one number. Each “more” then multiplies the result by itself.",
    example:
      "With 200% increased damage, another 30% increased takes you from 3 times to 3.3 times: 10% more damage. A 30% more support gives the full 30%.",
    so: "Passives give much “increased” and supports give “more”. That is why a good support beats many passive points, and why the tenth damage passive is worth less than the first.",
    words: [],
    from: "pob",
    also: "additive multiplicative more increased",
  },
  {
    id: "extra",
    group: "Damage",
    name: "Damage gained as extra",
    says: "“Gain 20% of damage as extra cold” adds a new part on top of the hit. The new part grows with cold damage, and not with what raises the old type.",
    so: "It is close to a “more” of its own, and it brings that type's ailments along. That is why mods and supports with it are wanted on nearly every build that hits.",
    words: ["Gain"],
    also: "extra damage as gained",
  },
  {
    id: "convert",
    group: "Damage",
    name: "Conversion",
    says: "Converted damage becomes the new type for good. It grows with the new type only and causes the new type's ailments. What the skill converts goes first, then everything else. Damage over time can't be converted.",
    so: "Check what your skill converts to before you pick a passive or a mod. A skill that turns all its physical damage to cold gets nothing from bonuses to physical damage, but still starts from the physical damage of your weapon.",
    words: ["Conversion"],
  },
  {
    id: "crit",
    group: "Damage",
    name: "Critical hits",
    says: "A crit does twice the damage to begin with. “Increased crit chance” multiplies the base chance of the weapon or spell, so 100% increased takes 7% to 14%.",
    example:
      "At 50% crit chance and +200% crit damage bonus you do on average twice the damage of a build that never crits. At 10% chance the same bonus gives only 20%.",
    so: "Chance first, bonus after: a big bonus does little when you seldom crit. A high base chance is what makes a weapon or spell a crit one.",
    words: ["Critical", "CriticalDamageBonus"],
    also: "critical strike crit chance multiplier",
  },
  {
    id: "speed",
    group: "Damage",
    name: "Speed",
    says: "Attack, cast and skill speed all add up in one sum. More uses a second mean more hits, more ailment build-up and more of whatever you gain on a hit.",
    so: "It also spends mana faster and does nothing for a skill that waits on its cooldown. For those, look at cooldown recovery.",
    words: ["SkillSpeed", "CooldownRecovery"],
  },
  {
    id: "resist",
    group: "Damage",
    name: "Exposure, curses and penetration",
    says: "Exposure and curses lower an enemy's resistance and can take it below zero. Penetration ignores a part of it, for hits only, and not below zero. Bosses take only half of a curse, a slow or exposure, and rares take 30% less of them.",
    so: "On an elemental build one of them is worth more than most damage supports, because it multiplies everything. Penetration does nothing for ignite or poison.",
    words: ["Exposure", "Curse", "Penetration"],
    also: "resistance pen penetration curse exposure",
  },
  {
    id: "accuracy",
    group: "Damage",
    name: "Accuracy",
    says: "Attacks can miss. Accuracy against the enemy's evasion decides, and it drops with distance: none lost within 2 metres, up to 90% beyond 9 metres. Spells have no use for it.",
    so: "If your chance to hit is under about 90%, accuracy is cheap damage. An archer needs more of it than someone with daggers.",
    thumb: true,
    words: ["Accuracy"],
  },
  {
    id: "cull",
    group: "Damage",
    name: "Culling",
    says: "A culling strike kills outright at 35% life for normal enemies, 20% for magic, 10% for rare and 5% for unique ones.",
    so: "It is strong while clearing maps and small on a boss. Compare it with a support that does 5% more damage there.",
    words: ["CullingStrike"],
  },
  {
    id: "ailments",
    group: "Ailments and control",
    name: "How ailments work",
    says: "Each damage type has its own: fire ignites, cold chills and freezes, lightning shocks, physical can bleed, and physical and chaos can poison. The size of one hit against the enemy's threshold decides, not your damage a second.",
    so: "Slow, big hits put on stronger ailments than many small ones. Tougher monsters have a higher threshold, so what freezes a pack may do nothing to a boss.",
    words: ["Ailments", "AilmentThreshold", "Contributes"],
    also: "ailment threshold status",
  },
  {
    id: "freeze",
    group: "Ailments and control",
    name: "Chill and freeze",
    says: "Cold hits slow by 30% to 50%. They also fill a freeze bar. Once it is full, the enemy can't act for 4 seconds. Since 1.0 a rare can have its freeze used up twice and a boss three times before it ends.",
    so: "Skills that “consume freeze” hit far harder on a frozen enemy. That is why cold builds come in pairs: one skill to freeze and one to cash it in.",
    words: ["Freeze", "Chill"],
  },
  {
    id: "shock",
    group: "Ailments and control",
    name: "Shock",
    says: "A shocked enemy takes 20% increased damage from everything for 8 seconds. Only the size of a lightning hit counts for the chance: 1% for every 4% of the enemy's threshold.",
    so: "It helps all your damage, minions and damage over time as well. A single skill that shocks is worth a socket on builds that do no lightning damage themselves.",
    words: ["Shock"],
  },
  {
    id: "ignite",
    group: "Ailments and control",
    name: "Ignite",
    says: "Burns for 20% of the fire part of the hit each second, for 5 seconds. More “increased damage” doesn't raise it a second time; only what raises the hit or the ignite's magnitude does. Fire hits pile up flammability, which is the chance to ignite.",
    so: "One huge fire hit is the best ignite. Look for “magnitude of ignite” and “deals damage faster”, not for penetration, which ignite ignores.",
    words: ["Ignite", "Flammability", "DamagingAilments"],
    also: "burn burning fire dot damage over time",
  },
  {
    id: "bleed",
    group: "Ailments and control",
    name: "Bleeding and poison",
    says: "Bleeding is 30% of a physical hit each second for 8 seconds, and double while the enemy moves or when aggravated. Poison is 20% of the physical and chaos part for 4 seconds. Neither happens by itself: something has to give you the chance. Both skip energy shield.",
    so: "An enemy's armour doesn't lower either one, because both count the hit before armour.",
    words: ["Bleeding", "Poison", "DamagingAilments"],
    also: "bleed dot damage over time",
  },
  {
    id: "electrocute",
    group: "Ailments and control",
    name: "Electrocute and pin",
    says: "Electrocute stops an enemy for 5 seconds, but only lightning skills that say so build it up. Pin holds an enemy in place, from skills that pin.",
    so: "Both count as immobilised, like freeze and heavy stun. A build without cold damage gets its safety on bosses from these.",
    words: ["Electrocute", "Pinned"],
  },
  {
    id: "stun",
    group: "Ailments and control",
    name: "Heavy stun",
    says: "Every hit fills a stun bar. When it is full the enemy stands still for some seconds. Physical hits fill it 50% faster and so do melee hits, and the two multiply. After one, the next takes longer.",
    so: "Physical melee builds get this for free. Some skills and passives do much more to a stunned enemy, so save them for it.",
    words: ["HeavyStun", "LightStun"],
    also: "stun poise",
  },
  {
    id: "break",
    group: "Ailments and control",
    name: "Armour break",
    says: "Takes an enemy's armour away. At zero it is fully broken for 15 seconds and takes 25% increased physical damage from hits.",
    so: "Only physical hits gain from it. Big hits suffer little from armour as it is, so it helps fast, small hits the most.",
    words: ["ArmourBreak"],
    also: "armor break",
  },
  {
    id: "impale",
    group: "Ailments and control",
    name: "Impale",
    says: "An impaling hit stores 30% of its physical damage in the enemy, up to 20 times. Each later attack that can't impale pulls one out and adds what it stored.",
    so: "It takes two skills: one that stacks impales and one, usually with many hits, that pulls them out. The skill that impales can't do both.",
    words: ["Impale"],
  },
  {
    id: "layers",
    group: "Staying alive",
    name: "Stack different defences",
    says: "A hit has to get past each layer in turn: first the chance to avoid it, then what makes it smaller, then your pool of life and energy shield. Each layer multiplies the ones before.",
    example:
      "Evading half of all hits doubles how long you last. Halving the damage of the rest doubles it again: four times in all.",
    so: "Two layers of different kinds beat a lot of one. Builds pick what their part of the passive tree offers cheaply: armour in the west, evasion in the east, energy shield in the north.",
    thumb: true,
    words: [],
    also: "defence defense layers ehp tanky survive",
  },
  {
    id: "res",
    group: "Staying alive",
    name: "Resistances first",
    says: "They take a flat share off that kind of damage, up to 75% to begin with.",
    example:
      "From 50% to 75% you take half the elemental damage you took before. The last 5% before the cap, 70% to 75%, still cuts it by a sixth.",
    so: "Nothing else on gear gives this much safety, which is why every build gets there before it buys damage.",
    words: ["Resistances"],
    also: "resist cap",
  },
  {
    id: "armour",
    group: "Staying alive",
    name: "Armour",
    says: "Takes off armour ÷ (armour + 10 × the hit), for physical hits unless something says otherwise. So it does much against small hits and little against big ones.",
    example:
      "10,000 armour halves a hit of 1,000, but takes only 17% off a hit of 5,000.",
    so: "Good in packs, weak against a boss's slam. It needs a pool, block or “armour applies to elemental damage” beside it.",
    words: ["Armour"],
    from: "pob",
    also: "armor physical damage reduction",
  },
  {
    id: "evasion",
    group: "Staying alive",
    name: "Evasion and deflect",
    says: "Evasion gives a chance that a hit does nothing at all. Deflect is a second roll that takes 40% off a hit that got through.",
    so: "You take no damage for a while and then a full hit. Add something for the hit that lands: deflect, energy shield or more life.",
    words: ["Evasion", "Deflect"],
  },
  {
    id: "es",
    group: "Staying alive",
    name: "Energy shield",
    says: "Sits in front of your life. After 4 seconds without damage it comes back at 12.5% of its size each second. Chaos damage takes twice as much of it, and bleeding and poison go around it.",
    so: "It is a big pool that heals by itself when you stop being hit. “Faster start of recharge” is what makes it work in a fight, and chaos resistance matters more than on a life build.",
    words: ["EnergyShield", "ESRecharge"],
    also: "energy shield es ci",
  },
  {
    id: "block",
    group: "Staying alive",
    name: "Block and runic ward",
    says: "A blocked hit does no damage, but can still stun you, and attacks of bosses with a red glow can't be blocked. Runic ward takes over when your life would drop to nothing, and refills by 5% a second.",
    so: "Block mostly comes from a shield and pays off against many hits. Learn which attacks glow red, since block won't save you there.",
    words: ["Block", "Ward"],
    also: "ward shield",
  },
  {
    id: "recover",
    group: "Staying alive",
    name: "Leech and recoup",
    says: "Leech gives back a part of what your hit did, over a second, and only one leech of each kind works at a time. Recoup gives back a part of what a hit did to you, over 8 seconds.",
    so: "With leech one big hit heals more than many small ones. Neither saves you from a hit bigger than your pool.",
    words: ["Leech", "Recoup"],
  },
  {
    id: "stunned",
    group: "Staying alive",
    name: "Getting stunned or frozen",
    says: "Your stun threshold is your maximum life, and your ailment threshold is half of it. Energy shield doesn't count for either.",
    so: "Builds with little life, and Chaos Inoculation most of all, get stunned and frozen by small hits. They need a passive that adds a part of their energy shield to the threshold, or a charm.",
    words: ["StunThreshold", "AilmentThreshold", "Charm"],
    also: "stun threshold freeze protection charm",
  },
  {
    id: "supports",
    group: "Skills and gems",
    name: "How to read a support gem",
    says: "A support changes only the skill it sits on. Most damage ones ask for something in return: less area, more mana, a condition you have to meet.",
    so: "Pick the ones whose condition your build meets anyway. That is the whole trick behind good gem setups. You can use each lineage support once on a character.",
    words: ["LineageSupports"],
    also: "support gem links sockets",
  },
  {
    id: "chain",
    group: "Skills and gems",
    name: "Skills that feed each other",
    says: "Charges, infusions, freeze, combo and glory do nothing by themselves. One skill makes them and another spends them for a much bigger effect.",
    so: "When a build has a skill that seems weak, look at what it leaves behind. Take it out and the big one stops working. “Why it works” shows these pairs for your build.",
    words: ["Charges", "ElementalInfusion", "Combo", "Glory"],
    also: "charge frenzy power endurance infusion combo payoff",
  },
  {
    id: "spirit",
    group: "Skills and gems",
    name: "Spirit",
    says: "Skills that stay on, such as heralds, auras, companions and lasting minions, hold a part of your spirit for as long as they run.",
    so: "Think of it as a budget: every build spends it to the last point. If a build asks for spirit on the amulet or body armour, one of its lasting skills needs it.",
    words: ["Spirit", "Persistent", "Reservation"],
    also: "reservation aura persistent",
  },
  {
    id: "minions",
    group: "Skills and gems",
    name: "Minions, totems and traps",
    says: "Minions have their own numbers: only mods that name minions help them. Totems and traps use yours, so your damage and crit count for them.",
    so: "On a minion build your weapon's damage is worth nothing, and minion levels are worth the most. On a totem build you gear like a normal caster or attacker.",
    words: ["Minion", "Companion", "Totem", "Trap"],
    also: "summoner totem trap companion pet",
  },
  {
    id: "trigger",
    group: "Skills and gems",
    name: "Triggered skills",
    says: "Meta gems cast the skills inside them for you, paid with energy. A triggered skill takes no time to use, but isn't “used” by you, and doesn't make energy itself.",
    so: "Fast hits or many ailments fill the energy. That is why builds like Comet pair a quick, weak spell with a slow, heavy one that gets triggered.",
    words: ["Trigger", "Meta"],
    also: "meta gem cast on crit cast on energy",
  },
  {
    id: "stealth",
    group: "Skills and gems",
    name: "Stealth, darkness and shades",
    says: "In stealth enemies don't see you. An attack out of it spends all your darkness, 2% more damage for each point. While Eclipse lasts every attack counts as one, with all the darkness you can have. Shades are copies of you that repeat such an attack for 50% less damage.",
    so: "One prepared strike does the work of many. So dagger builds go in and out of stealth all the time, instead of standing there hitting.",
    words: ["Stealth", "Darkness", "Shade"],
    also: "shadow assassin ambush shroud",
  },
  {
    id: "rage",
    group: "Skills and gems",
    name: "Rage",
    says: "1% more attack damage for each point, up to 30. It runs out within seconds when you stop hitting. Rage and darkness push each other out.",
    so: "Cheap “more” damage for anyone who attacks quickly. Don't mix it with a stealth build.",
    words: ["Rage"],
  },
  {
    id: "tree",
    group: "Passives and gear",
    name: "How to read a passive tree",
    says: "Small points are the road, notables are what you travel for, and keystones change a rule of the game and take something in return.",
    so: "Judge a cluster by its notable and divide by the points it takes to get there. A keystone is good when your build doesn't use the thing it takes away.",
    thumb: true,
    words: [],
    also: "passive skill tree keystone notable pathing",
  },
  {
    id: "sets",
    group: "Passives and gear",
    name: "Two weapon sets",
    says: "Some passive points can count for one weapon set only, and each skill can be tied to a set. The game swaps for you when you use it.",
    so: "One set can be built for clearing and the other for bosses, or one to set up and one to hit, without giving anything up.",
    words: ["Spirit", "DualWield"],
    also: "weapon swap set",
  },
  {
    id: "attributes",
    group: "Passives and gear",
    name: "Strength, dexterity, intelligence",
    says: "One strength gives 2 life, one dexterity 6 accuracy, one intelligence 2 mana. None of them adds damage by itself. They are there to let you wear gear and use gems.",
    so: "Get what your gear and gems ask for, and no more. The exception is a build with a unique or passive that turns an attribute into damage.",
    words: ["Strength", "Dexterity", "Intelligence"],
    also: "str dex int attributes stacking",
  },
  {
    id: "quality",
    group: "Passives and gear",
    name: "Quality",
    says: "Up to 20% to begin with. A martial weapon gets 1% more physical damage for each point, armour 1% more defences, and a gem its own bonus.",
    so: "It multiplies, so it is cheap and always worth doing on gear you keep. On a weapon with only elemental damage it does nothing.",
    words: ["Quality"],
  },
];

/** What a keystone is good for. The text of the keystone itself comes from the tree. */
export const KEYSTONES: Record<string, string> = {
  "Chaos Inoculation":
    "For a build that lives on energy shield. Life is gone, but so are chaos damage and bleeding, the two things that hurt a shield most. Every point and mod for life can then go elsewhere. It needs another source of stun and freeze protection.",
  "Mind Over Matter":
    "For a caster with a lot of mana. The mana pool becomes a second life pool, so mana on gear counts as defence too. It must still leave enough to cast.",
  "Eldritch Battery":
    "Turns energy shield into mana, for skills and supports that grow with mana. The doubled costs are the price.",
  "Blood Magic":
    "Skills cost life. Mana on gear is no longer needed, but leech or regeneration is, or you cast yourself to death.",
  "Resolute Technique":
    "For slow, heavy attacks that don't invest in crit. Doubled accuracy means nearly every swing lands, and all crit points can be skipped.",
  "Avatar of Fire":
    "For a build that is all fire. Three quarters of other damage becomes fire and grows with it. The rest is lost, so it wants a skill that converts most by itself.",
  "Iron Reflexes":
    "Makes evasion gear count as armour. For a build that has “armour applies to elemental damage” or that needs armour for a skill.",
  "Giant's Blood":
    "A two-handed weapon in one hand leaves room for a shield or a second one. The tripled attribute needs are the real cost.",
  "Ancestral Bond":
    "Twice the totems and no charges to place them. They hold spirit instead, so there is little left for auras.",
  "Whispers of Doom":
    "A second curse on every enemy. Worth it when your damage and your safety each want their own.",
  "Vaal Pact":
    "All healing through leech. For a build that hits hard all the time; it can't recover in the quiet moments.",
  "Zealot's Oath":
    "Life regeneration fills the energy shield instead, so it keeps coming back while you are being hit.",
  "Pain Attunement":
    "20% more damage while on low life. For builds that hold most of their life in reserve and live on energy shield.",
  "Unwavering Stance":
    "Small stuns stop entirely. Good for slow attacks that must not be interrupted.",
  "Glancing Blows":
    "Gives up on dodging hits outright and makes them smaller far more often. Damage comes in evenly instead of in bursts.",
  "Trusted Kinship":
    "A second companion of another kind, and both cost less spirit. The core of beast builds.",
  "Necromantic Talisman":
    "Your amulet works for your minions. Look for damage and speed on it that you would never use yourself.",
  "Hollow Palm Technique":
    "Fight with empty hands as if with a quarterstaff. Damage comes from the skill level, and speed and crit from evasion and energy shield on your armour, so good armour is your weapon.",
  "Elemental Equilibrium":
    "Turns each infusion into another element, so a skill of one element feeds a skill of another.",
  "Wildsurge Incantation":
    "Storm and plant spells hit much harder, cost half and end much sooner. For players who cast them again and again.",
  "Blackflame Covenant":
    "Fire spells do chaos damage and still ignite. Few monsters resist chaos much, and Withered helps the burn as well.",
  "Primal Hunger":
    "Rage becomes fuel. It gives no damage by itself any more, so it is for skills that spend rage.",
  "Crimson Assault":
    "All the bleeding in one second instead of eight, and always at full strength. For fast hits that put it on again at once.",
  "Embrace the Night":
    "Trades all spirit for a buffer that takes hits first. For builds that run no auras or heralds.",
  "Scarred Faith":
    "Armour feeds the energy shield, since damage that armour stops comes back as shield. It wants high armour and many hits.",
  "Resonance":
    "Swaps the charges you gain. For a build whose easy charge is not the one its skill spends.",
  "Eternal Youth":
    "Life comes back the way energy shield does. For life builds with little other healing.",
  "Heartstopper":
    "Softens damage over time that has just begun, and hurts more after. For short burns and poisons, not for standing in them.",
  "Withering Disintegration":
    "Withered raises chaos hits, and damage over time is gone. For chaos builds that hit.",
  "Lord of the Wilds":
    "A sceptre beside a talisman, for shapeshifters with minions.",
  "Arcane Archery":
    "A wand beside the bow, for archers that use spells or lasting skills.",
  "Conduit": "Your charges go to your allies. For playing in a group.",
  "Bulwark":
    "Dodge rolling no longer avoids a hit but softens it. For builds that take hits anyway.",
  "Trarthan Ingenuity":
    "Grenades with any martial weapon, paid with mana flask charges.",
  "Ritual Cadence":
    "Invoked spells come out one after another at a fixed pace and cost half the energy.",
  "Oasis": "No charms, but flasks heal more. For life builds.",
  "Emergency Aid":
    "Your life flask also saves your companion. For builds with one strong beast.",
  "Indomitable Will":
    "Stun and freeze protection from mana instead of energy shield. For builds that stack mana.",
};

export const SOURCES = {
  words: "the game's own keyword texts",
  pob: "Path of Building's game data",
};
export const ruleOf = (id: string) => RULES.find((r) => r.id === id);
