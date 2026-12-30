// Makes the loot filter: a few rules from live prices and your needs on top of NeverSink's filter.
// The game uses the first block that fits, so these rules win, and a drop they
// don't know about still goes through the whole base filter.
import type { ExchangeRow } from "@/web/background/Prices";
import { Element } from "./config";
import type { Rates } from "./build";
import { KITS } from "./kit";

export const BASES = [
  { file: "0-SOFT", name: "Most" },
  { file: "1-REGULAR", name: "Normal" },
  { file: "2-SEMI-STRICT", name: "Less" },
  { file: "3-STRICT", name: "Least" },
];
/** its author advises against strict filters while leveling */
export const strictFor = (level: number) => (level < 65 ? 1 : 3);

/** the first line of every filter this app writes; the file saver checks it */
export const MARK = "# Made by Gloamscale";

export interface Tier {
  name: string;
  /** least price of one, in exalted */
  from: number;
  style: string[];
  text: string;
  back: string;
}

/** Dearest first. Null until the exchange rates are known. */
export function tiersFor(rates: Rates, minSellEx: number): Tier[] | null {
  const { chaos, divine } = rates;
  if (!chaos || !divine) return null;
  const look = (
    text: string,
    back: string,
    size: number,
    rest: string[],
  ): Pick<Tier, "text" | "back" | "style"> => ({
    text: `rgb(${text})`,
    back: `rgb(${back})`,
    style: [
      `SetFontSize ${size}`,
      `SetTextColor ${text.replace(/,/g, "")} 255`,
      `SetBorderColor ${text.replace(/,/g, "")} 255`,
      `SetBackgroundColor ${back.replace(/,/g, "")} 255`,
      ...rest,
    ],
  });
  return [
    {
      name: "1 divine or more",
      from: divine,
      ...look("190, 40, 0", "255, 255, 255", 45, [
        "PlayAlertSound 6 300",
        "PlayEffect Red",
        "MinimapIcon 0 Red Star",
      ]),
    },
    {
      name: "5 chaos or more",
      from: 5 * chaos,
      ...look("255, 255, 255", "190, 70, 30", 45, [
        "PlayAlertSound 1 300",
        "PlayEffect Orange",
        "MinimapIcon 0 Orange Star",
      ]),
    },
    {
      name: "1 chaos or more",
      from: chaos,
      ...look("30, 15, 8", "242, 177, 132", 42, [
        "PlayAlertSound 2 300",
        "PlayEffect Yellow",
        "MinimapIcon 1 Yellow Circle",
      ]),
    },
    {
      name: "Worth listing",
      from: Math.min(minSellEx, chaos * 0.99),
      ...look("242, 177, 132", "42, 24, 16", 38, [
        "PlayEffect White Temp",
        "MinimapIcon 2 White Circle",
      ]),
    },
  ];
}

/** Base type names the base filter uses. The game rejects a filter with a name it doesn't know. */
export function knownBases(base: string): Set<string> {
  const out = new Set<string>();
  for (const line of base.split("\n")) {
    if (!/^\s+BaseType == /.test(line)) continue;
    for (const m of line.matchAll(/"([^"]+)"/g)) out.add(m[1]);
  }
  return out;
}

export interface Priced {
  name: string;
  ex: number;
  /** place in the tiers */
  tier: number;
}
/** Everything worth a highlight, dearest first */
export function rankDrops(
  rows: ExchangeRow[],
  divEx: number,
  tiers: Tier[],
): Priced[] {
  return rows
    .flatMap((r) => {
      const ex = r.value * divEx;
      let tier = tiers.findIndex((t) => ex >= t.from);
      if (tier === -1 || !Number.isFinite(ex)) return [];
      // hardly traded, so the price may be one person's wish
      if (tier < 2 && r.volume < 1) tier += 1;
      return [{ name: r.name, ex, tier }];
    })
    .sort((a, b) => a.tier - b.tier || b.ex - a.ex);
}

/** What sells for less than this is left plain. Hardly traded things stay as they were. */
export function cheapDrops(
  rows: ExchangeRow[],
  divEx: number,
  limit: number,
): string[] {
  return rows
    .filter((r) => r.volume >= 1 && r.value > 0 && r.value * divEx < limit)
    .map((r) => r.name)
    .sort();
}

export type Defence = "armour" | "evasion" | "es";
/** the filter's word, and what to call the pieces */
const DEFENCES: Record<Defence, [string, string]> = {
  evasion: ["BaseEvasion", "evasion pieces"],
  es: ["BaseEnergyShield", "energy shield pieces"],
  armour: ["BaseArmour", "armour pieces"],
};
const notIn = (n: FilterNeeds): Defence[] => n.not ?? ["armour"];

