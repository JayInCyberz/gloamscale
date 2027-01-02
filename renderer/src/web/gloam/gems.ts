// Which gem level, support or jewel to buy next. The order of skills and supports
// comes from the guides in coach.ts, read on 30 December 2026. Support numbers and
// which jewel can roll what come from Path of Building's data of the same day.
import { uncutFor } from "./spirit-gems";
import { eclipseGains, LONGER, sayLevels } from "./gem-levels";
import { COACH_SOURCES, has, isEclipse } from "./coach";
import type { GloamConfig, SkillInfo, WornJewel } from "./config";
import { PER_LEVEL } from "./damage";
import { SKILL_GEMS, SUPPORT_SPIRIT, SUPPORT_TIER } from "./gem-data";
import { gemTier } from "./guide";
import { lowLife } from "./low-life";
import { rollsFor } from "./jewel-wish";
import { SUPPORT_ROWS } from "./skill-data";
import { keeps, noCatch } from "./support-catch";
import { statsNow } from "./char-sheet";
import { deals, factsOf, mainSkill, mySkills, styleOf } from "./style";
import { gemAsks, levelToBuy, maxGemLevel, needsLevel } from "./suggest";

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
  /** the gem you get out of it, for its picture */
  gem?: string;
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
  /** what it adds in a socket of its own, when that was worked out */
  more?: number;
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
      needs: "Eclipse",
    },
  ],
  "Bloodstalker": [
    {
      name: "Conceal",
      worth: 20,
      what: "You gain 10 Darkness whenever you enter Stealth.",
      why: "Darkness fills Glory, so Eclipse is up more often.",
      needs: "Eclipse",
    },
  ],
};

/** the orb that adds the next support socket; every skill starts with two */
export const ORB: Record<number, string> = {
  2: "Lesser Jeweller's Orb",
  3: "Greater Jeweller's Orb",
  4: "Perfect Jeweller's Orb",
};

/** five supports is the most a skill can hold */
export const MOST = 5;

type Price = (name: string) => number | null;

function merged(skills: SkillInfo[]): SkillInfo[] {
  const out = new Map<string, SkillInfo>();
  // the copy you raised the most is the one to go on with
  for (const s of skills) {
    const old = out.get(s.name);
    if (!old || s.level > old.level) out.set(s.name, s);
  }
  return [...out.values()];
}

/** a level of a dash, a curse or a buff, next to a level of damage. A guess. */
const OTHER = 0.02;

/** What the damage engine knows of a gem; all undefined until it has answered */
export interface GemGains {
  /** `of`: whose damage it is, when the skill does none itself */
  adds: (
    skill: string,
    swap: { on: string; off?: string; level?: number },
  ) => { more: number; of?: string } | undefined;
  /** 0.1 = the skill does a tenth of what your main one does */
  part: (skill: string) => number | undefined;
  /** the support on it that adds the least, and what it adds */
  least: (skill: string) => SupportGain | undefined;
  /** supports the skill doesn't have, the most damage first; only those that change
   * nothing else about it */
  best: (skill: string) => SupportGain[] | undefined;
}
export interface SupportGain {
  name: string;
  more: number;
  lineage?: boolean;
}
const percent = (n: number) => `${pretty(Math.abs(n) * 100)}%`;
const pretty = (n: number) =>
  n < 10 ? Math.round(n * 10) / 10 : Math.round(n);
/** less than this doesn't count as a change */
const SOME = 0.005;
/** The supports you can get, one tier of each: the lowest of those that do as much */
export function worthHaving(list: SupportGain[]): SupportGain[] {
  const seen = new Set<string>();
  return list.filter((s) => {
    const { family } = gemTier(s.name);
    if (s.more <= SOME || seen.has(family)) return false;
    if (!s.lineage && !SUPPORT_TIER[s.name]) return false;
    seen.add(family);
    return true;
  });
}
/** many lineage supports cost more than the rest of a build, and where this is used
 * no price is known */
export const cuttable = (list: SupportGain[]) =>
  worthHaving(list).filter((s) => !s.lineage);
