// Which gem level, support or jewel to buy next. The order of skills and supports
// comes from the guides in coach.ts, read on 30 December 2026. Support numbers and
// which jewel can roll what come from Path of Building's data of the same day.
import { COACH_SOURCES, has, isEclipse } from "./coach";
import type { GloamConfig, SkillInfo, WornJewel } from "./config";
import { PER_LEVEL } from "./damage";
import { SUPPORT_TIER } from "./gem-data";
import { gemTier } from "./guide";
import { maxGemLevel } from "./suggest";

export const GEM_SOURCES = [
  COACH_SOURCES.ninth,
  COACH_SOURCES.cc,
  COACH_SOURCES.exp,
  COACH_SOURCES.kami,
];

export interface Buy {
  id: string;
  title: string;
  /** what to buy: "Uncut Skill Gem (Level 13)" */
  buy: string;
  ex: number | null;
  /** a socket orb it also takes when every socket is full */
  orb?: { name: string; ex: number | null };
  what: string;
  why: string;
  /** how much it helps, to put them in order; a rule of thumb */
  worth: number;
  dear: boolean;
  /** a support that goes in a socket of its own */
  socketOn?: string;
}

/** How much a skill matters, the clearing skill first */
const SHARE: Record<string, number> = {
  "Blade of Night": 1,
  "Shadow Assault": 0.8,
  "Ethereal Knives": 0.35,
  "Eclipse": 0.3,
  "Nightmare": 0.3,
};

interface Support {
  name: string;
  worth: number;
  what: string;
  why: string;
  /** a skill you need first */
  needs?: string;
}
const RAPID: Support = {
  name: "Rapid Attacks II",
  worth: 14,
  what: "20% increased attack speed.",
  why: "More hits is more damage and more Darkness, and it costs no extra mana.",
};
const CLOSE: Support = {
  name: "Close Combat II",
  worth: 16,
  what: "Up to 30% more damage, the most when you stand next to the target.",
  why: "Daggers always fight up close, so you nearly always get all of it.",
};
/** in the order the guides add them */
const SUPPORTS: Record<string, Support[]> = {
  "Blade of Night": [
    CLOSE,
    RAPID,
    {
      name: "Brutality II",
      worth: 12,
      what: "Gains 30% of its damage as extra physical, but deals 50% less elemental.",
      why: "It suits daggers whose damage is mostly physical. With a lot of cold, fire or lightning on your weapon, skip it.",
    },
    {
      name: "Magnified Area I",
      worth: 6,
      what: "35% increased area.",
      why: "For clearing maps only: it reaches more of the pack and adds no damage.",
    },
  ],
  "Shadow Assault": [
    CLOSE,
    RAPID,
    {
      name: "Concentrated Area",
      worth: 12,
      what: "30% more area damage, from half the area.",
      why: "You use it on one strong enemy, where the smaller area costs little.",
    },
    {
      name: "Ancestral Crescendo",
      worth: 11,
      what: "Its Final Strike is Ancestrally Boosted.",
      why: "While Eclipse runs, every attack goes straight to the Final Strike.",
      needs: "Eclipse",
    },
  ],
  "Ethereal Knives": [
    {
      name: "Impale",
      worth: 9,
      what: "Its hits Impale. Your other hits then pull the extra damage out.",
      why: "Throw it first, then hit with daggers.",
    },
    RAPID,
  ],
  "Eclipse": [
    {
      name: "Rapid Casting II",
      worth: 12,
      what: "20% increased cast speed.",
      why: "You stand nearly still while you press it, so shorter is safer.",
    },
    {
      name: "Glorious Carnage",
      worth: 12,
      what: "Kills give Glory too.",
      why: "In maps Eclipse comes back sooner.",
    },
    {
      name: "Reprieve",
      worth: 6,
      what: "Slows enemies near you for a moment when you use it.",
      why: "It covers the time you can't move.",
    },
  ],
  "Shroud": [
    {
      name: "Conceal",
      worth: 20,
      what: "You gain 10 Darkness whenever you enter Stealth.",
      why: "Darkness fills Glory, so Eclipse is up more often.",
    },
  ],
};

