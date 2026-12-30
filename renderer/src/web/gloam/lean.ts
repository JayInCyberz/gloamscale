// The lean part of the loot filter: from maps on, only what can reach your
// price lights up. Useful things under it stay, but quiet, and the rest is gone.
// The loot file (loot.ts) puts these rules in front of NeverSink's.
import type { ExchangeRow } from "@/web/background/Prices";
import type { Priced, Tier } from "./loot";
import { CHEAP_UNIQUE, colors, GEM, MAYBE, QUIET, TABLET, YOURS } from "./look";

export interface UniqueBase {
  base: string;
  /** the dearest and the cheapest unique on it, in exalted; null = no price at all */
  top: number | null;
  low: number | null;
  /** one or more on it have no price */
  open: boolean;
}
export interface White {
  base: string;
  /** by your own price or your last check; null = not checked lately */
  ex: number | null;
  /** you set the price yourself */
  own?: boolean;
  /** not one for Orbs of Chance: only lights up if your price is high enough */
  extra?: boolean;
}
export interface Lean {
  /** what one must be worth to light up, in exalted */
  minEx: number;
  uniques: UniqueBase[];
  whites: White[];
  gems: GemPrice[];
  /** the highest waystone tier you run */
  tier: number;
  /** too cheap to click on one by one */
  trash: string[];
  gear: boolean;
  weapons: string[];
  /** the filter's rules for armour you can wear, one list for each kind */
  pieces: string[][];
  /** rings with a resistance you lack */
  rings: string[];
}

/** What a white base for Orbs of Chance goes for until you check one (Dec 30, 2026) */
const WHITE_EX = 20;
/** Under this one alone isn't worth the click, in exalted. Rule of thumb. */
const TRASH = 0.1;
/** not worth it in stacks either */
const SHARDS = [
  "Transmutation Shard",
  "Alchemy Shard",
  "Regal Shard",
  "Artificer's Shard",
  "Chance Shard",
];
/** a rule for stacks bigger than this is seldom met */
const BIG_STACK = 20;

/** Orbs stay whatever they cost, but not the two that lie around everywhere */
export function trashIn(rows: ExchangeRow[], divEx: number): string[] {
  return rows
    .filter((r) => r.volume >= 1 && r.value > 0 && r.value * divEx < TRASH)
    .map((r) => r.name)
    .filter(
      (n) =>
        !/\bOrb\b/.test(n) || /^Orb of (Transmutation|Augmentation)$/.test(n),
    )
    .sort();
}

export interface GemPrice {
  /** "Uncut Skill Gem" */
  kind: string;
  level: number;
  ex: number;
}
export function gemsIn(rows: ExchangeRow[], divEx: number): GemPrice[] {
  return rows.flatMap((r) => {
    const m = /^(Uncut \w+ Gem) \(Level (\d+)\)$/.exec(r.name);
    return m && r.value > 0
      ? [{ kind: m[1], level: Number(m[2]), ex: r.value * divEx }]
      : [];
  });
}

/** What the uniques on each base sell for. A base can hold several. */
export function uniqueBases(
  all: Array<{ name: string; base: string }>,
  priced: Array<{ name: string; ex: number }>,
): UniqueBase[] {
  const price = new Map<string, number>();
  for (const { name, ex } of priced) {
    // versions of one unique: the cheaper is the likelier
    price.set(name, Math.min(price.get(name) ?? Infinity, ex));
  }
  const out = new Map<string, UniqueBase>();
  for (const { name, base } of all) {
    const b = out.get(base) ?? { base, top: null, low: null, open: false };
    const ex = price.get(name);
    if (ex == null) b.open = true;
    else {
      b.top = Math.max(b.top ?? 0, ex);
      b.low = Math.min(b.low ?? Infinity, ex);
    }
    out.set(base, b);
  }
  return [...out.values()].sort((a, b) => (a.base < b.base ? -1 : 1));
}

/** The step a base's uniques light up on, -1 when none is worth it */
export function uniqueStep(u: UniqueBase, loud: Tier[], minEx: number): number {
  if (u.top == null || u.top < minEx) return -1;
  const tierOf = (ex: number) => loud.findIndex((t) => ex >= t.from);
  // could be the dear one, but mostly is another: a step down
  return !u.open && u.low! >= minEx
    ? tierOf(u.low!)
    : Math.min(loud.length - 1, tierOf(u.top) + 1);
}
/** The step of a white base. Those for Orbs of Chance always have one, also
 * after a check that came back low. */
export function whiteStep(w: White, loud: Tier[]): number {
  const i = loud.findIndex((t) => (w.ex ?? WHITE_EX) >= t.from);
  return i === -1 && !w.extra ? loud.length - 1 : i;
}

const quote = (names: string[]) => names.map((n) => `"${n}"`).join(" ");

