// Makes the loot filter: a few rules from live prices and your needs on top of NeverSink's filter.
// The game uses the first block that fits, so these rules win, and a drop they
// don't know about still goes through the whole base filter.
import type { ExchangeRow } from "@/web/background/Prices";
import { Element } from "./config";
import type { Rates } from "./build";
import { KITS } from "./kit";
import { Lean, leanBlocks, uniqueStep, whiteStep } from "./lean";
import {
  colors,
  css,
  FAINT,
  Label,
  QUIET,
  repaint,
  STEPS,
  YOURS,
} from "./look";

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
  edge: string;
  /** shown, but without sound, beam or mark on the map */
  quiet?: boolean;
}

/** a round number near it, since prices move anyway */
const round = (n: number) => {
  const step = n >= 100 ? 10 : n >= 20 ? 5 : 1;
  return Math.max(1, Math.round(n / step) * step);
};

/**
 * Dearest first. Each step up is a hotter color, a bigger beam and a louder
 * sound. Null until the exchange rates are known.
 */
export function tiersFor(rates: Rates, minEx: number): Tier[] | null {
  const { divine } = rates;
  if (!divine) return null;
  const tier = (
    name: string,
    from: number,
    l: Label,
    rest?: string[],
  ): Tier => ({
    name,
    from,
    text: css(l.text),
    back: css(l.back),
    edge: l.edge.endsWith(" 0") ? "transparent" : css(l.edge),
    style: [...colors(l), ...(rest ?? [])],
    ...(!rest && { quiet: true }),
  });
  const third = round(divine / 3);
  const tenth = round(divine / 10);
  const [s1, s2, s3, s4, s5] = STEPS;
  const steps = [
    tier("5 divine or more", 5 * divine, s1, [
      "PlayAlertSound 6 300",
      "PlayEffect Purple",
      "MinimapIcon 0 Purple Star",
    ]),
    tier("1 divine or more", divine, s2, [
      "PlayAlertSound 1 300",
      "PlayEffect Red",
      "MinimapIcon 0 Red Circle",
    ]),
    tier(`${third} exalted or more`, third, s3, [
      "PlayAlertSound 3 250",
      "PlayEffect Orange",
      "MinimapIcon 0 Orange Circle",
    ]),
    tier(`${tenth} exalted or more`, tenth, s4, [
      "PlayAlertSound 2 200",
      "PlayEffect Yellow",
      "MinimapIcon 1 Yellow Circle",
    ]),
  ];
  return [
    ...steps.filter((t) => t.from > minEx * 1.2),
    tier(`${minEx} exalted or more`, minEx, s5, [
      "PlayAlertSound 4 130",
      "PlayEffect Yellow Temp",
      "MinimapIcon 2 Yellow Circle",
    ]),
    ...(minEx > 1 ? [tier(`1 to ${minEx} exalted, no sound`, 1, QUIET)] : []),
    tier("Under 1 exalted, small or hidden", 0, FAINT),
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
  /** that much only when you ask chaos for it */
  inChaos?: boolean;
}
/** Everything with a price, dearest first */
export function rankDrops(
  rows: ExchangeRow[],
  divEx: number,
  tiers: Tier[],
): Priced[] {
  return rows
    .flatMap((r) => {
      // prices come in divines and rounded: an Exalted Orb made 0.9998 exalted
      const ex = r.name === "Exalted Orb" && !r.inChaos ? 1 : r.value * divEx;
      let tier = tiers.findIndex((t) => ex >= t.from * 0.995);
      if (tier === -1 || !(ex > 0) || !Number.isFinite(ex)) return [];
      // hardly traded, so the price may be one person's wish
      if (tier < 2 && r.volume < 1) tier += 1;
      return [{ name: r.name, ex, tier, ...(r.inChaos && { inChaos: true }) }];
    })
    .sort((a, b) => a.tier - b.tier || b.ex - a.ex);
}

export type Defence = "armour" | "evasion" | "es";
/** the filter's word, and what to call the pieces */
const DEFENCES: Record<Defence, [string, string]> = {
  evasion: ["BaseEvasion", "evasion pieces"],
  es: ["BaseEnergyShield", "energy shield pieces"],
  armour: ["BaseArmour", "armour pieces"],
};
const notIn = (n: FilterNeeds): Defence[] => n.not ?? ["armour"];

/** Base types the build has and you don't: under its uniques, and to craft on */
export interface Wanted {
  uniques: string[];
  bases: string[];
  /** what you picked under Craft a piece, and from which item level */
  crafts?: { bases: string[]; level: number };
  /** weapon bases whose own line does far more for your build, in any rarity */
  special?: string[];
  /** runes, gems and currency you save up for; such uniques are in `uniques` */
  listed?: string[];
}
/** the best tiers need a base from about here */
const CRAFT_LEVEL = 80;
function wantedBlocks(wanted: Wanted, known: Set<string>): string[] {
  const block = (what: string, names: string[], rules: string[]) => {
    const list = names.filter((n) => known.has(n));
    return list.length
      ? [
          [
            `Show # For your build: ${what}`,
            `BaseType == ${quote(list)}`,
            ...rules,
          ].join("\n\t"),
        ]
      : [];
  };
  return [
    ...block("uniques", wanted.uniques, ["Rarity Unique", ...GEAR_LOOK]),
    ...block("weapon bases that fit it best", wanted.special ?? [], [
      "Rarity Normal Magic Rare",
      ...GEAR_LOOK,
    ]),
    ...block("white bases to craft on", wanted.bases, [
      "Rarity Normal",
      `ItemLevel >= ${CRAFT_LEVEL}`,
      ...colors(YOURS),
      "MinimapIcon 2 Green Diamond",
    ]),
    ...(wanted.crafts
      ? block("white bases you want to craft on", wanted.crafts.bases, [
          "Rarity Normal",
          `ItemLevel >= ${wanted.crafts.level}`,
          ...colors(YOURS),
          "MinimapIcon 2 Green Diamond",
        ])
      : []),
    ...block("on your list", wanted.listed ?? [], GEAR_LOOK),
  ];
}

export interface FilterNeeds {
  /** what the open build is still missing */
  wanted?: Wanted | null;
  level: number;
  /** highlight rares the build wears */
  gear: boolean;
  /** hide gear the build can't use, unless it could sell */
  own?: boolean;
  /** weapon classes the build uses, in the filter's words */
  weapons?: string[];
  /** pieces with this defence are not for the class; missing means armour */
  not?: Defence[];
  /** leave out what can't reach a price; null shows gear as NeverSink does */
  lean?: Omit<Lean, "weapons" | "pieces" | "rings" | "gear"> | null;
  /** resistances below their goal */
  short: Element[];
}
const GEAR_LOOK = [
  ...colors(YOURS),
  "PlayAlertSound 3 200",
  "PlayEffect Green",
  "MinimapIcon 1 Green Diamond",
];
const RES_RINGS: Partial<Record<Element, string[]>> = {
  cold: ["Sapphire Ring", "Prismatic Ring"],
  chaos: ["Amethyst Ring"],
  lightning: ["Topaz Ring", "Prismatic Ring"],
  fire: ["Ruby Ring", "Prismatic Ring"],
};

const ringsFor = (short: Element[], known: Set<string>) =>
  [...new Set(short.flatMap((el) => RES_RINGS[el] ?? []))].filter((n) =>
    known.has(n),
  );
/** The rules for armour the build can wear, one list for each defence */
const piecesFor = (needs: FilterNeeds) => {
  const not = notIn(needs);
  return Object.entries(DEFENCES).flatMap(([d, [word, name]]) =>
    not.includes(d as Defence)
      ? []
      : [
          {
            name,
            rules: [
              'Class == "Body Armours" "Boots" "Gloves" "Helmets"',
              `${word} > 0`,
              ...not.map((n) => `${DEFENCES[n][0]} 0`),
            ],
          },
        ],
  );
};

const weaponsIn = (n: FilterNeeds) =>
  n.weapons?.length ? n.weapons : ["Daggers"];

function gearBlocks(needs: FilterNeeds, known: Set<string>): string[] {
  const { level, short, own } = needs;
  const out: string[] = [];
  const rings = ringsFor(short, known);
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
  for (const { name, rules } of piecesFor(needs)) {
    block(name, ["Rarity Rare", ...rules, `ItemLevel >= ${from}`, ...good]);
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
  const plain = () =>
    tiers.flatMap((t, i) => {
      const names = drops
        .filter((d) => d.tier === i && known.has(d.name))
        .map((d) => d.name)
        .sort();
      return names.length && !t.quiet
        ? [
            [
              `Show # Price: ${t.name}`,
              `BaseType == ${quote(names)}`,
              ...t.style,
            ].join("\n\t"),
          ]
        : [];
    });
  const campaign = needs.gear && needs.level < 65;
  const blocks = needs.lean
    ? [
        ...(campaign ? gearBlocks(needs, known) : []),
        ...leanBlocks(text, known, drops, tiers, {
          ...needs.lean,
          gear: needs.gear,
          weapons: weaponsIn(needs),
          pieces: piecesFor(needs).map((p) => p.rules),
          rings: ringsFor(needs.short, known),
        }),
      ]
    : [...plain(), ...(needs.gear ? gearBlocks(needs, known) : [])];
  return `${MARK} on ${at.toISOString().slice(0, 16).replace("T", " ")} UTC. Saving again replaces this file.
# Prices move fast: save it again every day or two.
# Everything below "BASE FILTER" is NeverSink's filter ${baseVersion(base)}, with ${needs.own ? 'new colors, and rules added that start with "Hide # Not your class"' : "new colors"}.
# github.com/NeverSinkDev/NeverSink-Filter-for-PoE2, MIT License, Copyright (c) 2026 NeverSink.
# The licence text is in LICENSE-Gloamscale.txt.

${[...(needs.wanted ? wantedBlocks(needs.wanted, known) : []), ...blocks].join("\n\n")}

# ==================== BASE FILTER ====================

${repaint(needs.own ? hideOffClass(text, weaponsIn(needs), notIn(needs)) : text)}`;
}

/** While leveling the gear rules move with your level, but not every level is worth a reload */
export const filterDue = (made: number, now: number) =>
  strictFor(made) !== strictFor(now) || (now < 65 && Math.abs(now - made) >= 5);

/** The step of everything the filter goes by, under the name it has in `saved` */
export function stepsOf(
  drops: Priced[],
  tiers: Tier[],
  lean?: Pick<Lean, "uniques" | "whites" | "minEx"> | null,
): Record<string, number> {
  const loud = tiers.filter((t) => !t.quiet);
  const out = Object.fromEntries(drops.map((d) => [d.name, d.tier]));
  for (const u of lean?.uniques ?? []) {
    const i = uniqueStep(u, loud, lean!.minEx);
    if (i !== -1) out[`unique: ${u.base}`] = i;
  }
  for (const w of lean?.whites ?? []) {
    const i = whiteStep(w, loud);
    if (i !== -1) out[`white: ${w.base}`] = i;
  }
  return out;
}

/** What would light up differently if the filter was saved again. What stays
 * quiet either way doesn't count. */
export function movedSince(
  saved: Record<string, number>,
  now: Record<string, number>,
  tiers: Tier[],
): string[] {
  const loud = (i: number | undefined) =>
    i == null || !tiers[i] || tiers[i].quiet ? -1 : i;
  const names = new Set([...Object.keys(saved), ...Object.keys(now)]);
  return [...names].filter((n) => loud(saved[n]) !== loud(now[n]));
}
/** "white: Heavy Belt" as you would say it */
export const sayStep = (name: string) =>
  name
    .replace(/^white: (.*)$/, "white $1")
    .replace(/^unique: (.*)$/, "uniques on $1");
/** "A, B and 3 more" */
export const sayFew = (names: string[]) =>
  names.length > 3
    ? `${names.slice(0, 2).join(", ")} and ${names.length - 2} more`
    : names.join(", ").replace(/, ([^,]*)$/, " and $1");