/** the orb that adds the next support socket; every skill starts with two */
const ORB: Record<number, string> = {
  2: "Lesser Jeweller's Orb",
  3: "Greater Jeweller's Orb",
  4: "Perfect Jeweller's Orb",
};

type Price = (name: string) => number | null;
const uncut = (level: number) => `Uncut Skill Gem (Level ${level})`;

/** The level to buy: the highest you can use that your budget covers */
export function levelToBuy(
  now: number,
  level: number,
  budget: number,
  priceOf: Price,
) {
  const can = maxGemLevel(level);
  if (can <= now) return null;
  for (let n = can; n > now; n--) {
    const ex = priceOf(uncut(n));
    if (ex != null && ex <= budget) return { n, ex, can };
  }
  return { n: can, ex: priceOf(uncut(can)), can };
}

function merged(skills: SkillInfo[]): SkillInfo[] {
  const out = new Map<string, SkillInfo>();
  // the copy you raised the most is the one to go on with
  for (const s of skills) {
    const old = out.get(s.name);
    if (!old || s.level > old.level) out.set(s.name, s);
  }
  return [...out.values()];
}

export function gemBuys(cfg: GloamConfig, priceOf: Price): Buy[] {
  const who = cfg.character;
  if (!who?.skills.length) return [];
  const eclipse = isEclipse(cfg);
  const skills = merged(who.skills);
  const level = Math.max(cfg.level, who.level);
  const budget = cfg.budgetEx;
  const out: Buy[] = [];
  const add = (b: Omit<Buy, "dear">) =>
    out.push({ ...b, dear: (b.ex ?? 0) > budget });

  // a followed build knows better than a write-up which supports it wants
  const guide = cfg.guide;
  const goals = guide
    ? merged(
        (guide.skillSets[guide.skillPick] ?? guide.skillSets[0])?.skills ?? [],
      )
    : [];
  const mains = guide?.skillSets[guide.skillPick]?.main ?? [];
  const shareOf = (name: string) =>
    (eclipse ? SHARE[name] : undefined) ?? (mains.includes(name) ? 1 : 0.15);

  for (const s of skills) {
    const share = shareOf(s.name);
    const to = levelToBuy(s.level, level, budget, priceOf);
    // Shroud is kept low on purpose: more levels cost more mana
    if (to && !(eclipse && s.name === "Shroud")) {
      const up = to.n - s.level;
      const damage = (1 + PER_LEVEL.dagger) ** up - 1;
      const hits = eclipse && share >= 0.35;
      add({
        id: `level-${s.name}`,
        title: `${s.name} to level ${to.n}`,
        buy: uncut(to.n),
        ex: to.ex,
        what: hits
          ? `About ${Math.round(damage * 100)}% more damage from it. It is level ${s.level} now.`
          : `It is level ${s.level} now.`,
        why:
          to.n < to.can
            ? `You can use level ${to.can}, but that one costs more than your budget.`
            : eclipse && s.name === "Blade of Night"
              ? "The guides raise this one first: it clears your maps."
              : eclipse && s.name === "Shadow Assault"
                ? "The guides raise this one second: it kills bosses."
                : `Level ${to.can} is the highest your character level allows.`,
        worth: damage * 100 * share,
      });
    }

    const followed = goals.find((g) => g.name === s.name);
    const written = eclipse ? (SUPPORTS[s.name] ?? []) : [];
    const list: Support[] = followed
      ? followed.supports.map(
          (name, i) =>
            written.find(
              (w) => gemTier(w.name).family === gemTier(name).family,
            ) ?? {
              name,
              worth: Math.max(4, 10 - i),
              what: "",
              why: "The build you follow has it on this skill.",
            },
        )
      : written;
    const own = s.supports.map(gemTier);
    for (const w of list) {
      if (w.needs && !has(who.skills, w.needs)) continue;
      const { family, tier } = gemTier(w.name);
      const mine = own
        .filter((o) => o.family === family)
        .sort((a, b) => b.tier - a.tier)[0];
      if (mine && mine.tier >= tier) continue;
      // another Crescendo already sits there
      if (
        family === "Ancestral Crescendo" &&
        own.some((o) => o.family === "Crescendo")
      )
        continue;
      const gem = SUPPORT_TIER[w.name];
      const buy = gem ? `Uncut Support Gem (Level ${gem})` : w.name;
      add({
        id: `support-${s.name}-${w.name}`,
        title: mine
          ? `${w.name} on ${s.name}, in place of ${mineName(s, family)}`
          : `${w.name} on ${s.name}`,
        buy,
        ex: priceOf(buy),
        socketOn: mine ? undefined : s.name,
        what: w.what,
        why: w.why,
        worth: w.worth * share * (mine ? 0.35 : 1),
      });
    }
  }

  for (const [name, why] of [
    ["Blade of Night", "Every guide clears maps with it."],
    ["Shadow Assault", "Every guide uses it on bosses."],
  ]) {
    const buy = levelToBuy(0, level, budget, priceOf);
    if (!eclipse || has(who.skills, name) || !buy || buy.can < 5) continue;
    add({
      id: `get-${name}`,
      title: `Get ${name}`,
      buy: uncut(buy.n),
      ex: buy.ex,
      what: "Cut it from this gem.",
      why,
      worth: 60,
    });
  }
  if (eclipse && maxGemLevel(level) >= 13 && !has(who.skills, "Eclipse")) {
    const buy = levelToBuy(12, level, budget, priceOf)!;
    add({
      id: "get-Eclipse",
      title: "Get Eclipse",
      buy: uncut(buy.n),
      ex: buy.ex,
      what: "While it runs, every attack counts as made from Stealth.",
      why: "The whole build turns on it, so it comes before any upgrade.",
      worth: 100,
    });
  }
  // what helps most for its price first
  const rank = (b: Buy) =>
    b.worth / (1 + (b.ex ?? 0) / Math.max(1, budget / 2));
  out.sort((a, b) => rank(b) - rank(a));
  // then the sockets, in the order you would fill them
  const full: Record<string, number> = {};
  for (const s of skills) full[s.name] = s.supports.length;
  const kept = out.filter((b) => {
    if (!b.socketOn) return true;
    const n = full[b.socketOn]++;
    // five supports is the most a skill can hold
    if (n >= 5) return false;
    if (ORB[n]) b.orb = { name: ORB[n], ex: priceOf(ORB[n]) };
    b.dear = (b.ex ?? 0) + (b.orb?.ex ?? 0) > budget;
    return true;
  });
  // and last the ones you can't pay yet
  return kept.sort((a, b) => Number(a.dear) - Number(b.dear));
}
const mineName = (s: SkillInfo, family: string) =>
  s.supports.find((n) => gemTier(n).family === family)!;