export interface FilterNeeds {
  level: number;
  /** highlight rares the build wears */
  gear: boolean;
  /** hide gear the build can't use, unless it could sell */
  own?: boolean;
  /** weapon classes the build uses, in the filter's words */
  weapons?: string[];
  /** pieces with this defence are not for the class; missing means armour */
  not?: Defence[];
  /** drops that are not worth a highlight */
  cheap?: string[];
  /** resistances below their goal */
  short: Element[];
}
const GEAR_LOOK = [
  "SetFontSize 42",
  "SetTextColor 235 255 252 255",
  "SetBorderColor 90 220 205 255",
  "SetBackgroundColor 14 74 74 255",
  "PlayAlertSound 3 200",
  "PlayEffect Cyan",
  "MinimapIcon 1 Cyan Diamond",
];
const RES_RINGS: Partial<Record<Element, string[]>> = {
  cold: ["Sapphire Ring", "Prismatic Ring"],
  chaos: ["Amethyst Ring"],
  lightning: ["Topaz Ring", "Prismatic Ring"],
  fire: ["Ruby Ring", "Prismatic Ring"],
};

const weaponsIn = (n: FilterNeeds) =>
  n.weapons?.length ? n.weapons : ["Daggers"];

function gearBlocks(needs: FilterNeeds, known: Set<string>): string[] {
  const { level, short, own } = needs;
  const out: string[] = [];
  const rings = [...new Set(short.flatMap((el) => RES_RINGS[el] ?? []))].filter(
    (n) => known.has(n),
  );
  const block = (what: string, rules: string[]) =>
    out.push(
      [`Show # Your build: ${what}`, ...rules, ...GEAR_LOOK].join("\n\t"),
    );
  if (rings.length) {
    block("rings with a resistance you lack", [
      "Rarity Rare",
      `BaseType == ${quote(rings)}`,
    ]);
  }
  // a piece far below your level can't hold rolls that matter
  const from = level >= 65 ? 65 : Math.max(1, level - 12);
  const tier = (n: number) =>
    level >= 65 ? [`UnidentifiedItemTier >= ${own ? n + 1 : n}`] : [];
  const good = tier(3);
  const wields = weaponsIn(needs);
  block(wields.join(" and ").toLowerCase(), [
    "Rarity Rare",
    `Class == ${quote(wields)}`,
    `ItemLevel >= ${from}`,
    ...tier(2),
  ]);
  const not = notIn(needs);
  for (const [d, [word, name]] of Object.entries(DEFENCES)) {
    if (not.includes(d as Defence)) continue;
    block(name, [
      "Rarity Rare",
      'Class == "Body Armours" "Boots" "Gloves" "Helmets"',
      `${word} > 0`,
      ...not.map((n) => `${DEFENCES[n][0]} 0`),
      `ItemLevel >= ${from}`,
      ...good,
    ]);
  }
  return out;
}
const quote = (names: string[]) => names.map((n) => `"${n}"`).join(" ");

/** weapon and offhand classes, in the filter's words, by the parser's category */
const WEAPONS: Record<string, string> = {
  "Bow": "Bows",
  "Buckler": "Bucklers",
  "CrestShield": "Crest Shields",
  "Crossbow": "Crossbows",
  "Dagger": "Daggers",
  "Focus": "Foci",
  "One Hand Mace": "One Hand Maces",
  "One Hand Sword": "One Hand Swords",
  "Warstaff": "Quarterstaves",
  "Quiver": "Quivers",
  "Sceptre": "Sceptres",
  "Spear": "Spears",
  "Staff": "Staves",
  "Talisman": "Talismans",
  "Targe": "Targes",
  "Shield": "Tower Shields",
  "TrapTool": "Traps",
  "Two Hand Mace": "Two Hand Maces",
  "Two Hand Sword": "Two Hand Swords",
  "Wand": "Wands",
};
/** What you and the build you follow hold. A Shadow always sees daggers, another
 * class what it usually holds, until its gear is known. */
export function weaponsOf(
  categories: Array<string | undefined>,
  className = "Shadow",
): string[] {
  const held = categories.flatMap((c) => WEAPONS[c ?? ""] ?? []);
  const kit = KITS[className] ?? KITS.Shadow;
  const usual = kit.weapons.map((c) => WEAPONS[c]);
  return [
    ...new Set(
      kit === KITS.Shadow || !held.length ? [...usual, ...held] : held,
    ),
  ];
}
const ARMOUR = ["Body Armours", "Boots", "Gloves", "Helmets"];

/** Gear the base filter shows quietly is gear it doesn't expect to sell. In
 * front of each such rule goes the same rule for gear the build can't use, and
 * that one hides. What the base filter plays a sound for keeps its highlight. */
