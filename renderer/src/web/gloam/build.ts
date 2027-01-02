// How an item suits the character in use.
// The weights are a hand-made rule of thumb, not market data. Prices only ever
// come from live listings or poe.ninja.
import { whiteBase, whitePitch } from "./bases";
import { ItemCategory, ItemRarity, parseClipboard, ParsedItem } from "@/parser";
import { ModifierType } from "@/parser/modifiers";
import { WEAPON } from "@/parser/meta";
import { compareWeapons, critNow, damageOf } from "./damage";
import { fullOf, meOf, secondShare, skillsOf } from "./full-damage";
import {
  besides,
  both,
  type Gain,
  gainOf,
  hasCatch,
  resChange,
  settled,
  takesRunes,
} from "./gains";
import { statsNow } from "./char-sheet";
import { KITS } from "./kit";
import { classNow } from "./profiles";
import { type PlayStyle, styleOf, uselessFor } from "./style";
import { judge } from "./risk";
import { topRoll } from "./tiers";
import {
  ALL_SKILLS,
  SKILL_SPEED,
  Element,
  ELEMENTS,
  GloamConfig,
  CHAOS_GOAL,
  RES_CAP,
  ScoredMod,
  slotWords,
  WornItem,
} from "./config";

export * from "./config";

type Demand = number | { w: number; x: number };
// key, label, stat, value of a top roll, general market demand 0-10
/** "+12 to Strength and Dexterity", off an abyssal bone */
const TWO_ATTR =
  /to (Strength|Dexterity|Intelligence) and (Strength|Dexterity|Intelligence)\b/;