/** Skills with a support socket that is surely empty: every gem has two */
export const emptySupports = (cfg: GloamConfig) =>
  merged(cfg.character?.skills ?? []).filter((s) => s.supports.length < 2);

// --------------------------------------------------------------- the jewels

export interface JewelStat {
  ref: string;
  label: string;
  /** a top roll, for how good a found one is */
  top: number;
  weight: number;
  re: RegExp;
}
const stat = (
  ref: string,
  label: string,
  top: number,
  weight: number,
  re: RegExp,
): JewelStat => ({ ref, label, top, weight, re });

/** ids named outright: some of these words also belong to a mod on weapons or armour */
export const JEWEL_STATS: Record<string, JewelStat> = {
  speed: stat(
    "explicit.stat_681332047",
    "Attack speed",
    4,
    10,
    /^#% increased Attack Speed( with Daggers)?$/,
  ),
  dagger: stat(
    "explicit.stat_3586984690",
    "Damage with daggers",
    12,
    9,
    /^#% increased Damage with Daggers$/,
  ),
  attack: stat(
    "explicit.stat_2843214518",
    "Attack damage",
    12,
    9,
    /^#% increased Attack Damage$/,
  ),
  critDamage: stat(
    "explicit.stat_3556824919",
    "Critical damage",
    18,
    9,
    /^#% increased Critical Damage Bonus( for Attack Damage)?$/,
  ),
  critChance: stat(
    "explicit.stat_587431675",
    "Critical chance",
    12,
    9,
    /^#% increased Critical Hit Chance( with Daggers| for Attacks)?$/,
  ),
  rare: stat(
    "explicit.stat_1852872083",
    "Damage against rare and unique enemies",
    18,
    8,
    /^#% increased Damage with Hits against Rare and Unique Enemies$/,
  ),
  evasion: stat(
    "explicit.stat_2106365538",
    "Evasion",
    18,
    5,
    /^#% increased Evasion Rating$/,
  ),
  es: stat(
    "explicit.stat_2482852589",
    "Energy shield",
    18,
    5,
    /^#% increased maximum Energy Shield$/,
  ),
  shade: stat(
    "explicit.stat_2401517567",
    "Shade duration",
    15,
    4,
    /^#% increased Shade duration$/,
  ),
  move: stat(
    "explicit.stat_2250533757",
    "Movement speed",
    2,
    3,
    /^#% increased Movement Speed$/,
  ),
};

