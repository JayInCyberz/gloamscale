// Makes the loot filter: a few rules from live prices and your needs on top of NeverSink's filter.
// The game uses the first block that fits, so these rules win, and a drop they
// don't know about still goes through the whole base filter.
import type { ExchangeRow } from "@/web/background/Prices";
import { Element } from "./config";
import type { Rates } from "./build";

export const BASES = [
  { file: "0-SOFT", name: "Most" },
  { file: "1-REGULAR", name: "Normal" },
  { file: "2-SEMI-STRICT", name: "Less" },
  { file: "3-STRICT", name: "Least" },
];
/** its author advises against strict filters while leveling */
export const strictFor = (level: number) => (level < 65 ? 1 : 2);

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

export interface FilterNeeds {
  level: number;
  gear: boolean;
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

function gearBlocks(
  { level, short }: FilterNeeds,
  known: Set<string>,
): string[] {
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
  const good = level >= 65 ? ["UnidentifiedItemTier >= 3"] : [];
  block("daggers", [
    "Rarity Rare",
    'Class == "Daggers"',
    `ItemLevel >= ${from}`,
    ...(level >= 65 ? ["UnidentifiedItemTier >= 2"] : []),
  ]);
  for (const [name, has, not] of [
    ["evasion pieces", "BaseEvasion > 0", "BaseArmour 0"],
    ["energy shield pieces", "BaseEnergyShield > 0", "BaseArmour 0"],
  ]) {
    block(name, [
      "Rarity Rare",
      'Class == "Body Armours" "Boots" "Gloves" "Helmets"',
      has,
      not,
      `ItemLevel >= ${from}`,
      ...good,
    ]);
  }
  return out;
}
const quote = (names: string[]) => names.map((n) => `"${n}"`).join(" ");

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
  const known = knownBases(base);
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
            ...t.style,
          ].join("\n\t"),
        ]
      : [];
  });
  if (needs.gear) blocks.push(...gearBlocks(needs, known));
  return `${MARK} on ${at.toISOString().slice(0, 16).replace("T", " ")} UTC. Saving again replaces this file.
# Prices move fast: save it again every day or two.
# Everything below "BASE FILTER" is NeverSink's filter ${baseVersion(base)}, unchanged.
# github.com/NeverSinkDev/NeverSink-Filter-for-PoE2, MIT License, Copyright (c) 2026 NeverSink.
# The licence text is in LICENSE-Gloamscale.txt.

${blocks.join("\n\n")}

# ==================== BASE FILTER ====================

${base.replace(/\r\n/g, "\n")}`;
}

/** Drops whose highlight would change if the filter was saved again */
export function movedSince(
  saved: Record<string, number>,
  drops: Priced[],
): string[] {
  const now = new Map(drops.map((d) => [d.name, d.tier]));
  const names = new Set([...Object.keys(saved), ...now.keys()]);
  return [...names].filter((n) => saved[n] !== now.get(n));
}