const RULES: Array<[string, string, RegExp, number, Demand]> = [
  [
    "meleeLevel",
    "+Melee levels",
    /^#? ?\+?# to Level of all Melee Skills$|^\+?# to Level of all Melee Skills$/,
    5,
    9,
  ],
  [
    "projLevel",
    "+Projectile levels",
    /# to Level of all Projectile Skills$/,
    5,
    8,
  ],
  ["minionLevel", "+Minion levels", /# to Level of all Minion Skills$/, 5, 8],
  ["skillLevel", "+Skill levels", /# to Level of all .*Skills$/, 5, 8],
  [
    "physPct",
    "% physical",
    /^#% increased Physical Damage$/,
    175,
    { w: 9, x: 3 },
  ],
  [
    "flatPhys",
    "Flat physical",
    /^Adds # to # Physical Damage( to Attacks)?$/i,
    45,
    7,
  ],
  [
    "flatLight",
    "Flat lightning",
    /^Adds # to # Lightning Damage( to Attacks)?$/i,
    90,
    5,
  ],
  ["flatFire", "Flat fire", /^Adds # to # Fire Damage( to Attacks)?$/i, 70, 4],
  ["flatCold", "Flat cold", /^Adds # to # Cold Damage( to Attacks)?$/i, 60, 4],
  ["attackSpeed", "Attack speed", /^#% increased (Attack|Skill) Speed$/, 26, 7],
  ["critDamage", "Crit damage", /Critical (Spell )?Damage Bonus/, 38, 6],
  ["critChance", "Crit chance", /Critical Hit Chance/, 5, 6],
  [
    "darkness",
    "Darkness / Shades",
    /\b(Darkness|Eclipse|Shade Limit)\b/,
    10,
    4,
  ],
  ["moveSpeed", "Movement speed", /^#% increased Movement Speed$/, 35, 9],
  ["life", "Life", /^\+?# to maximum Life$/, 150, 7],
  [
    "es",
    "Energy shield",
    /(maximum Energy Shield|increased Energy Shield|(Armour|Evasion) and Energy Shield)/,
    90,
    6,
  ],
  ["evasion", "Evasion", /Evasion/, 200, 4],
  ["armourStat", "Armour", /\bArmour\b/, 200, 3],
  ["spirit", "Spirit", /^\+?# to Spirit$|increased Spirit/, 60, 8],
  ["int", "Intelligence", /^\+?# to Intelligence$/, 33, 3],
  ["dex", "Dexterity", /^\+?# to Dexterity$/, 33, 3],
  ["str", "Strength", /^\+?# to Strength$/, 33, 2],
  ["allAttr", "All attributes", /^\+?# to all Attributes$/, 24, 4],
  ["twoAttr", "Two attributes", TWO_ATTR, 15, 3],
  ["rarity", "Item rarity", /Rarity of Items found/, 25, 6],
  ["mana", "Mana", /^\+?# to maximum Mana$/, 160, 2],
  ["spellDmg", "Spell damage", /^#% (increased|more) Spell Damage$/, 100, 7],
  ["castSpeed", "Cast speed", /^#% increased Cast Speed$/, 30, 5],
  ["accuracy", "Accuracy", /Accuracy Rating/, 500, 2],
  // not for the Eclipse Assassin; what buyers pay for them steers searches
  [
    "extraDmg",
    "Damage as extra",
    /^Gain #% of (Damage|Elemental Damage|Physical Damage) as Extra/,
    30,
    { w: 8, x: 6 },
  ],
  [
    "typeDmg",
    "% of one element",
    /^#% increased (Chaos|Fire|Cold|Lightning|Elemental|Physical|Spell Physical) Damage$/,
    110,
    { w: 6, x: 3 },
  ],
  [
    "attackEle",
    "Elemental with attacks",
    /^#% increased Elemental Damage with Attacks$/,
    120,
    { w: 7, x: 5 },
  ],
  [
    "minionDmg",
    "Minion damage",
    /^(Minions|Allies in your Presence) (deal|have) #% increased/,
    90,
    { w: 5, x: 4 },
  ],
];

/**
 * Mods the build weights have no use for but buyers do. Demand on a weapon or
 * caster item, and elsewhere. A rule of thumb: it decides what to search for,
 * the price itself comes from listings.
 */
const MARKET: Array<[RegExp, number, number, number]> = [
  // stat, demand on weapons, elsewhere, a top roll
  [/^Hits (against you|have .* against you)/, 1, 1, 50],
  [/^Allies in your Presence/, 5, 4, 60],
  [/additional (Arrow|Projectile|bolt)/i, 8, 6, 1],
  [/to Maximum \w+ Resistances?$/i, 8, 8, 3],
  [/^#% increased Global Defences$/, 5, 5, 30],
  [/^#% increased (maximum )?(Life|Mana)$/i, 6, 6, 8],
  [/^#% increased Cooldown Recovery/, 5, 5, 20],
  [/Deflection Rating/, 4, 4, 25],
  [/^#% increased Damage with Bow Skills$/, 5, 6, 45],
  [/^#% increased Block chance$/, 0, 4, 30],
  [/(increased|reduced) (Charges|Charm Charges)/, 2, 3, 50],
  [/^Has # Charm Slot/, 0, 2, 3],
  [/^Leech/, 3, 3, 8],
  [/Mana Regeneration Rate$/, 3, 3, 60],
  [/^# Life Regeneration per second$/, 2, 2, 30],
  [
    /increased (Area of Effect|Projectile Speed|Magnitude|Effect|Duration)/,
    3,
    3,
    25,
  ],
  [/Penetrat|Exposure|Culling|Onslaught/, 4, 4, 20],
  [/(Stun|Thorns|Light Radius|Attribute Requirements)/, 0.5, 0.5, 100],
];

export const RES_KEY: Record<Element, string> = {
  cold: "coldRes",
  chaos: "chaosRes",
  lightning: "lightRes",
  fire: "fireRes",
};
export const RES_TOP: Record<Element, number> = {
  cold: 45,
  chaos: 27,
  lightning: 45,
  fire: 45,
};

export const STAT_LABELS: Record<string, string> = {
  coldRes: "Cold res",
  chaosRes: "Chaos res",
  lightRes: "Lightning res",
  fireRes: "Fire res",
  ...Object.fromEntries(RULES.map((r) => [r[0], r[1]])),
};

/** Which resistances a stat gives. "Fire and Chaos" counts for both. */
export function elementsOf(ref: string): Element[] {
  const m = /^\+?#% to (.+?) Resistances?$/.exec(ref);
  if (!m || /maximum/i.test(m[1])) return [];
  if (/^all elemental$/i.test(m[1])) return ["cold", "lightning", "fire"];
  if (/^all$/i.test(m[1])) return [...ELEMENTS];
  const parts = m[1].toLowerCase().split(/ and |, /);
  return parts.every((p) => (ELEMENTS as readonly string[]).includes(p))
    ? (parts as Element[])
    : [];
}

const SLOTS: Partial<Record<ItemCategory, string[]>> = {
  [ItemCategory.Dagger]: [
    "Set I main hand",
    "Set I off hand",
    "Set II main hand",
    "Set II off hand",
  ],
  [ItemCategory.Ring]: ["Left ring", "Right ring"],
  [ItemCategory.Amulet]: ["Amulet"],
  [ItemCategory.Belt]: ["Belt"],
  [ItemCategory.BodyArmour]: ["Body armour"],
  [ItemCategory.Boots]: ["Boots"],
  [ItemCategory.Gloves]: ["Gloves"],
  [ItemCategory.Helmet]: ["Helmet"],
};
const MAIN = ["Set I main hand", "Set II main hand"];
const OFF = ["Set I off hand", "Set II off hand"];
const OFFHAND = /^(Quiver|Focus|Buckler|Shield|Targe|CrestShield)$/;
/** Weapons only count when your class or your gear uses the kind */
export function slotsFor(item: ParsedItem, cfg?: GloamConfig): string[] {
  const { category } = item;
  if (!category) return [];
  const mine = cfg && classNow(cfg);
  const kit = mine ? KITS[mine].weapons : ["Dagger"];
  const used =
    kit.includes(category) || cfg?.worn.some((w) => w.category === category);
  const known = SLOTS[category];
  if (known) return category === ItemCategory.Dagger && !used ? [] : known;
  if (!used) return [];
  if (OFFHAND.test(category)) return OFF;
  // one-handers are only compared with the other hand when you dual wield them
  const dual = cfg?.worn.some(
    (w) => w.category === category && OFF.includes(w.slot),
  );
  return dual ? [...MAIN, ...OFF] : MAIN;
}

/** what a rune or an enchantment put there is not the item's own */
export const REPLACEABLE = new Set([
  ModifierType.Augment,
  ModifierType.AddedAugment,
  ModifierType.Enchant,
  ModifierType.Skill,
]);

/** Its own mods: on a corrupted piece the enchantment too, since it stays for
 * good. An amulet's passive ("Allocates") is there for its skill, not a number. */
export const isIts = (item: ParsedItem, mod: ParsedItem["newMods"][number]) =>
  !REPLACEABLE.has(mod.info.type) ||
  (mod.info.type === ModifierType.Enchant &&
    !!item.isCorrupted &&
    !mod.stats.some((s) => s.stat.ref.startsWith("Allocates")));

export function scoreMods(item: ParsedItem): ScoredMod[] {
  const isWeapon = item.category != null && WEAPON.has(item.category);
  const itemClass = /^Item Class: (.+)$/m.exec(item.rawText)?.[1].trim() ?? "";
  const out: ScoredMod[] = [];
  const written = writtenLines(item);
  for (const mod of item.newMods) {
    if (!isIts(item, mod)) continue;
    mod.stats.forEach((stat, idx) => {
      const ref = stat.stat.ref;
      const value = stat.roll?.value ?? 0;
      const text = lineOf(stat.translation.string, value);
      const shown = written.get(bare(stat.translation.string))?.shift() ?? text;
      const line = scoreLine(itemClass, isWeapon, ref, value, {
        line: text,
        shown,
        tier: mod.info.tier,
        second: idx > 0,
      });
      out.push(
        mod.info.type === ModifierType.Implicit ||
          mod.info.type === ModifierType.Enchant
          ? { ...line, implicit: true }
          : line,
      );
    });
  }
  return out;
}

// "Hits against you have reduced Critical Damage Bonus" is not crit damage,
// breaking armour gives you none, and a shield's armour needs a shield
const NOT_THAT =
  /^(Hits against|Hits have .* against you|Monsters|Players|Break )|Thorns Critical|Equipped (Focus|Shield)|Rating with Bows|(Broken|Break) Armour|Armour Break/;
/** what holds only now and then, or grows with something, isn't a plain number */
const ONLY_THEN =
  /\b(while|when|during|if you (have )?(not )?been|if you've Dodge|per|against (Frozen|Shocked)|twice|doubled)\b|^(Breaks?|Every|Critical Hits Break|Fully|Inflicts?|Recover|Take|You (lose|have)|Defend|Grants|Convert|Hits with)\b/i;
const ruleFor = (ref: string) =>
  NOT_THAT.test(ref) || ONLY_THEN.test(ref)
    ? undefined
    : // crits of your minions are not your crits
      RULES.find(
        (r) =>
          r[2].test(ref) &&
          (!/^(Minions|Companions|Allies)\b/.test(ref) || r[0] === "minionDmg"),
      );

/** One stat line on its own, `ref` with # in place of the numbers */
export function scoreLine(
  itemClass: string,
  isWeapon: boolean,
  ref: string,
  value: number,
  as: { line: string; shown: string; tier?: number; second: boolean },
): ScoredMod {
  const els = elementsOf(ref);
  const best = topRoll(itemClass, as.line);
  if (els.length) {
    return {
      text: as.shown,
      els,
      value,
      key: els.length === 1 ? RES_KEY[els[0]] : null,
      quality: clamp(value / (best ?? RES_TOP[els[0]])),
      demand: els.reduce((a, e) => a + (e === "chaos" ? 6 : 4), 0),
      tier: as.tier,
    };
  }
  const rule = ruleFor(ref);
  const other = rule ? undefined : MARKET.find((r) => r[0].test(ref));
  const jewel = /Jewel/.test(itemClass);
  const inHand = isWeapon || CASTER_CLASS.test(itemClass);
  const raw = rule
    ? rule[4]
    : other
      ? inHand
        ? other[1]
        : other[2]
      : jewel
        ? 3
        : 1;
  const top = best ?? rule?.[3] ?? other?.[3];
  let quality = clamp(top ? Math.abs(value) / top : jewel ? 0.7 : 0.3);
  // less of something you want is no roll of it
  if (rule && value < 0) quality = 0;
  if (as.second && !best) quality *= 0.5; // second half of a hybrid mod
  return {
    text: as.shown,
    els,
    value,
    quality,
    key: rule?.[0] ?? null,
    demand: typeof raw === "object" ? (inHand ? raw.w : raw.x) : raw,
    tier: as.tier,
  };
}

const CASTER_CLASS = /^(Wands|Staves|Sceptres|Foci)$/;
const bare = (line: string) => line.replace(/^[+-]/, "").trim();

/** The item's own lines by template, so both numbers of "Adds # to #" can be shown as written */
function writtenLines(item: ParsedItem) {
  const out = new Map<string, string[]>();
  // a rune may give the same as a mod, and stands before it
  const others = item.isCorrupted ? / \(rune\)\s*$/ : / \((rune|enchant)\)\s*$/;
  for (const raw of item.rawText.split(/\r?\n/)) {
    if (others.test(raw)) continue;
    const line = raw
      .replace(/(\d)\([^)]*\d[^)]*\)/g, "$1")
      .replace(/ \([a-z ]+\)$/, "");
    const key = bare(line.replace(/\d+(?:\.\d+)?/g, "#"));
    if (key.includes("#")) out.set(key, [...(out.get(key) ?? []), line]);
  }
  return out;
}

const clamp = (n: number) => Math.max(0, Math.min(1, n));
const round1 = (n: number) => Math.round(n * 10) / 10;

function lineOf(template: string, value: number) {
  // two-number stats ("Adds # to #") only carry their average here
  const n = (template.match(/#/g) ?? []).length;
  return n === 1
    ? template.replace("#", String(round1(value)))
    : template.replaceAll("#", String(round1(value)));
}

/** the line itself says more than the name of the group */
const BY_LINE = new Set(["extraDmg", "typeDmg", "attackEle", "minionDmg"]);
function labelOf(m: ScoredMod) {
  const label =
    m.key && !BY_LINE.has(m.key)
      ? STAT_LABELS[m.key]
      : !m.els.length
        ? m.text
        : `${m.els.map((e) => e[0].toUpperCase() + e.slice(1)).join(" and ")} res`;
  return m.tier ? `${label} T${m.tier}` : label;
}

export const resOf = (mods: ScoredMod[], el: Element) =>
  mods.reduce((sum, m) => (m.els.includes(el) ? sum + m.value : sum), 0);

/** The mods as they count for you: one that does nothing for you gives no points */
export const forYou = (mods: ScoredMod[], s: PlayStyle): ScoredMod[] =>
  mods.map((m) => {
    if (uselessFor(m.text, s)) return { ...m, key: null, els: [] };
    // saved before the app told these apart
    if (m.els.length || (m.key && m.key !== "skillLevel")) return m;
    const ref = m.text.replace(/[+-]?\d+(?:\.\d+)?/g, "#");
    return { ...m, key: ruleFor(ref)?.[0] ?? null };
  });

/** What you want a mod, 0 to 5. Levels of all attack skills, or of all skills,
 * are worth as much as those of the kind of skill you use. */
export function weightOf(
  m: Pick<ScoredMod, "key" | "text" | "value">,
  weights: Record<string, number>,
): number {
  if (!m.key) return 0;
  if (m.key === "twoAttr")
    return Math.max(
      ...ATTRS.map(([key]) => (attrIn(m, key) ? (weights[key] ?? 0) : 0)),
    );
  const own = weights[m.key] ?? 0;
  if (SKILL_SPEED.test(m.text)) return Math.max(own, weights.castSpeed ?? 0);
  const all = m.key === "skillLevel" && ALL_SKILLS.exec(m.text);
  if (!all) return own;
  const kinds = ["meleeLevel", "projLevel"];
  if (!all[1]) kinds.push("minionLevel", "skillLevel");
  return Math.max(...kinds.map((k) => weights[k] ?? 0));
}

/** `base` is the resistance without the item in that slot. Resistance past 75% counts for nothing. */
export const fitOf = (...on: Parameters<typeof fitParts>) =>
  round1(fitParts(...on).reduce((a, p) => a + p.points, 0));

export interface FitPart {
  mod: ScoredMod;
  /** how much the build wants it, 0 to 5 */
  weight: number;
  points: number;
  /** some of the resistance goes past the cap */
  wasted: boolean;
}

/** The same, mod by mod */
export function fitParts(
  mods: ScoredMod[],
  weights: Record<string, number>,
  base: Partial<Record<Element, number>>,
  useCaps: boolean,
): FitPart[] {
  const used = {} as Record<Element, number>;
  for (const el of ELEMENTS) {
    const gain = resOf(mods, el);
    const from = base[el];
    used[el] =
      !useCaps || from === undefined || gain <= 0
        ? 1
        : clamp((RES_CAP - from) / gain);
  }
  return mods.flatMap((m) => {
    if (m.els.length) {
      const points = m.els.map(
        (el) =>
          (weights[RES_KEY[el]] ?? 0) * (m.value / RES_TOP[el]) * used[el],
      );
      return [
        {
          mod: m,
          weight: Math.max(...m.els.map((el) => weights[RES_KEY[el]] ?? 0)),
          points: points.reduce((a, p) => a + p, 0),
          wasted: m.els.some((el) => used[el] < 1),
        },
      ];
    }
    if (!m.key) return [];
    const weight = weightOf(m, weights);
    return [{ mod: m, weight, points: weight * m.quality, wasted: false }];
  });
}

export interface FitResult {
  usable: boolean;
  slot: string | null;
  slots: string[];
  score: number;
  wornScore: number | null;
  wornName: string | null;
  /** something is likely worn there, but the app doesn't know what */
  blind?: boolean;
  upgrade: boolean;
  /** its mods fit you better, yet the whole build gets weaker with it */
  weaker?: boolean;
  /** an upgrade by what it does, where the score of its mods says no */
  byNumbers?: boolean;
  /** you wear a unique there, and what only it does is in no number here */
  overUnique?: boolean;
  /** better by the numbers, but they don't know this line of the unique you wear */
  unknown?: string;
  /** it is the very piece you wear in `slot` */
  own?: boolean;
  /** what you would deal next to now, 0.1 = 10% more; null when it isn't known */
  damage: number | null;
  /** worked out for your whole build; otherwise it is weapon against weapon */
  whole: boolean;
  res: Array<{ el: Element; now: number; after: number; gain: number }>;
  /** 0-100, how sought-after the mods are in general */
  market: number;
  /** the mods that carry the value, best first */
  carrying: string[];
  dead: number;
  /** what you lack to wear it, such as 32 more Dexterity */
  lacks?: Array<{ name: string; more: number }>;
  /** what wearing it does to the attributes you need, in a sentence */
  wear?: string;
}

/** Everything worth keeping about a piece you wear */
export function wornFrom(
  item: ParsedItem,
  slot: string,
  extra: Pick<WornItem, "open"> & { emptySockets?: number } = {},
): WornItem {
  const s = item.augmentSockets;
  const open = extra.open ?? openAffixes(item);
  return {
    slot,
    name: nameOf(item),
    mods: scoreMods(item),
    base: item.info.name,
    category: item.category,
    rarity: item.rarity,
    quality: item.quality ?? 0,
    corrupted: Boolean(item.isCorrupted),
    damage: damageOf(item),
    runes: runeRes(item),
    sockets: s && {
      empty: Math.max(
        0,
        extra.emptySockets ??
          s.current - s.augments.filter((a) => a?.existing).length,
      ),
      current: s.current,
      max: s.normal,
    },
    open,
    free: open ? open.prefixes + open.suffixes : freeMods(item),
    itemLevel: item.itemLevel,
    ...(item.isFractured && { locked: true as const }),
    text: item.rawText,
  };
}

/** Pieces saved before 1.255 lack the enchantment of a corrupted one */
export function withEnchants(worn: WornItem[]): WornItem[] {
  let changed = false;
  const out = worn.map((w) => {
    if (!w.corrupted || !/ \(enchant\)\s*$/m.test(w.text ?? "")) return w;
    const read = parseClipboard(w.text!);
    if (read.isErr()) return w;
    const mods = scoreMods(read.value);
    if (mods.length <= w.mods.length) return w;
    changed = true;
    return { ...w, mods };
  });
  return changed ? out : worn;
}

/** What the runes in it add to your resistances */
export function runeRes(item: ParsedItem): WornItem["runes"] {
  const out: NonNullable<WornItem["runes"]> = {};
  for (const mod of item.newMods) {
    if (
      mod.info.type !== ModifierType.Augment &&
      mod.info.type !== ModifierType.AddedAugment
    )
      continue;
    for (const stat of mod.stats) {
      for (const el of elementsOf(stat.stat.ref)) {
        out[el] = (out[el] ?? 0) + (stat.roll?.value ?? 0);
      }
    }
  }
  return out;
}

export function nameOf(item: ParsedItem) {
  if (item.rarity !== ItemRarity.Rare) return item.info.name;
  return firstLine(item) ?? item.info.name;
}
/** the line under the rarity. Copied on Windows, lines end in \r\n. */
const firstLine = (item: ParsedItem) =>
  /^Rarity: .+\r?\n(.+)$/m.exec(item.rawText)?.[1].trim();

/** The whole name, for lists: two items of the same base must not look alike */
export function titleOf(item: ParsedItem): string {
  const { info } = item;
  const base = info.unique || !info.name ? info.refName : info.name;
  if (item.rarity === ItemRarity.Magic) return firstLine(item) ?? base;
  if (item.rarity !== ItemRarity.Rare) return base;
  const name = nameOf(item);
  if (name !== base) return `${name}, ${base}`;
  return item.isUnidentified ? `${base}, unidentified` : base;
}
/** The mods that say most about it, as written on the item */
export const mainMods = (item: ParsedItem): string[] =>
  item.rarity === ItemRarity.Rare || item.rarity === ItemRarity.Magic
    ? scoreMods(item)
        .sort((a, b) => b.demand * b.quality - a.demand * a.quality)
        .slice(0, 4)
        .map((m) => m.text)
    : [];

/** Only the game's advanced copy names every prefix and suffix */
export function openAffixes(item: ParsedItem): WornItem["open"] {
  if (item.rarity !== ItemRarity.Rare || item.isCorrupted) return undefined;
  const count = (side: string) =>
    item.newMods.filter((m) => m.info.generation === side).length;
  const p = count("prefix");
  const s = count("suffix");
  if (!(p + s)) return undefined;
  // text from a build names no sides: they are looked up, and a line that isn't
  // in the tables counts as a prefix. With too many of those nothing is sure.
  if (
    p > 3 &&
    item.newMods.some(
      (m) => m.info.generation === "prefix" && m.info.tier == null,
    )
  )
    return undefined;
  return { prefixes: Math.max(0, 3 - p), suffixes: Math.max(0, 3 - s) };
}

/** Without prefixes and suffixes named only the lines can be counted. Two mods in
 * one line look like one, so this can be one too many. */
function freeMods(item: ParsedItem) {
  if (item.rarity !== ItemRarity.Rare || item.isCorrupted || item.isMirrored)
    return undefined;
  const has = item.newMods.filter(
    (m) =>
      !REPLACEABLE.has(m.info.type) && m.info.type !== ModifierType.Implicit,
  ).length;
  return has ? Math.max(0, 6 - has) : undefined;
}

/** The item without its price tag, so a new tag doesn't make it a new item */
export const itemKey = (item: ParsedItem) =>
  item.rawText
    .replace(/(?:\r?\n-+)?\r?\n(?:[^\r\n:]*: )?~(?:b\/o|price) [^\r\n]*/g, "")
    .trim();
const guardOf = (item: ParsedItem, slot: string, cfg: GloamConfig) =>
  fullOf(
    cfg,
    "guard",
  )([{ slot, text: item.rawText, runes: takesRunes(item.rawText) }]);
/** Where it does the most for your whole build; your weakest piece until that is known */
function bestSwap<T extends { slot: string }>(
  item: ParsedItem,
  worn: T[],
  cfg: GloamConfig,
): T {
  if (worn.length < 2) return worn[0];
  const known = worn.map(({ slot }) => {
    const damage = fullOf(cfg)([{ slot, text: item.rawText }]);
    const guard = damage === undefined ? damage : guardOf(item, slot, cfg);
    if (guard === undefined) return undefined;
    // much more of the little you do with the second set is still little
    const share = slot.startsWith("Set II ") ? secondShare(cfg) : 1;
    return damage! * share + guard;
  });
  if (known.some((n) => n === undefined)) {
    // a weapon goes where it beats the one of its own kind the most
    const mine = damageOf(item);
    const rows = mine
      ? compareWeapons(
          mine,
          item.category,
          cfg.worn,
          critNow(cfg.character?.stats, cfg.worn),
        ).sort((a, b) => b.more - a.more)
      : [];
    const [best] = rows.flatMap(
      (r) => worn.find((w) => w.slot === r.slot) ?? [],
    );
    return best ?? worn[0];
  }
  return worn[known.indexOf(Math.max(...(known as number[])))];
}

const sumOf = (mods: ScoredMod[]) =>
  mods
    .map((m) => `${m.key} ${Math.round(m.value)}`)
    .sort()
    .join();
/** The piece of yours that this item is, or was before you crafted on it */
export function wornAs<T extends WornItem>(
  item: ParsedItem,
  worn: T[],
): T | undefined {
  if (item.isUnidentified || !item.category) return undefined;
  return worn.find((w) => {
    if (w.text && itemKey({ rawText: w.text } as ParsedItem) === itemKey(item))
      return true;
    if (w.rarity !== item.rarity || w.name !== nameOf(item)) return false;
    // a rare's name is its own, but others have the same unique or magic one
    if (item.rarity === ItemRarity.Rare) return w.base === item.info.name;
    return w.mods.length > 0 && sumOf(w.mods) === sumOf(scoreMods(item));
  });
}

/** clearly more on the whole, and no clear loss on one side */
const clearly = (g: Gain) =>
  both(g) >= 0.08 && (g.damage ?? 0) > -0.05 && (g.survival ?? 0) > -0.05;

/** What 1% of movement speed may cost in damage and survival: 30% more makes up
 * for 6%. A rule of thumb */
const PACE = 0.002;
/** damage and survival together, from where a piece needs no good mods: a base can do
 * it alone */
const MUCH = 0.5;

/** `slot`: compare with the piece in this slot instead of your weakest one */
export function evaluateFit(
  item: ParsedItem,
  cfg: GloamConfig,
  slot?: string,
): FitResult {
  const mods = scoreMods(item);
  const style = styleOf(cfg);
  const slots = slot ? [slot] : slotsFor(item, cfg);
  const usable = slots.length > 0 && !item.isUnidentified;
  const without = (worn?: ScoredMod[]) => {
    const base: Partial<Record<Element, number>> = {};
    for (const el of ELEMENTS) {
      const now = cfg.res[el];
      if (now != null) base[el] = now - (worn ? resOf(worn, el) : 0);
    }
    return base;
  };
  const worn = cfg.worn
    .filter((w) => slots.includes(w.slot))
    .map((w) => ({ ...w, mods: settled(w.mods, besides(cfg.worn, w.slot)) }))
    .map((w) => ({
      ...w,
      fit: fitOf(
        forYou(w.mods, style),
        cfg.weights,
        without(w.mods),
        cfg.useCaps,
      ),
    }))
    .sort((a, b) => a.fit - b.fit);
  const empty = slots.find((s) => !worn.some((w) => w.slot === s));
  // a slot is only known to be empty once your character was read in
  const bare = (s?: string) =>
    Boolean(s && cfg.character?.geared && !cfg.character.geared.includes(s));
  // the second ring goes in the free place and not on top of the first
  const free =
    !slot && usable
      ? slots.find(
          (s) => !/^Set /.test(s) && bare(s) && !worn.some((w) => w.slot === s),
        )
      : undefined;
  const same = slot ? undefined : wornAs(item, worn);
  const own = Boolean(
    same &&
    sumOf(cfg.worn.find((w) => w.slot === same.slot)!.mods) === sumOf(mods),
  );
  // a unique is there for what only it does, so with a choice it stays on
  const rares = worn.filter((w) => w.rarity !== "Unique");
  const choice = slot || !rares.length ? worn : rares;
  const swap = same ?? bestSwap(item, usable ? choice : [choice[0]], cfg);
  const weakest = free && !same ? undefined : swap;
  const score = fitOf(
    forYou(settled(mods, besides(cfg.worn, weakest?.slot)), style),
    cfg.weights,
    without(weakest?.mods),
    cfg.useCaps,
  );
  const change = resChange(
    { res: cfg.res, worn: cfg.worn },
    weakest ? [weakest.slot] : [],
    [{ slot: weakest?.slot ?? free ?? "", mods }],
  );
  const res = !usable
    ? []
    : ELEMENTS.flatMap((el) => {
        const now = cfg.res[el];
        if (now == null) return [];
        const gain = Math.round(change[el]);
        return gain ? [{ el, now, after: now + gain, gain }] : [];
      });
  const mine = usable && weakest ? damageOf(item) : null;
  const whole =
    usable && weakest
      ? fullOf(cfg)([{ slot: weakest.slot, text: item.rawText }])
      : undefined;
  const guard =
    whole !== undefined ? guardOf(item, weakest!.slot, cfg) : undefined;
  /** damage and survival of your whole build with it on, added up */
  const all =
    whole !== undefined && guard !== undefined ? whole + guard : undefined;
  const byWeapon = mine
    ? (compareWeapons(
        mine,
        item.category,
        cfg.worn,
        critNow(cfg.character?.stats, cfg.worn),
      ).find((r) => r.slot === weakest!.slot)?.more ?? null)
    : null;
  const damage = whole ?? byWeapon;
  // a ring can cost some damage and still be what you need; a weapon can't
  const softer = damage != null && damage <= (mine ? -0.05 : -0.15);
  const fits = weakest
    ? score > weakest.fit * 1.1 && score > weakest.fit + 0.5
    : score >= (free ? 1 : 6);
  // the score only knows the mods; the whole build knows what they do for you
  // without a build code your panel and weapons say what it does; the score
  // alone misses what a unique or a lopsided rare adds up to
  const guess =
    usable && weakest && !mine && !cfg.character?.code
      ? gainOf(
          { ...meOf(cfg), full: undefined, guard: undefined },
          weakest.slot,
          mods,
          null,
          item.rawText,
        )
      : null;
  // no number of the build holds how fast you run, and boots are bought for it
  const runs = (list: ScoredMod[] = []) =>
    list.reduce((a, m) => a + (m.key === "moveSpeed" ? m.value : 0), 0);
  const pace = PACE * Math.max(0, runs(mods) - runs(weakest?.mods));
  // a guess has to be clearer than the whole build before it overrules a score
  const weaker =
    fits &&
    (all !== undefined ? all + pace <= -0.03 : !!guess && both(guess) <= -0.1);
  const better = fits && !weaker;
  const unique = item.rarity === ItemRarity.Unique;
  const numbers =
    guess != null &&
    clearly(guess) &&
    // what only the unique you wear does is in no number
    weakest!.rarity !== "Unique" &&
    score >= weakest!.fit * (unique ? 0.5 : 0.85) &&
    !(unique && hasCatch(mods.map((m) => m.text)));
  // the whole build says it is a lot better, with no clear loss on one side:
  // then the score of its mods, which knows less, has no veto
  const plain =
    all !== undefined &&
    weakest!.rarity !== "Unique" &&
    clearly({ damage: whole!, survival: guard! }) &&
    all - PACE * Math.max(0, runs(weakest!.mods) - runs(mods)) >=
      (score >= weakest!.fit * 0.5 ? 0.15 : MUCH);
  // mods can look better on a weapon that hits softer, so its damage has a say
  const upgrade =
    usable &&
    !own &&
    (damage == null
      ? better || numbers
      : softer
        ? false
        : better ||
          ((all ?? damage) >= 0.08 && score >= weakest!.fit * 0.85) ||
          plain);
  /** what only the unique does may be why you wear it; twice as good is clear anyway */
  const unknown =
    upgrade &&
    all !== undefined &&
    all < 1 &&
    weakest!.rarity === "Unique" &&
    skillsOf(cfg)?.silent?.[weakest!.slot]?.[0];
  const ranked = [...mods].sort(
    (a, b) => b.demand * b.quality - a.demand * a.quality,
  );
  return {
    usable,
    slots,
    slot: weakest?.slot ?? free ?? empty ?? null,
    score,
    wornScore: weakest?.fit ?? null,
    wornName: weakest?.name ?? null,
    blind: usable && !weakest && !bare(free ?? empty),
    upgrade: upgrade && !unknown,
    weaker,
    byNumbers: upgrade && !better,
    overUnique: upgrade && whole === undefined && weakest?.rarity === "Unique",
    ...(unknown && { unknown }),
    own,
    damage,
    whole: whole !== undefined,
    res,
    market: Math.min(
      100,
      Math.round(
        (100 * mods.reduce((a, m) => a + m.demand * m.quality, 0)) / 26,
      ),
    ),
    carrying: ranked
      .filter((m) => m.demand * m.quality >= 2.5)
      .slice(0, 3)
      .map(labelOf),
    dead: mods.filter((m) => m.demand * m.quality < 0.8).length,
    ...(usable ? wearOf(item, mods, cfg, weakest) : {}),
  };
}

export const ATTRS = [
  ["str", "Str", "Strength"],
  ["dex", "Dex", "Dexterity"],
  ["int", "Int", "Intelligence"],
] as const;
export type Attr = (typeof ATTRS)[number][0];
/** what a mod gives of one attribute */
export const attrIn = (
  m: Pick<ScoredMod, "key" | "text" | "value">,
  key: Attr,
): number =>
  m.key === key ||
  m.key === "allAttr" ||
  (m.key === "twoAttr" &&
    TWO_ATTR.exec(m.text)
      ?.slice(1)
      .includes(ATTRS.find((a) => a[0] === key)![2]))
    ? m.value
    : 0;
export const givesOf = (mods: ScoredMod[], key: Attr) =>
  mods.reduce((n, m) => n + attrIn(m, key), 0);
const joined = (parts: string[]) =>
  parts.join(", ").replace(/, ([^,]*)$/, " and $1");

/**
 * The attributes a piece asks for that you lack, counting what the piece you
 * take off for it gives.
 */
export function attrsShort(
  req: { str?: number; dex?: number; int?: number },
  stats: Record<string, number>,
  off: ScoredMod[] = [],
): Array<{ name: string; need: number; have: number; more: number }> {
  // not known: read before they were kept, or made from your gear and skills
  if (!("Dex" in stats)) return [];
  return ATTRS.flatMap(([key, stat, name]) => {
    const need = req[key] ?? 0;
    const have = (stats[stat] ?? 0) - givesOf(off, key);
    return need > have ? [{ name, need, have, more: need - have }] : [];
  });
}

/** what the gear you take off for a slot gives of each attribute */
export const attrsOff = (worn: WornItem[], slot: string) => {
  const mods = worn.find((w) => w.slot === slot)?.mods ?? [];
  return {
    str: givesOf(mods, "str"),
    dex: givesOf(mods, "dex"),
    int: givesOf(mods, "int"),
  };
};

/**
 * Whether you can wear it, and what it does to the attributes your gems and
 * gear need. Its own attributes don't count towards its own requirement.
 */
export function wearOf(
  item: ParsedItem,
  mods: ScoredMod[],
  cfg: GloamConfig,
  swap?: { slot: string; mods: ScoredMod[] },
): Pick<FitResult, "lacks" | "wear"> {
  const stats = statsNow(cfg);
  if (!cfg.character && !("Dex" in stats)) return {};
  const level = item.requires?.level ?? 0;
  const short = attrsShort(item.requires ?? {}, stats, swap?.mods);
  const lacks = short.map(({ name, more }) => ({ name, more }));
  const needs = short.map((l) => `${l.need} ${l.name}`);
  const haves = short.map((l) => l.have);
  // only worth saying when the piece you take off gave some of it
  const off =
    swap &&
    ATTRS.some(
      ([key, , name]) =>
        lacks.some((l) => l.name === name) && givesOf(swap.mods, key) > 0,
    )
      ? ` with your ${slotWords(swap.slot)} off`
      : "";
  if (lacks.length)
    return {
      lacks,
      wear: `It needs ${joined(needs)}, and${off} you have ${joined(haves.map(String))}, so ${joined(lacks.map((l) => `${l.more} more ${l.name}`))} first.`,
    };
  if (cfg.level && level > cfg.level)
    return {
      lacks: [{ name: "levels", more: level - cfg.level }],
      wear: `It needs level ${level}, and you are ${cfg.level}.`,
    };
  // what your gems and gear ask for, with this one on in place of yours
  const lines: string[] = [];
  for (const [key, stat, name] of ATTRS) {
    const need = stats[`Req${stat}`] ?? 0;
    const now = stats[stat] ?? 0;
    const after =
      now - (swap ? givesOf(swap.mods, key) : 0) + givesOf(mods, key);
    if (after === now || need <= Math.min(now, after)) continue;
    lines.push(
      after >= need
        ? `With it on you have the ${need} ${name} you need, so what was switched off works again.`
        : after > now
          ? `With it on you have ${after} of the ${need} ${name} you need, ${need - after} short.`
          : `With it on you have ${after} ${name}, ${need - after} short of the ${need} you need${now >= need ? ", so something you use switches off" : ""}.`,
    );
  }
  return lines.length ? { wear: lines.join(" ") } : {};
}

export interface Listing {
  /** in exalted */
  ex: number;
  seller: string;
  /** hours since it was put up, when known */
  age?: number;
  /** how much of what counts it shares with yours, 0 to 1 */
  like?: number;
  /** at least as good as yours in everything that counts */
  asGood?: boolean;
  /** how much more there is on it than on yours, 0 when they are even */
  more?: number;
  /** how much of its search was looked at, cheapest first, 0 to 1 */
  reach?: number;
  /** can be bought on the spot, so the price is real */
  instant?: boolean;
}

export interface PriceInfo {
  /** all in exalted */
  low: number;
  /** the average, close matches counting most */
  mid: number;
  count: number;
  source: "listings" | "poe.ninja";
  /** put it up at this to sell within a day or so */
  list: number;
  /** put it up at this to sell now */
  quick: number;
  trust: "good" | "fair" | "thin";
  /** very cheap listings left out as likely bait or mistakes */
  skipped: number;
  notes: string[];
  /** when it was looked up, if that was an earlier check of yours */
  from?: number;
  /** how much each point of better mods adds here, in log */
  slope?: number;
  /** nothing as good was up, so it is somewhere in here */
  span?: [number, number];
  /** the cheapest that is at least as good as yours */
  cap?: number;
  /** the list price before your own sales had a say, and what they said */
  raw?: number;
  lesson?: string;
  /** you set it yourself */
  own?: boolean;
  /** an average of finished exchange trades */
  finished?: boolean;
}

export type VerdictKind =
  "BUY" | "FLIP" | "KEEP" | "SELL" | "SKIP" | "PASS" | "CHECK";
export interface Verdict {
  kind: VerdictKind;
  why: string;
  provisional: boolean;
}

export const median = (sorted: number[]) => {
  const m = sorted.length >> 1;
  return sorted.length % 2 ? sorted[m] : (sorted[m - 1] + sorted[m]) / 2;
};

/** Hours. Prices move too fast for anything older. */
export const FRESH = 24;

/**
 * How much the asking price grows with what is on the item, read off the
 * listings themselves. A few listings can't say, so it leans on a usual value.
 */
function perPoint(
  s: Listing[],
  weigh: (l: Listing) => number,
  usual: number,
): number {
  const sure = 25;
  const all = s.reduce((a, l) => a + weigh(l), 0);
  if (!all) return usual;
  const x = s.reduce((a, l) => a + weigh(l) * (l.more ?? 0), 0) / all;
  const y = s.reduce((a, l) => a + weigh(l) * Math.log(l.ex), 0) / all;
  let xy = sure * usual;
  let xx = sure;
  for (const l of s) {
    const dx = (l.more ?? 0) - x;
    xy += weigh(l) * dx * (Math.log(l.ex) - y);
    xx += weigh(l) * dx * dx;
  }
  return Math.min(0.4, Math.max(0, xy / xx));
}

/** a close copy */
export const CLOSE = 0.75;
/** points a listing may be short of yours and still tell its price */
const SHORT = 3;
export const isNear = (l?: { like: number; more: number }) =>
  l != null && l.like >= CLOSE && l.more > -SHORT;

/** a guess needs no decimals */
const whole = (n: number) => (n >= 3 ? Math.round(n) : n);
/** How far off a price by weaker ones alone was in 8 of 10 made-up cases */
const UNDER = 2;
const OVER = 2.5;

/** with less than this of a search looked at, only its bargain bin was seen */
const SEEN = 0.4;

/** Rule of thumb: how much too dear one is that sat for a whole day, in log */
const SITS = 0.3;

/** Half the weight lies under it */
function middle<T>(s: T[], of: (l: T) => number, weigh: (l: T) => number) {
  const up = [...s].sort((a, b) => of(a) - of(b));
  let left = up.reduce((a, l) => a + weigh(l), 0) / 2;
  return of(up.find((l) => (left -= weigh(l)) <= 0) ?? up.at(-1)!);
}

/**
 * The going price, from what others ask for similar items in the past 24 hours.
 *
 * The average is taken over the cheapest sellers, since the dear ones wait.
 * It is an average of ratios: one at 1 and one at 100 make 10, not 50. A listing
 * that shares little with yours counts little. And nobody pays more for yours
 * than for a better one that is up for less, so those cap the price.
 */
export function priceFromListings(
  listings: Listing[],
  /** how many of the item's own mods the search asked for; null when it does not matter */
  modsMatched: number | null = null,
  /**
   * None is close, so the gap to yours decides. Measured on made-up markets,
   * each point then counts more, or good items come out too cheap.
   */
  far = false,
): PriceInfo | null {
  const bySeller = new Map<string, Listing>();
  const worth = (l: Listing) => l.ex / Math.max(0.3, l.like ?? 1);
  for (const l of listings) {
    if (!(l.ex > 0) || (l.age ?? 0) > FRESH) continue;
    const had = bySeller.get(l.seller);
    // of one seller's several, the one that says most about yours
    if (!had || worth(l) < worth(had)) bySeller.set(l.seller, l);
  }
  let s = [...bySeller.values()].sort((a, b) => a.ex - b.ex);
  if (!s.length) return null;

  // A cheap one nobody can buy on the spot is bait. One put up minutes ago is
  // a mistake about to be snapped up. Any other cheap one is a real price.
  let skipped = 0;
  // Price fixers post several of them from several accounts. What can be bought
  // on the spot can't be faked, so with enough of those they are the measure.
  const real = s.filter((l) => l.instant && (l.age ?? 0) >= 0.5);
  if (real.length >= 3) {
    const usual = median(real.slice(0, 5).map((l) => l.ex));
    const bait = (l: Listing) => !l.instant && l.ex < 0.45 * usual;
    skipped = s.filter(bait).length;
    s = s.filter((l) => !bait(l));
  }
  for (
    let n = 0;
    n < 3 &&
    s.length >= 5 &&
    s[0].ex < 0.45 * median(s.slice(1, 6).map((l) => l.ex)) &&
    (!s[0].instant || (s[0].age ?? 0) < 0.5);
    n += 1
  ) {
    s.shift();
    skipped += 1;
  }
  // The cheapest few of thousands cost next to nothing whatever is on them, so
  // they say little about a better one, and nothing about what a mod adds.
  const bin = (l: Listing) =>
    (l.reach ?? 1) < SEEN && !isNear({ like: l.like ?? 1, more: l.more ?? 0 });
  // nothing but that bin to go by: the gap to yours decides
  const open = s.some(bin) && !s.some((l) => !bin(l));
  const wide = far || open;
  // nothing as good or nearly, so there is a range and no price
  const lost = !s.some(
    (l) =>
      (l.more ?? 0) > 0 || isNear({ like: l.like ?? 1, more: l.more ?? 0 }),
  );
  // close in what counts, and not much better or worse in the rest
  const weigh = (l: Listing) =>
    Math.max(
      0.02,
      (l.like ?? 1) ** 4 / (1 + ((l.more ?? 0) / 4) ** 2) / (bin(l) ? 4 : 1),
    );
  const slope = perPoint(
    s.filter((l) => !bin(l)).slice(0, 20),
    weigh,
    wide ? 0.27 : 0.2,
  );
  // what each would ask if it had what yours has
  // An extra mod on yours adds a little less than a missing one takes away:
  // nobody has shown yet that a buyer pays for it. And one that is still up
  // after most of a day asks too much, since the fair ones are gone by then.
  const level = (l: Listing) => {
    const more = l.more ?? 0;
    return (
      Math.log(l.ex) -
      slope * (more < 0 ? more * (wide ? 0.9 : 0.8) : more) -
      SITS * Math.min(1, (l.age ?? 0) / FRESH)
    );
  };
  // asks far over the rest are hopes, not prices
  if (s.length >= 4) {
    const usual = middle(s, level, weigh);
    s = s.filter((l) => level(l) <= usual + Math.log(2));
  }
  // the dozen that say most about yours
  s = [...s]
    .sort((a, b) => weigh(b) - weigh(a))
    .slice(0, 12)
    .sort((a, b) => a.ex - b.ex);
  const all = s.reduce((a, l) => a + weigh(l), 0);
  const mid = Math.max(
    s[0].ex * 0.5,
    Math.exp(
      (s.reduce((a, l) => a + weigh(l) * level(l), 0) / all +
        middle(s, level, weigh)) /
        2,
    ),
  );
  const better = s.filter((l) => l.asGood ?? true);
  // with many just as good, being second cheapest still sells
  const cap = better.length ? better[better.length >= 8 ? 1 : 0].ex : Infinity;
  // a little under the average, so yours goes before the others
  const list = Math.min(mid * 0.92, cap);
  const low = s[0].ex;
  // the cheapest that is nearly the same, not the cheapest of them all
  const near = s.find((l) => (l.like ?? 1) >= 0.8) ?? s[0];
  const quick = Math.min(near.ex, list) * 0.9;

  const at = (q: number) => s[Math.floor((s.length - 1) * q)].ex;
  const spread = at(0.75) / at(0.25);
  const notes: string[] = [];
  if (skipped) {
    notes.push(
      `Left out ${skipped} listing${skipped > 1 ? "s" : ""} far under the rest: price fixing, bait or a mistake.`,
    );
  }
  let trust: PriceInfo["trust"] =
    all >= 5 && spread <= 2
      ? "good"
      : all >= 2.5 && spread <= 4
        ? "fair"
        : "thin";
  if (lost) {
    trust = "thin";
    notes.push(
      "Weaker ones don't tell what a better one brings, so the range goes by how much more yours has. Start near the top and drop it by a tenth each day it sits.",
    );
  } else if (s.length < 4) {
    notes.push(
      `Only ${s.length} seller${s.length > 1 ? "s" : ""} in the past 24 hours. Start here and drop it by a tenth each day it sits.`,
    );
  } else if (spread > 4) {
    notes.push(
      "Asking prices are far apart. Start here and drop it by a tenth each day it sits.",
    );
  } else if (trust === "thin") {
    notes.push(
      "None is a close match, so this is a rough guess. Start here and drop it by a tenth each day it sits.",
    );
  }
  if (modsMatched != null && modsMatched < 2) {
    trust = "thin";
    notes.push(
      modsMatched
        ? "The search matched only one of its mods. Tick the best two or three and search again."
        : "The search matched none of its mods. Tick the best two or three and search again.",
    );
  }
  return {
    low,
    mid,
    count: s.length,
    source: "listings",
    list,
    quick,
    trust,
    skipped,
    notes,
    slope,
    ...(lost && {
      span: [whole(list / UNDER), whole(list * OVER)] as [number, number],
    }),
    ...(better.length && { cap }),
  };
}

/** A poe.ninja average, for things that are all alike */
/** `from`: when these prices were loaded, if they are not of this session */
export const priceFromAverage = (
  ex: number,
  from?: number,
  finished = false,
): PriceInfo => ({
  ...(finished && { finished }),
  low: ex,
  mid: ex,
  count: 1,
  source: "poe.ninja",
  list: ex,
  quick: ex * 0.9,
  trust: "fair",
  skipped: 0,
  notes: [
    finished
      ? "The average of the exchange's finished trades of the last hours."
      : "An average, not live listings. Press Search to check it.",
    ...(from
      ? [
          `The price server gives no answer, so this one is from ${Math.max(1, Math.round((Date.now() - from) / 6e4 / 60))} h ago.`,
        ]
      : []),
  ],
});

/** What one chaos and one divine are worth in exalted right now */
export interface Rates {
  chaos: number | null;
  divine: number | null;
}
type Coin = "exalted" | "chaos" | "divine";

/** Currencies worth more than an exalted, dearest first */
const steps = (rates: Rates) =>
  (["divine", "chaos"] as const)
    .flatMap((coin) => {
      const each = rates[coin];
      return each && each > 1.5 ? [{ coin, each }] : [];
    })
    .sort((a, b) => b.each - a.each);

/**
 * The game only takes whole numbers. So: the dearest currency that hits the price
 * within 5% in whole coins. From five coins up, rounding costs little enough anyway.
 */
export function toListPrice(
  ex: number,
  rates: Rates,
): { amount: number; currency: Coin } {
  for (const { coin, each } of steps(rates)) {
    const exact = ex / each;
    const whole = Math.round(exact);
    if (whole < (coin === "divine" ? 1 : 3)) continue;
    if (whole >= 5 || Math.abs(exact - whole) / exact <= 0.05) {
      return { amount: whole, currency: coin };
    }
  }
  return { amount: Math.max(1, Math.round(ex)), currency: "exalted" };
}

/** The currency to read a price in: divine from about one, chaos from five */
export function readIn(ex: number, rates: Rates): { coin: Coin; each: number } {
  return (
    steps(rates).find(
      ({ coin, each }) => ex / each >= (coin === "divine" ? 0.95 : 5),
    ) ?? { coin: "exalted", each: 1 }
  );
}

/** Under this no mod is worth a search. Over the other an item never goes to waste unseen. */
export const JUNK = 12;
const DECENT = 25;

/** What it gives of a resistance you are well short of, the shortest first, while
 * the piece it would replace isn't known; "" when it isn't good enough to wear */
function mendsYou(fit: FitResult): string {
  if (!fit.upgrade || !fit.blind) return "";
  const [r] = fit.res
    .map((r) => ({
      ...r,
      gap: (r.el === "chaos" ? CHAOS_GOAL : RES_CAP) - r.now,
    }))
    .filter((r) => r.gain >= 10 && r.gap >= 10)
    .sort((a, b) => b.gap - a.gap);
  return r
    ? `It gives +${r.gain}% ${r.el}, and you have ${r.now}%.`
    : "It suits your build well.";
}

/** ask: the price tag on the item, in exalted, when it is someone's listing */
export function verdict(
  ...args: Parameters<typeof judged>
): ReturnType<typeof judged> {
  const v = wearing(judged(...args), args[1]);
  const [, fit, , ask] = args;
  if (fit.unknown && ask == null)
    return {
      ...v,
      kind: v.kind === "SKIP" ? "CHECK" : v.kind,
      why: `${v.why} By the numbers it beats your ${slotWords(fit.slot!)} (${fit.wornName}), but they don't know its line “${fit.unknown}”, so weigh that yourself.`,
    };
  const mends = ask == null ? mendsYou(fit) : "";
  if (!mends || !["SELL", "SKIP", "CHECK"].includes(v.kind)) return v;
  const slot = slotWords((fit.slot ?? fit.slots[0])!);
  return {
    ...v,
    kind: v.kind === "SKIP" ? "CHECK" : v.kind,
    why: `${mends} Hold it against your ${slot} first. ${
      v.kind === "SELL" ? "If yours is better, sell this one." : v.why
    }`,
  };
}

/** a piece for you says whether you can wear it, and what it does to your attributes */
function wearing(v: Verdict, fit: FitResult): Verdict {
  if (!fit.wear || !fit.upgrade || !["KEEP", "BUY", "CHECK"].includes(v.kind))
    return v;
  return { ...v, why: `${v.why} ${fit.wear}` };
}

function judged(
  item: ParsedItem,
  fit: FitResult,
  price: PriceInfo | null,
  ask: number | null,
  minSellEx: number,
  /** the market was searched, so no price means nobody sells one like it */
  searched = false,
): Verdict {
  const say = (
    kind: VerdictKind,
    why: string,
    provisional = !price || price.trust === "thin",
  ): Verdict => ({ kind, why, provisional });
  if (item.isUnidentified && !price) return say("CHECK", "Identify it first.");
  if (price && ask != null) {
    const under = Math.round(100 - (100 * ask) / price.mid);
    if (ask <= price.mid * 0.7 && fit.upgrade && !fit.blind) {
      return say("BUY", `Asking ${under}% under similar listings.`);
    }
    if (ask <= price.mid * 1.1 && fit.upgrade && !fit.blind) {
      return say("BUY", "Fair price and it fits your build.");
    }
    const deal = judge(ask, price);
    if (deal.call === "bargain") {
      return say(
        "FLIP",
        `Asking ${under}% under similar listings, and even a quick sale leaves a profit.${fit.upgrade && fit.blind ? " It suits your build too, so hold it against yours first." : ""}`,
      );
    }
    if (ask <= price.mid * 1.1 && fit.upgrade) {
      return say(
        "CHECK",
        `${ask <= price.mid * 0.7 ? `Asking ${under}% under similar listings` : "A fair price"}, and it suits your build. Hold it against your ${slotWords((fit.slot ?? fit.slots[0])!)} before you buy.`,
      );
    }
    if (ask <= price.mid * 0.7) {
      return say(
        "PASS",
        deal.call === "unsure"
          ? "Looks cheap, but there is too little to compare it with to bet on it."
          : "Cheaper than most, but too little is left if you have to sell it fast.",
      );
    }
    if (price.span && ask >= price.span[0]) {
      return ask <= price.span[1]
        ? say(
            "CHECK",
            "Only weaker ones are up to compare it with, so nobody can say if that is a fair price.",
          )
        : say(
            "PASS",
            "Asks more than the weaker ones on sale would suggest, and nothing as good is up to compare it with.",
          );
    }
    return say(
      "PASS",
      ask > price.mid * 1.1
        ? "Asking more than similar listings."
        : "Fair price, but no flip margin and no upgrade.",
    );
  }
  if (ask != null && item.rarity !== ItemRarity.Normal) {
    return say(
      "CHECK",
      searched
        ? `Nobody else put one like it up in the past 24 hours, so there is nothing to compare the price with.${fit.upgrade ? (fit.blind ? " It suits your build." : " It would be an upgrade for you.") : ""}`
        : "No price to compare with yet. Look it up.",
    );
  }
  if (fit.upgrade && !fit.blind && fit.wornScore == null && ask == null)
    return say(
      "KEEP",
      `You wear nothing as your ${slotWords((fit.slot ?? fit.slots[0])!)}, so it helps at once.`,
    );
  // beating a piece you saved is a fact; beating an unknown one is not
  if (fit.upgrade && fit.wornScore != null && ask == null) {
    return say(
      "KEEP",
      `Better than your ${slotWords(fit.slot!)} (${fit.wornName})${
        fit.damage != null && fit.damage >= 0.02
          ? `, about ${Math.round(fit.damage * 100)}% more ${fit.whole ? "damage" : "weapon damage"}${fit.slot!.startsWith("Set II ") ? " while you hold that set" : ""}`
          : ""
      }.${item.rarity === ItemRarity.Normal ? " It is white, so there is room to craft on it too." : ""}`,
    );
  }
  const forMaps =
    item.category === ItemCategory.Tablet || item.category === ItemCategory.Map;
  if (forMaps && !price) {
    return say("CHECK", "Look it up to see what it sells for.");
  }
  if (forMaps && price!.list < minSellEx) {
    return say("KEEP", "Too cheap to list. Use it yourself.");
  }
  if (price) {
    if (price.list >= minSellEx) {
      return say(
        "SELL",
        whitePitch(item)?.why ?? "Worth putting on the market.",
      );
    }
    // a few poor matches are no reason to leave a decent item behind
    if (price.trust === "thin" && fit.market >= DECENT) {
      return say(
        "SELL",
        "Good mods, but too few like it to be sure. Ask more first and lower it each day.",
      );
    }
    return say("SKIP", "Similar ones go for less than your minimum.");
  }
  const white = whiteBase(item);
  if (white) {
    if (white.chance || white.quality || white.sockets) {
      return say(
        "SELL",
        `${whitePitch(item)!.why} ${searched ? "Nobody put one up in the past 24 hours, so ask a price you like and lower it a little each day." : "Look it up for a price."}`,
      );
    }
    return searched
      ? say("SKIP", "Nobody sells this base, so nobody is looking for it.")
      : say("CHECK", "A white base. Look it up to see if crafters want it.");
  }
  const gear =
    item.rarity === ItemRarity.Rare || item.rarity === ItemRarity.Magic;
  if (searched) {
    return !gear || item.category === ItemCategory.Relic || fit.market >= DECENT
      ? say(
          "SELL",
          "Nobody put one like it up in the past 24 hours. Ask a price you like and lower it a little each day.",
        )
      : say(
          "SKIP",
          "Nobody sells one like it, and buyers look for more than it has.",
        );
  }
  if (!gear) return say("CHECK", "No price yet. Look it up.");
  // their mods only count inside the Trial, so the scores know none of them
  if (item.category === ItemCategory.Relic)
    return say("CHECK", "Relics have mods of their own. Look it up.");
  if (fit.market >= 40)
    return say("SELL", "In-demand mods. Look it up for a price to list at.");
  if (fit.market < JUNK && !fit.upgrade)
    return say("SKIP", "Too little on it that buyers look for.");
  return say("CHECK", "Middling mods. Look it up to settle it.");
}