export interface JewelKind {
  base: "Emerald" | "Sapphire";
  /** keys of what it can roll and you want, two of each side */
  before: string[];
  after: string[];
  why: string;
}
/** What a new jewel can roll now. Older ones on sale can have more. */
export function jewelKinds(cfg: GloamConfig): JewelKind[] {
  const s = cfg.character?.stats ?? {};
  const shield = (s.EnergyShield ?? 0) > (s.Life ?? 0) * 0.5;
  return [
    {
      base: "Emerald",
      before: ["attack", "rare", "evasion"],
      after: ["speed", "critDamage", "shade", "move"],
      why: "The only one that still gets attack speed, so this is the one to start with.",
    },
    {
      base: "Sapphire",
      before: shield ? ["dagger", "es"] : ["dagger"],
      after: ["critDamage", "shade"],
      why: shield
        ? "Dagger damage, and energy shield for a character that lives on it."
        : "Dagger damage only comes on this one. It can't have attack speed any more.",
    },
  ];
}

export interface Judged {
  /** the lines that help, by key */
  helps: string[];
  lines: number;
  /** 0 to about 38 */
  score: number;
}
const NUMBER = /[+-]?\d+(?:\.\d+)?/;
export function judgeJewel(lines: string[]): Judged {
  const helps: string[] = [];
  let score = 0;
  for (const line of lines) {
    const value = Math.abs(Number(NUMBER.exec(line)?.[0] ?? 0));
    const plain = line.replace(NUMBER, "#").trim();
    for (const [key, s] of Object.entries(JEWEL_STATS)) {
      if (!s.re.test(plain)) continue;
      helps.push(key);
      score += s.weight * Math.min(1.2, value / s.top);
    }
  }
  return { helps, lines: lines.length, score: Math.round(score * 10) / 10 };
}

/** a plain rare or magic jewel, so not a unique or one that changes the tree around it */
export const plainJewel = (j: Pick<WornJewel, "base" | "rarity">) =>
  j.rarity.toUpperCase() !== "UNIQUE" && !/^Time-Lost/.test(j.base);

export interface Sockets {
  held: number;
  /** null when your character was read in before the app knew jewels */
  empty: number | null;
  worn: Array<WornJewel & { judged: Judged | null }>;
  /** the one to replace first */
  weakest: (WornJewel & { judged: Judged | null }) | null;
}
export function jewelSockets(cfg: GloamConfig, held: number[]): Sockets {
  const jewels = cfg.character?.jewels;
  const worn = (jewels ?? []).map((j) => ({
    ...j,
    judged: plainJewel(j) ? judgeJewel(j.lines) : null,
  }));
  const full = new Set(worn.map((j) => j.node));
  return {
    held: held.length,
    empty: jewels ? held.filter((id) => !full.has(id)).length : null,
    worn,
    weakest:
      worn
        .filter((j) => j.judged)
        .sort((a, b) => a.judged!.score - b.judged!.score)[0] ?? null,
  };
}