/** The rules of one of NeverSink's blocks, by the label it has there */
export function rulesOf(base: string, type: string, tier: string): string[] {
  const head = new RegExp(
    `^(?:Show|Hide) # .*\\$type->${type} \\$tier->${tier}( |$)`,
  );
  const lines = base.split("\n");
  const at = lines.findIndex((l) => head.test(l));
  if (at === -1) return [];
  const out: string[] = [];
  for (let i = at + 1; /^\s+\w/.test(lines[i] ?? ""); i++) {
    const rule = lines[i].trim();
    if (!/^(Set|Play|MinimapIcon|DisableDropSound|Continue)/.test(rule)) {
      out.push(rule);
    }
  }
  return out;
}
const basesOf = (base: string, type: string, tier: string): string[] =>
  rulesOf(base, type, tier)
    .filter((r) => r.startsWith("BaseType =="))
    .flatMap((r) => [...r.matchAll(/"([^"]+)"/g)].map((m) => m[1]));

const GONE = ["SetFontSize 18", "DisableDropSound True"];
/** nobody can say what it is worth before it is identified */
const MAYBE_LOOK = [
  ...colors(MAYBE),
  "PlayAlertSound 5 150",
  "PlayEffect Blue",
  "MinimapIcon 1 Blue Diamond",
];
const MINE = [
  ...colors(YOURS),
  "PlayAlertSound 5 220",
  "PlayEffect Green",
  "MinimapIcon 1 Green Diamond",
];
const TABLET_LOOK = [...colors(TABLET), "MinimapIcon 1 Orange Hexagon"];
const EXOTIC: Array<[string, string]> = [
  ["exoticbases", "superexoticbases"],
  ["exoticbases", "kalandrabases"],
  ["exoticbases", "assassincoins"],
  ["exoticbases", "pseudocrafts1"],
  ["exotic->exceptional", "overqual1q1"],
  ["exotic->exceptional", "oversockt1s3"],
  ["exotic->exceptional", "oversockt1s2"],
  ["special->alwaysshow", "any"],
];
const MAPS = "AreaLevel >= 65";

export function leanBlocks(
  base: string,
  known: Set<string>,
  drops: Priced[],
  tiers: Tier[],
  lean: Lean,
): string[] {
  const { minEx } = lean;
  const out: string[] = [];
  const add = (
    verb: "Show" | "Hide",
    what: string,
    rules: string[],
    style: string[],
  ) => out.push([`${verb} # ${what}`, ...rules, ...style].join("\n\t"));
  const names = (what: string, list: string[], more: string[] = []) => {
    const ok = [...new Set(list)].filter((n) => known.has(n)).sort();
    return ok.length ? [...more, `BaseType == ${quote(ok)}`] : null;
  };
  const named = (
    verb: "Show" | "Hide",
    what: string,
    list: string[],
    more: string[],
    style: string[],
  ) => {
    const rules = names(what, list, more);
    if (rules) add(verb, what, rules, style);
  };
  const loud = tiers.filter((t) => !t.quiet);
  const tierOf = (ex: number) => loud.findIndex((t) => ex >= t.from);
  const last = loud.length - 1;

  // ---- uniques, by what those on the base sell for
  for (const tier of [
    "sekhemaring",
    "twicecorrupteduniques",
    "vaalmodunique",
  ]) {
    const rules = rulesOf(base, "uniques", tier);
    if (rules.length) add("Show", "Unique: a rare version", rules, MAYBE_LOOK);
  }
  const low = new Set(basesOf(base, "uniques", "hideable"));
  const lowish = new Set([
    ...low,
    ...basesOf(base, "uniques", "t3"),
    ...basesOf(base, "uniques", "t3boss"),
  ]);
  const at: string[][] = loud.map(() => []);
  const cheap: string[] = [];
  for (const u of lean.uniques) {
    const i = uniqueStep(u, loud, minEx);
    if (i !== -1) {
      at[i].push(u.base);
    } else if (
      u.top != null ? !u.open || lowish.has(u.base) : low.has(u.base)
    ) {
      cheap.push(u.base);
    }
  }
  loud.forEach((t, i) =>
    named("Show", `Unique: ${t.name}`, at[i], ["Rarity Unique"], t.style),
  );
  // never hidden: they still disenchant toward an Orb of Chance
  named(
    "Show",
    "Unique: to disenchant",
    cheap,
    ["Rarity Unique"],
    colors(CHEAP_UNIQUE),
  );

  // ---- things with a market price
  loud.forEach((t, i) =>
    named(
      "Show",
      `Price: ${t.name}`,
      drops.filter((d) => d.tier === i).map((d) => d.name),
      [],
      t.style,
    ),
  );
  // a stack counts for all of it
  const piles = new Map<number, string[]>();
  for (const d of drops) {
    if (!tiers[d.tier].quiet) continue;
    const n = Math.max(2, Math.ceil(minEx / d.ex));
    if (n <= BIG_STACK) piles.set(n, [...(piles.get(n) ?? []), d.name]);
  }
  for (const [n, list] of [...piles].sort((a, b) => a[0] - b[0])) {
    named(
      "Show",
      `Price: a stack of ${n} is worth it`,
      list,
      [`StackSize >= ${n}`],
      loud[last].style,
    );
  }
  named("Hide", "Trash", ["Scroll of Wisdom"], [], GONE);
  // someone still leveling uses the rest
  named("Hide", "Trash: shards", SHARDS, [MAPS], GONE);
  named(
    "Hide",
    "Trash, one by one",
    lean.trash,
    ["StackSize <= 4", MAPS],
    GONE,
  );
  tiers.forEach((t, i) => {
    if (!t.quiet) return;
    named(
      "Show",
      `Useful: ${t.name}`,
      drops.filter((d) => d.tier === i).map((d) => d.name),
      [],
      t.style,
    );
  });
  for (const g of lean.gems) {
    const rules = [`GemLevel ${g.level}`, `BaseType "${g.kind}"`];
    const i = tierOf(g.ex);
    const name = `${g.kind}, level ${g.level}`;
    if (i !== -1) add("Show", `Price: ${name}`, rules, loud[i].style);
    else if (g.ex >= 1) add("Show", `Useful: ${name}`, rules, colors(GEM));
    else add("Hide", `Trash: ${name}`, [...rules, MAPS], GONE);
  }

  // ---- for your maps
  add(
    "Show",
    "Tablets: their lines decide",
    ["Rarity Normal Magic Rare", 'Class "Tablet"'],
    TABLET_LOOK,
  );
  if (lean.tier > 2) {
    add(
      "Hide",
      `Waystones under tier ${lean.tier - 1}`,
      [
        `WaystoneTier < ${lean.tier - 1}`,
        "Rarity Normal Magic Rare",
        'Class == "Waystones"',
      ],
      GONE,
    );
  }

  // ---- gear: a name doesn't say what it rolled, so only the best chances
  for (const w of lean.whites) {
    const i = whiteStep(w, loud);
    if (i === -1) continue;
    named(
      "Show",
      w.own
        ? "White: your own price"
        : w.ex == null
          ? "White: sells for Orbs of Chance"
          : "White: by your last check",
      [w.base],
      ["Corrupted False", "Rarity Normal"],
      loud[i].style,
    );
  }
  for (const [type, tier] of EXOTIC) {
    const rules = rulesOf(base, type, tier);
    if (rules.length) add("Show", "Special base", rules, MAYBE_LOOK);
  }
  const best = basesOf(base, "ut->rare", "gear5a");
  const rare = (n: number) => [
    "Rarity Rare",
    `UnidentifiedItemTier >= ${n}`,
    MAPS,
  ];
  if (lean.gear) {
    named(
      "Show",
      "Yours: rings with a resistance you lack",
      lean.rings,
      rare(4),
      MINE,
    );
    for (const rules of [[`Class == ${quote(lean.weapons)}`], ...lean.pieces]) {
      named("Show", "Yours: best bases", best, [...rare(4), ...rules], MINE);
      add("Show", "Yours: top mods", [...rare(5), ...rules], MINE);
    }
  }
  named("Show", "Rare: best bases, top mods", best, rare(5), MAYBE_LOOK);
  named(
    "Show",
    "Rare: best jewellery",
    basesOf(base, "ut->rare", "j5a"),
    rare(4),
    MAYBE_LOOK,
  );
  named(
    "Show",
    "Rare: jewellery with top mods",
    basesOf(base, "ut->rare", "j5b"),
    rare(5),
    MAYBE_LOOK,
  );
  for (const tier of ["anytimelost", "anycorruptedmod", "any5modded"]) {
    const rules = rulesOf(base, "jewels->generic", tier);
    if (rules.length) add("Show", "Special jewel", rules, MAYBE_LOOK);
  }
  add(
    "Show",
    "Rare jewels: worth identifying",
    ["Rarity Rare", 'Class == "Jewels"', MAPS],
    colors(QUIET),
  );
  const gear = rulesOf(base, "hidelayer", "final").filter((r) =>
    r.startsWith("Class =="),
  );
  if (gear.length) {
    // what you identified and dropped yourself goes on to NeverSink's rules
    const rest: Array<[string, string[]]> = [
      [
        "All other magic and rare gear",
        ["Rarity Magic Rare", "Identified False"],
      ],
      ["All other white gear", ["Rarity Normal"]],
    ];
    for (const [what, rules] of rest) {
      add("Hide", what, [...rules, ...gear, MAPS], GONE);
    }
  }
  return out;
}
