// What a support asks for or takes away beside its damage. The damage engine sees
// none of it: a skill you can only use after twelve Combo looks like pure gain.
import { lowLife } from "./low-life";
import { isEclipse } from "./coach";
import type { GloamConfig } from "./config";
import { SUPPORT_CATCH, SUPPORT_WHEN, type SupportCatch } from "./gem-data";
import { SUPPORT_ROWS } from "./skill-data";
import { factsOf, mySkills } from "./style";

const CALLS =
  "Every few seconds two ancestral spirits repeat your strike for half its damage, in spots around you. No number counts them, because nobody has shown how often they hit the same enemy. That strike is Empowered too, which Rakiata's Flow counts on";
/** Supports the engine counts as nothing, since they wait for something it can't see */
export const WAITS: Record<string, string> = {
  "Rakiata's Flow":
    "Counts on Empowered hits only. With Eclipse, a Moon Dagger or a Crescent Dagger makes every ambushing strike one, as Ancestral Crescendo does on Shadow Assault, and then it does far more",
  // the game: "summon two ancestral spirits that Echo the Strike", and since 1.0.1
  // they appear "in additional locations", as with Echoing Strikes
  "Ancestral Crescendo":
    "Two ancestral spirits repeat each Final Strike for half its damage, in spots around you. No number counts them, because nobody has shown how often they hit the same enemy. It also makes that strike Empowered, which Rakiata's Flow counts on",
  "Ancestral Call I": CALLS,
  "Ancestral Call II": CALLS,
};
const WHEN: Record<string, string> = {
  "enemy Frozen": "the enemy is frozen",
  "enemy Blinded": "the enemy is blinded",
  "enemy ArmourFullyBroken": "the enemy's armour is fully broken",
  "enemy FullLife": "the enemy is on full life",
  "you BlazingCritical": "you dealt a critical hit shortly before",
  "you Channelling": "you channel",
  "you EnemyHigherLifePercent": "the enemy has more of its life left than you",
  "you Stationary": "you stand still",
  "you LowLife": "you are on low life",
  "you AilmentConsumed": "it used up an ailment",
  "you FrozenEnemyRecently": "you froze an enemy shortly before",
  "you KilledShockedLast3Seconds": "you killed a shocked enemy shortly before",
  "you Moved2m": "you moved 2 metres",
  "you HitProjectileRecently": "you hit with a projectile shortly before",
  "you HitMeleeRecently": "you hit in melee shortly before",
  "you PerfectTiming": "you time it perfectly",
};

/** Path of Building counts these as if you hadn't dealt a critical hit for ten seconds */
const BUILDS = /accumulate Critical Hit chance/;
/** a rule of a gem that Path of Building has no data for, out of its text */
function fromText(text: string): SupportCatch {
  const out: SupportCatch = {};
  if (/(?:adding|gain) a (?:long |short )?Cooldown/.test(text))
    out.cooldown = 0;
  if (/cannot be used (?:until|unless)|can only be used after/.test(text))
    out.combo = 0;
  if (/cannot themselves inflict Elemental Ailments/.test(text))
    out.stops = ["Freeze", "Shock", "Ignite"];
  else if (/cannot Ignite\b/.test(text)) out.stops = ["Ignite"];
  return out;
}

const textOf = (name: string) =>
  SUPPORT_ROWS.find(([n]) => n === name)?.[1] ?? factsOf(name)?.text ?? "";
/** it pays off when an enemy has it */
const USES: Record<string, RegExp> = {
  Freeze: /\bFrozen\b|Shatter|Consum\w* (?:their )?Freeze/i,
  Shock: /\bShocked (?:enem|target)|Consum\w* (?:their )?Shock/i,
  Ignite: /\bIgnited (?:enem|target)|Consum\w* (?:their )?Ignite/i,
  Bleeding: /\bBleeding (?:enem|target)|Consum\w* Bleeding/i,
  Poison: /\bPoisoned (?:enem|target)|Consum\w* Poison/i,
  Critical: /on Critical Hit|when you Critically|with Critical Hits/i,
};
/** What of yours counts on that: gems and worn pieces, by name; `but`: not this one */
export function countsOn(cfg: GloamConfig, what: string, but = ""): string[] {
  const re = USES[what];
  const gems = mySkills(cfg).flatMap((s) => [s.name, ...s.supports]);
  return [
    ...new Set([
      ...gems.filter((n) => n !== but && re.test(textOf(n))),
      ...cfg.worn.filter((w) => re.test(w.text ?? "")).map((w) => w.name),
    ]),
  ];
}

const list = (all: string[], last = "and") =>
  all.join(", ").replace(/, ([^,]*)$/, ` ${last} $1`);
const DOES: Record<string, string> = {
  Freeze: "freeze",
  Shock: "shock",
  Ignite: "ignite",
  Bleeding: "make enemies bleed",
  Poison: "poison",
  Critical: "be critical",
};
const TYPE: Record<string, string> = {
  Freeze: "Cold",
  Shock: "Lightning",
  Ignite: "Fire",
};
/** of a skill's damage, before its type is thought to do more than hurt */
const SHARE = 0.03;

/**
 * What changes for a skill with this support on it, in sentences; empty when it only
 * adds. `types`: the skill's damage by type, where that is known.
 */