export function hideOffClass(
  base: string,
  weapons: string[],
  not: Defence[] = ["armour"],
): string {
  const off = Object.values(WEAPONS).filter((c) => !weapons.includes(c));
  return base
    .split(/(?<=\n)(?=Show\b)/)
    .map((part) => {
      const end = /\n\s*\n/.exec(part)?.index ?? part.length;
      const lines = part
        .slice(0, end)
        .split("\n")
        .filter((x) => /^\s+\w/.test(x));
      const has = (word: string) =>
        lines.find((x) => new RegExp(`^\\s+${word}\\b`).test(x));
      const rarity = has("Rarity");
      if (
        !part.startsWith("Show") ||
        !rarity ||
        /Unique/.test(rarity) ||
        has("PlayAlertSound") ||
        has("Continue") ||
        /\$type->leveling->salvagable/.test(part)
      ) {
        return part;
      }
      const own = has("Class");
      const classes = own
        ? [...own.matchAll(/"([^"]+)"/g)].map((m) => m[1])
        : null;
      const rules = lines.filter(
        (x) =>
          x !== own && !/^\s+(Set|Play|MinimapIcon|DisableDropSound)/.test(x),
      );
      const hide = (what: string, names: string[], more: string[] = []) => {
        const left = classes ? names.filter((n) => classes.includes(n)) : names;
        return left.length
          ? [
              `Hide # Not your class: ${what}`,
              ...rules,
              `\tClass == ${quote(left)}`,
              ...more,
              "\tSetFontSize 18",
              "\tDisableDropSound True",
              "",
              "",
            ].join("\n")
          : "";
      };
      // for a Shadow: armour needs strength; pieces with none of it are for you
      const pieces = not.map((d) => {
        const [word, name] = DEFENCES[d];
        const rule = has(word);
        return rule && !/>/.test(rule)
          ? ""
          : hide(
              d === "armour" ? d : name,
              ARMOUR,
              rule ? [] : [`\t${word} > 0`],
            );
      });
      return hide("weapons", off) + pieces.join("") + part;
    })
    .join("");
}

export function baseVersion(base: string): string | null {
  return /^# VERSION:\s*(\S+)/m.exec(base)?.[1] ?? null;
}
/** Guards against an error page or half a file */
export const isBase = (text: string) =>
  text.length > 100_000 &&
  baseVersion(text) != null &&
  /^Hide #/m.test(text) &&
  /\$type->anyremaining \$tier->restex/.test(text);

export function makeFilter(
  base: string,
  drops: Priced[],
  tiers: Tier[],
  needs: FilterNeeds,
  at: Date,
): string {
  const text = base.replace(/\r\n/g, "\n");
  const known = knownBases(base);
  const cheap = (needs.cheap ?? []).filter((n) => known.has(n));
  const blocks = tiers.flatMap((t, i) => {
    const names = drops
      .filter((d) => d.tier === i && known.has(d.name))
      .map((d) => d.name)
      .sort();
    return names.length
      ? [
          [
            `Show # Price: ${t.name}`,
            `BaseType == ${quote(names)}`,
            ...(needs.own && i === tiers.length - 1
              ? t.style.filter((x) => !/^(PlayEffect|MinimapIcon)/.test(x))
              : t.style),
          ].join("\n\t"),
        ]
      : [];
  });
  if (needs.own && cheap.length) {
    // a big stack can still be worth the click
    blocks.push(
      [
        "Show # Price: too cheap to stand out",
        "StackSize <= 4",
        `BaseType == ${quote(cheap)}`,
        "SetFontSize 32",
        "SetTextColor 170 158 130 255",
        "SetBorderColor 0 0 0 0",
        "SetBackgroundColor 20 20 0 180",
      ].join("\n\t"),
    );
  }
  if (needs.gear) blocks.push(...gearBlocks(needs, known));
  return `${MARK} on ${at.toISOString().slice(0, 16).replace("T", " ")} UTC. Saving again replaces this file.
# Prices move fast: save it again every day or two.
# Everything below "BASE FILTER" is NeverSink's filter ${baseVersion(base)}, ${needs.own ? 'with rules added that start with "Hide # Not your class"' : "unchanged"}.
# github.com/NeverSinkDev/NeverSink-Filter-for-PoE2, MIT License, Copyright (c) 2026 NeverSink.
# The licence text is in LICENSE-Gloamscale.txt.

${blocks.join("\n\n")}

# ==================== BASE FILTER ====================

${needs.own ? hideOffClass(text, weaponsIn(needs), notIn(needs)) : text}`;
}

/** While leveling the gear rules move with your level, but not every level is worth a reload */
export const filterDue = (made: number, now: number) =>
  strictFor(made) !== strictFor(now) || (now < 65 && Math.abs(now - made) >= 5);

/** Drops whose highlight would change if the filter was saved again */
export function movedSince(
  saved: Record<string, number>,
  drops: Priced[],
): string[] {
  const now = new Map(drops.map((d) => [d.name, d.tier]));
  const names = new Set([...Object.keys(saved), ...now.keys()]);
  return [...names].filter((n) => saved[n] !== now.get(n));
}