/** The character level a skill gem of this level asks for; 0 for a skill that
 * comes from an item or the ascendancy rather than a gem */
export const gemNeeds = (skill: string, gemLevel: number) =>
  SKILL_GEMS.has(skill) && gemLevel > 1
    ? needsLevel(Math.min(Math.max(1, Math.floor(gemLevel)), 20))
    : 0;

export const textOf = (name: string) =>
  SUPPORT_ROWS.find(([n]) => n === name)?.[1] ?? "";
export const buyOf = (name: string) =>
  SUPPORT_TIER[name] ? `Uncut Support Gem (Level ${SUPPORT_TIER[name]})` : name;

/** what a level counts that changes none of your damage, only what the gem does
 * besides */
const SIDE = 0.05;

export function gemBuys(
  cfg: GloamConfig,
  priceOf: Price,
  real?: GemGains,
): Buy[] {
  /** skills you only named: no supports are known, and not always a level */
  const named = !cfg.character || cfg.character.made != null;
  const who = cfg.character ?? {
    skills: mySkills(cfg),
    level: cfg.level,
    stats: statsNow(cfg),
  };
  if (!who.skills.length) return [];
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
  const main = mainSkill(cfg);
  const shareOf = (name: string) => {
    const known = eclipse ? SHARE[name] : undefined;
    if (known != null) return known;
    if (mains.includes(name) || name === main) return 1;
    const f = factsOf(name);
    const guess = f && deals(f) && !f.kinds.has("Persistent") ? 0.3 : 0.15;
    return Math.min(guess, real?.part(name) || 1);
  };

  for (const s of skills) {
    const share = shareOf(s.name);
    const to =
      s.level > 0 || !named
        ? levelToBuy(s.level, level, budget, priceOf, s.name, who.stats)
        : null;
    // Shroud is kept low on purpose: more levels cost more mana
    if (to && !(eclipse && s.name === "Shroud")) {
      const up = to.n - s.level;
      const grows = eclipse ? PER_LEVEL.dagger : (factsOf(s.name)?.grows ?? 0);
      // what the game gives no number for still gets better with levels
      const damage = (1 + (grows || OTHER)) ** up - 1;
      const known = real?.adds(s.name, { on: s.name, level: to.n });
      const sure = known && known.more > SOME;
      const hits = eclipse ? share >= 0.35 : grows > 0;
      // only worth saying here when it holds you back
      const asks = gemAsks(s.name, to.n, who.stats);
      const grown = sayLevels(cfg, s.name, s.level, to.n);
      const lacks = / first\.$/.test(asks) ? ` ${asks}` : "";
      add({
        id: `level-${s.name}`,
        title: `${s.name} to level ${to.n}`,
        gem: s.name,
        buy: uncutFor(s.name, to.n),
        ex: to.ex,
        what:
          (sure
            ? `${percent(known.more)} more damage from ${known.of ?? "it"}. It is level ${s.level} now.`
            : hits
              ? `About ${Math.round(damage * 100)}% more damage from it. It is level ${s.level} now.`
              : `It is level ${s.level} now.${known ? ` Your damage stays the same${grown ? `. ${grown}` : ", only its own effect grows."}` : ""}`) +
          lacks,
        why:
          to.n < to.can
            ? `You can use level ${to.can}, but that one costs more than your budget.`
            : to.held
              ? `Your attributes don't carry it any higher yet. ${gemAsks(s.name, to.held, who.stats)}`
              : eclipse && s.name === "Blade of Night"
                ? "The guides raise this one first: it clears your maps."
                : eclipse && s.name === "Shadow Assault"
                  ? "The guides raise this one second: it kills bosses."
                  : !eclipse && s.name === main
                    ? "Your damage comes from this one, so it goes first."
                    : `Level ${to.can} is the highest your character level allows.`,
        worth: sure
          ? known.more * 100 * (known.of ? 1 : share)
          : s.name === "Eclipse" &&
              (eclipseGains(cfg, s.level, to.n) ?? LONGER) < LONGER
            ? 1
            : // the whole build was worked out and gains nothing
              damage * 100 * share * (known ? SIDE : 1),
      });
    }

    const followed = goals.find((g) => g.name === s.name);
    const written = eclipse ? (SUPPORTS[s.name] ?? []) : [];
    const list: Support[] = [
      ...(followed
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
        : eclipse
          ? written
          : (byDamage(s, s.name === main, real) ??
            suggested(cfg, s, s.name === main, level))),
    ];
    // what the engine finds best for your main skill, on top of what is written up
    if (s.name === main && (followed || eclipse)) {
      for (const x of cuttable(real?.best(s.name) ?? []).slice(0, 3)) {
        const { family } = gemTier(x.name);
        if (list.some((w) => gemTier(w.name).family === family)) continue;
        list.push(mostDamage(x));
      }
    }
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
      const known =
        w.more != null && !mine
          ? { more: w.more, of: undefined }
          : real?.adds(s.name, {
              on: w.name,
              off: mine && mineName(s, family),
            });
      const more = known && Math.abs(known.more) > SOME ? known.more : 0;
      // the guides' own words say when to skip one, and here is when
      if (more < 0 && !followed) continue;
      const buy = buyOf(w.name);
      const asks =
        (SUPPORT_SPIRIT[w.name] ?? 0) -
        ((mine && SUPPORT_SPIRIT[mineName(s, family)]) || 0);
      add({
        id: `support-${s.name}-${w.name}`,
        gem: w.name,
        title: mine
          ? `${w.name} on ${s.name}, in place of ${mineName(s, family)}`
          : `${w.name} on ${s.name}`,
        buy,
        ex: priceOf(buy),
        socketOn: mine ? undefined : s.name,
        what: [
          more &&
            `${percent(more)} ${more > 0 ? "more" : "less"} damage${known?.of ? ` from ${known.of}` : ""}.`,
          w.what,
          asks > 0 && `It takes ${asks} more Spirit.`,
        ]
          .filter(Boolean)
          .join(" "),
        why: [w.why, lowLife(cfg, w.name)].filter(Boolean).join(" "),
        worth:
          more > 0
            ? more * 100 * (known?.of ? 1 : share)
            : more < 0
              ? 0.5
              : w.worth * share * (mine ? 0.35 : 1),
      });
    }
  }

  // five supports, and one of them adds nothing: say what would
  const full5 = skills.find((s) => s.name === main && s.supports.length >= 5);
  const least =
    full5 && !guide && !full5.supports.some((n) => keeps(cfg, full5.name, n, 1))
      ? real?.least(full5.name)
      : undefined;
  if (full5 && least && least.more <= SOME) {
    const [swap] = cuttable(real?.best(full5.name) ?? [])
      .slice(0, 4)
      .map((x) => ({
        name: x.name,
        ...(real?.adds(full5.name, { on: x.name, off: least.name }) ?? {
          more: 0,
          of: undefined,
        }),
        ex: priceOf(buyOf(x.name)),
      }))
      .filter((x) => x.more >= 0.05)
      .sort((a, b) => b.more - a.more);
    // most damage can come from something else, such as Thorns
    const part = Math.min(1, real?.part(full5.name) ?? 1);
    const from = swap?.of ?? (part < 0.9 ? full5.name : undefined);
    if (swap)
      add({
        id: `swap-${full5.name}`,
        title: `Try ${swap.name} on ${full5.name}, in place of ${least.name}`,
        gem: swap.name,
        buy: buyOf(swap.name),
        ex: swap.ex,
        what: `${percent(swap.more)} more damage${from ? ` from ${from}` : ""}. ${textOf(swap.name)}`,
        why: `${least.name} adds no damage there. If you have it for something else, such as freezing or comfort, keep it.`,
        worth: swap.more * 100 * (swap.of ? 1 : part),
      });
  }

  /** what a new skill asks of your attributes, when that holds you back */
  const needsOf = (name: string, buy: { n: number; held?: number }) => {
    const asks = gemAsks(name, buy.held ?? buy.n, who.stats);
    if (!buy.held) return / first\.$/.test(asks) ? asks : "";
    const ex = priceOf(uncutFor(name, buy.held));
    return `Your attributes carry it up to level ${buy.n}. ${asks}${
      ex != null && ex <= budget && ex < (priceOf(uncutFor(name, buy.n)) ?? 0)
        ? ` The gem for that costs less, so get the attributes first if you can.`
        : ""
    }`;
  };
  for (const [name, why] of [
    ["Blade of Night", "Every guide clears maps with it."],
    ["Shadow Assault", "Every guide uses it on bosses."],
  ]) {
    const buy = levelToBuy(0, level, budget, priceOf, name, who.stats);
    if (named || !eclipse || has(who.skills, name) || !buy || buy.can < 5)
      continue;
    add({
      id: `get-${name}`,
      title: `Get ${name}`,
      gem: name,
      buy: uncutFor(name, buy.n),
      ex: buy.ex,
      what: ["Cut it from this gem.", needsOf(name, buy)]
        .filter(Boolean)
        .join(" "),
      why,
      worth: 60,
    });
  }
  if (
    !named &&
    eclipse &&
    maxGemLevel(level) >= 13 &&
    !has(who.skills, "Eclipse")
  ) {
    const buy = levelToBuy(12, level, budget, priceOf, "Eclipse", who.stats)!;
    add({
      id: "get-Eclipse",
      title: "Get Eclipse",
      gem: "Eclipse",
      buy: uncutFor("Eclipse", buy.n),
      ex: buy.ex,
      what: [
        "While it runs, every attack counts as made from Stealth.",
        needsOf("Eclipse", buy),
      ]
        .filter(Boolean)
        .join(" "),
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
const mostDamage = (x: SupportGain): Support => ({
  name: x.name,
  worth: x.more * 100,
  more: x.more,
  what: textOf(x.name),
  why: "One of those that add the most damage to your build. Read what it does first: some need a certain way to play.",
});
/** The supports that add the most, for as many sockets as a skill should have */
function byDamage(s: SkillInfo, isMain: boolean, real?: GemGains) {
  const best = real?.best(s.name);
  if (!best) return null;
  const room = (isMain ? 4 : 2) - s.supports.length;
  return cuttable(best).slice(0, Math.max(0, room)).map(mostDamage);
}
/**
 * What the game itself suggests for a skill, when no build is followed. Only as
 * many as belong in its sockets, and one tier of each.
 */
function suggested(
  cfg: GloamConfig,
  s: SkillInfo,
  isMain: boolean,
  level: number,
): Support[] {
  const f = factsOf(s.name);
  if (!f) return [];
  const own = new Set(s.supports.map((n) => gemTier(n).family));
  const room = (isMain ? 4 : 2) - s.supports.length;
  if (room <= 0) return [];
  // dear tiers are no use to a low level
  const cap = level < 30 ? 2 : level < 55 ? 3 : 5;
  const best = new Map<string, { name: string; text: string }>();
  for (const at of f.supports) {
    const [name, text] = SUPPORT_ROWS[at];
    const { family, tier } = gemTier(name);
    if (own.has(family) || (SUPPORT_TIER[name] ?? 9) > cap) continue;
    if (!noCatch(cfg, s.name, name)) continue;
    const old = best.get(family);
    if (!old || gemTier(old.name).tier < tier) best.set(family, { name, text });
  }
  return [...best.values()].slice(0, room).map(({ name, text }, i) => ({
    name,
    worth: 9 - i,
    what: text,
    why: `The game suggests it for ${s.name}. Read what it does first: it is not picked for your build.`,
  }));
}
/** Skills of yours the game suggests this support for, any tier of it, your
 * main one first */
export function suggestedFor(name: string, cfg: GloamConfig): string[] {
  const { family } = gemTier(name);
  const main = mainSkill(cfg);
  return merged(mySkills(cfg))
    .filter((s) =>
      factsOf(s.name)?.supports.some(
        (at) => gemTier(SUPPORT_ROWS[at][0]).family === family,
      ),
    )
    .map((s) => s.name)
    .sort((a, b) => Number(b === main) - Number(a === main));
}
const mineName = (s: SkillInfo, family: string) =>
  s.supports.find((n) => gemTier(n).family === family)!;

/** Skills with a support socket that is surely empty: every gem has two */
export const emptySupports = (cfg: GloamConfig) =>
  // the app can't see those of a character it made
  cfg.character?.made != null
    ? []
    : merged(cfg.character?.skills ?? []).filter((s) => s.supports.length < 2);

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
  coldPen: stat(
    "explicit.stat_3417711605",
    "Cold penetration",
    9,
    10,
    /^Damage Penetrates #% Cold Resistance$/,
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

/** The rolls that count for the character in use: written for the Eclipse
 * Assassin, picked by how you play for everyone else */
export function jewelStats(cfg: GloamConfig): Record<string, JewelStat> {
  if (isEclipse(cfg)) return JEWEL_STATS;
  const rolls = rollsFor(styleOf(cfg));
  return Object.fromEntries(
    rolls.map((r) => [
      r.key,
      stat(
        r.key,
        r.label,
        r.top,
        r.weight,
        new RegExp(`^${r.line.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`),
      ),
    ]),
  );
}

/** The two jewels with the most to offer, and what to look for on them */
function kindsByStyle(cfg: GloamConfig): JewelKind[] {
  const s = styleOf(cfg);
  if (!s.known) return [];
  const rolls = rollsFor(s);
  return (["Ruby", "Emerald", "Sapphire"] as const)
    .map((base) => {
      const side = (at: "p" | "s") =>
        rolls.filter((r) => r.side === at && r.bases.includes(base));
      const before = side("p").slice(0, 4);
      const after = side("s").slice(0, 4);
      const best = [...before.slice(0, 2), ...after.slice(0, 2)];
      return {
        base,
        before: before.map((r) => r.key),
        after: after.map((r) => r.key),
        top: best.sort((a, b) => b.weight - a.weight),
        worth: best.reduce((a, r) => a + r.weight, 0),
      };
    })
    .filter((k) => k.before.length + k.after.length >= 2)
    .sort((a, b) => b.worth - a.worth)
    .slice(0, 2)
    .map(({ base, before, after, top }) => ({
      base,
      before,
      after,
      why: `What helps ${s.main ?? "you"} most here: ${top
        .slice(0, 2)
        .map((r) => r.label.toLowerCase())
        .join(" and ")}.`,
    }));
}

export interface JewelKind {
  base: "Ruby" | "Emerald" | "Sapphire";
  /** keys of what it can roll and you want, two of each side */
  before: string[];
  after: string[];
  why: string;
}
/** What a new jewel can roll now. Older ones on sale can have more. */
export function jewelKinds(
  cfg: GloamConfig,
  /** a good part of your damage is cold, by the damage engine */
  cold = false,
): JewelKind[] {
  if (!isEclipse(cfg)) return kindsByStyle(cfg);
  const s = cfg.character?.stats ?? {};
  const shield = (s.EnergyShield ?? 0) > (s.Life ?? 0) * 0.5;
  // on SiahZ's build it does four times what dagger damage does
  const pen = cold ? ["coldPen"] : [];
  return [
    {
      base: "Emerald",
      before: ["attack", "rare", "evasion"],
      after: ["speed", "critDamage", "shade", "move"],
      why: "The only one that still gets attack speed, so this is the one to start with.",
    },
    {
      base: "Sapphire",
      before: [...pen, "dagger", ...(shield ? ["es"] : [])],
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
export function judgeJewel(
  lines: string[],
  stats: Record<string, JewelStat> = JEWEL_STATS,
): Judged {
  const helps: string[] = [];
  let score = 0;
  for (const line of lines) {
    const value = Math.abs(Number(NUMBER.exec(line)?.[0] ?? 0));
    const plain = line.replace(NUMBER, "#").trim();
    for (const [key, s] of Object.entries(stats)) {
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
  const stats = jewelStats(cfg);
  const worn = (jewels ?? []).map((j) => ({
    ...j,
    judged: plainJewel(j) ? judgeJewel(j.lines, stats) : null,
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