export function catchOf(
  cfg: GloamConfig,
  name: string,
  types?: Record<string, number>,
): string[] {
  const text = textOf(name);
  const c = SUPPORT_CATCH[name] ?? fromText(text);
  const out: string[] = [];
  const say = (on: unknown, text: string) => {
    if (on != null) out.push(text);
  };
  say(c.moved, `You can only use the skill after moving ${c.moved} metres.`);
  say(
    c.still,
    `You can only use the skill after standing still for ${c.still} seconds.`,
  );
  say(
    c.combo,
    c.combo
      ? `You can't use the skill until other melee hits built up ${c.combo} Combo.`
      : "It runs on Combo, which you have to build up with other melee hits first.",
  );
  say(c.blocks, `You can't use the skill until you blocked ${c.blocks} hits.`);
  say(
    c.glory,
    `The skill costs ${c.glory} Glory a use, so you can't use it again and again.`,
  );
  say(
    c.cooldown,
    c.cooldown
      ? `You can use the skill once every ${c.cooldown} seconds.`
      : "The skill gets a cooldown, so you can't use it again and again.",
  );
  say(
    c.tires,
    "The skill stops working for a while when you use it too often.",
  );
  say(c.dying, "The skill only hurts enemies that are on low life already.");
  say(c.manaFlask, `Each use takes ${c.manaFlask}% of your mana flask.`);
  say(c.lifeFlask, `Each use takes ${c.lifeFlask}% of your life flask.`);
  say(
    c.life,
    c.life
      ? `Each use takes ${c.life}% of your life.`
      : "The skill costs life instead of mana.",
  );
  say(
    c.drains,
    `Each use takes ${c.drains}% of your life, energy shield and mana.`,
  );
  if (BUILDS.test(text))
    out.push(
      "Its number is too high: it counts ten seconds without a critical hit, and every critical hit starts that over.",
    );
  say(c.area, `The skill reaches only ${100 - (c.area ?? 0)}% of its area.`);

  const total = Object.values(types ?? {}).reduce((a, n) => a + n, 0);
  const users: string[] = [];
  const lost = (c.stops ?? []).filter((s) => {
    const by = countsOn(cfg, s, name);
    const type = TYPE[s];
    // no cold damage, so it never froze anything
    if (type && total > 0 && (types?.[type] ?? 0) < total * SHARE) return false;
    // bleeding and poison matter only to a build that goes for them
    if (!type && s !== "Critical" && !by.length) return false;
    users.push(...by);
    return true;
  });
  if (lost.length) {
    const by = [...new Set(users)].slice(0, 3);
    out.push(
      `Its hits can't ${list(
        lost.map((s) => DOES[s]),
        "or",
      )} any more${by.length ? `, which your ${list(by)} ${by.length > 1 ? "count" : "counts"} on` : ""}.`,
    );
  }
  return out;
}

/** The guides for the Eclipse Assassin have these on the skill at one stage or another:
 * kami-labs.fr/en, its page of 22 December 2026 */
const GUIDES: Record<string, string[]> = {
  "Blade of Night": [
    "Close Combat II",
    "Embitter",
    "Chaos Attunement",
    "Execute III",
    "Elemental Armament II",
    "Rakiata's Flow",
  ],
  "Shadow Assault": ["Close Combat II", "Concentrated Area"],
};
const family = (name: string) => name.replace(/\s+(I|II|III|IV|V)$/, "");
/** The build you follow, or the guides for yours, have it on that skill */
export function vouched(cfg: GloamConfig, skill: string, name: string) {
  const { skillSets = [], skillPick = 0 } = cfg.guide ?? {};
  const theirs = (skillSets[skillPick] ?? skillSets[0])?.skills.find(
    (s) => s.name === skill,
  )?.supports;
  const all = theirs ?? (isEclipse(cfg) ? GUIDES[skill] : undefined) ?? [];
  return all.some((n) => family(n) === family(name));
}
/** Safe to recommend by its damage alone */
export const noCatch = (
  cfg: GloamConfig,
  skill: string,
  name: string,
  types?: Record<string, number>,
) => vouched(cfg, skill, name) || !catchOf(cfg, name, types).length;

/** it turns damage into that element or makes more of its ailment */
const FEEDS: Record<string, RegExp> = {
  Freeze: /\bextra Cold\b|\bGain Cold\b|Freeze/,
  Shock: /\bextra Lightning\b|\bGain Lightning\b|\bShock/,
  Ignite: /\bextra Fire\b|\bGain Fire\b|\bIgnit/,
};
const EXECUTE = /^Execute I+$/;
/**
 * Why a support you have is worth more than its damage number, so that it is never
 * the one to give up; "" when the number says it all.
 */
export function keeps(
  cfg: GloamConfig,
  skill: string,
  name: string,
  more = 0,
): string {
  if (WAITS[name]) return WAITS[name];
  for (const [what, re] of Object.entries(FEEDS)) {
    if (!re.test(textOf(name)) || SUPPORT_CATCH[name]?.stops?.includes(what))
      continue;
    const by = countsOn(cfg, what, name).slice(0, 3);
    if (by.length)
      return `Helps it ${DOES[what]}, which your ${list(by)} ${by.length > 1 ? "count" : "counts"} on`;
  }
  const when = (SUPPORT_WHEN[name] ?? []).map((w) => WHEN[w]).filter(Boolean);
  if (more < 0.005 && when.length && !EXECUTE.test(name))
    return `Counts only when ${list(when, "or")}, and the app can't see how often that is`;
  return "";
}
/** What to know about the number of a support you have; "" when there is nothing */
export const aboutNumber = (cfg: GloamConfig, name: string) =>
  EXECUTE.test(name)
    ? [
        "Counted for the last 35% of an enemy's life, where it works.",
        lowLife(cfg, name),
      ]
        .filter(Boolean)
        .join(" ")
    : "";
