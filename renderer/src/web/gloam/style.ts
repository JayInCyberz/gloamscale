// How the character in use fights, read off its skills, gear and numbers. Every
// page that gives advice asks here, so the advice fits any build. What a skill is
// comes from the game's own data (skill-data.ts). It stays careful: with a skill
// it doesn't know, it makes no claim about what is useless.
import { shallowReactive } from "vue";
import { statsNow } from "./char-sheet";
import { isEclipse } from "./coach";
import {
  DEFAULT_WEIGHTS,
  GloamConfig,
  type PlayConfig,
  SkillInfo,
} from "./config";
import {
  KITS,
  sameWeights,
  untouched,
  weightsFor,
  weightsFromBuild,
} from "./kit";
import { classNow } from "./profiles";
import { SKILL_ROWS } from "./skill-data";
import { aOrAn } from "./words";

export const HITS = ["Fire", "Cold", "Lightning", "Chaos", "Physical"] as const;
export type Hit = (typeof HITS)[number];

export interface SkillFacts {
  kinds: Set<string>;
  /** weapons it can be used with; empty = any */
  weapons: string[];
  /** 0.05 = each level adds 5% damage; 0 = not known */
  grows: number;
  text: string;
  /** the supports the game itself suggests, as numbers in SUPPORT_ROWS */
  supports: number[];
}
const facts = new Map<string, SkillFacts | null>();
/** a skill for nearly every weapon needs no list of them */
const ANY = 10;
/** "You can use it with: dagger, claw." */
export const withWeapons = (f: SkillFacts) =>
  f.weapons.length && f.weapons.length < ANY
    ? `You can use it with: ${f.weapons.join(", ").toLowerCase()}.`
    : "";
export function factsOf(name: string): SkillFacts | null {
  let f = facts.get(name);
  if (f === undefined) {
    // a tamed beast is named after itself
    const row = SKILL_ROWS[name.replace(/^(Companion: ).+/, "$1{0}")];
    f = row
      ? {
          kinds: new Set(row[0].split(" ")),
          // a tower shield you wear goes by the plain name
          weapons: row[1]
            .split(",")
            .filter((w) => w && w !== "Thrown Shield")
            .map((w) => (w === "TowerShield" ? "Shield" : w)),
          grows: row[2],
          text: row[3],
          supports: row[4],
        }
      : null;
    facts.set(name, f);
  }
  return f;
}

/** Does damage by itself, so not a buff, a curse or a dash */
export const deals = (f: SkillFacts) =>
  f.kinds.has("Hit") ||
  f.kinds.has("DamageOverTime") ||
  f.kinds.has("CreatesMinion");
/** A spell that hurts, and not an attack that counts as both */
const hurts = (f: SkillFacts) =>
  f.kinds.has("Spell") && deals(f) && !f.kinds.has("Attack");

export type Way = "attack" | "spell" | "minion";

export interface PlayStyle {
  /** skills were read in and the app knows every one of them */
  sure: boolean;
  /** some of your skills are known, so the advice is about you and not your class */
  known: boolean;
  main: string | null;
  way: Way;
  melee: boolean;
  /** any of your skills is one, not only the main one */
  attacks: boolean;
  spells: boolean;
  minions: boolean;
  /** what the app knows of each of them */
  facts: SkillFacts[];
  /** every kind any of your skills has */
  kinds: Set<string>;
  /** the damage of the main skill; empty when it comes from the weapon alone */
  hits: Hit[];
  /** what your weapon needs to be; empty = any */
  weapons: string[];
  /** the weapons and offhands you hold */
  held: string[];
  crit: boolean;
  /** Chaos Inoculation: one life, immune to chaos */
  ci: boolean;
  /** lives on energy shield */
  shield: boolean;
  evades: boolean;
  armoured: boolean;
  /** your gear is built on evasion or armour, with next to no energy shield */
  noShield?: boolean;
  /** Jay's build, which is written up by hand */
  eclipse: boolean;
  hard: boolean;
  ssf: boolean;
  className: string;
}

export const playOf = (cfg: Pick<GloamConfig, "play">): PlayConfig =>
  cfg.play ?? { main: null, ssf: false, hard: false };

/** by build code: the skill the damage engine found to be the strongest, and
 * what each does a second */
interface Lead {
  skill: string;
  does: Record<string, number>;
}
const strongest = shallowReactive(new Map<string, Lead>());
export function setStrongest(
  code: string,
  skill: string,
  does: Lead["does"] = {},
) {
  const was = strongest.get(code);
  if (was?.skill === skill && JSON.stringify(was.does) === JSON.stringify(does))
    return;
  if (strongest.size > 20) strongest.clear();
  strongest.set(code, { skill, does });
}
/** so many times as strong as the one the code points at, and that one was no choice */
const FAR = 3;

/** From your build, or the ones you named as long as there is none */
export const mySkills = (cfg: GloamConfig): SkillInfo[] =>
  cfg.character?.skills ?? cfg.readSkills ?? [];

/** The skill the damage comes from: yours to say, then the import, then the
 * engine's word, then a guess */
export function mainSkill(cfg: GloamConfig): string | null {
  const skills = mySkills(cfg);
  const said = playOf(cfg).main;
  if (said && skills.some((s) => s.name === said)) return said;
  // the numbers go by this one then, so the words have to as well
  const found =
    !cfg.character?.main?.length &&
    strongest.get(cfg.character?.code ?? "")?.skill;
  if (found && skills.some((s) => s.name === found)) return found;
  // Path of Building points at the first group until someone picks one, so that
  // alone doesn't make a skill you use now and then the one you fight with
  const first = cfg.character?.main?.[0] === skills[0]?.name;
  const given = (cfg.character?.main ?? [])
    .map((name) => ({ name, f: factsOf(name) }))
    .find(
      ({ f }) =>
        f &&
        deals(f) &&
        (!f.kinds.has("Persistent") || f.kinds.has("CreatesMinion")) &&
        !(first && f.kinds.has("Cooldown")),
    );
  if (given) {
    // an import points at the group with the most gems, whatever it does
    const lead = strongest.get(cfg.character?.code ?? "");
    const does = lead?.does[given.name] ?? 0;
    const f = lead && factsOf(lead.skill);
    return f &&
      does > 0 &&
      lead.does[lead.skill] >= FAR * does &&
      !f.kinds.has("Cooldown") &&
      skills.some((s) => s.name === lead.skill)
      ? lead.skill
      : given.name;
  }
  // the one with the most supports and levels is the one you invested in
  const score = (s: SkillInfo) => {
    const f = factsOf(s.name);
    if (!f || !deals(f)) return -1;
    const aside =
      (f.kinds.has("Persistent") && !f.kinds.has("CreatesMinion")) ||
      f.kinds.has("Herald") ||
      f.kinds.has("Travel");
    const rare = f.kinds.has("Cooldown") ? -15 : 0;
    return s.supports.length * 4 + s.level + rare + (aside ? -40 : 0);
  };
  const best = [...skills].sort((a, b) => score(b) - score(a))[0];
  return best && score(best) >= -54 ? best.name : null;
}

const INHAND = /^Set (I|II|III) (main|off) hand$/;

/** Which of evasion, armour and energy shield your gear is built on, before
 * the numbers get big: energy shield counts four times, as a piece gives about
 * a quarter as much of it */
function mainDefence(stats: Record<string, number>) {
  const ev = stats.Evasion ?? 0;
  const ar = stats.Armour ?? 0;
  const es = (stats.EnergyShield ?? 0) * 4;
  const top = Math.max(ev, ar, es);
  if (top < 300) return null;
  return top === ev ? "evasion" : top === ar ? "armour" : "es";
}
const noShield = (stats: Record<string, number>) =>
  mainDefence(stats) !== "es" &&
  mainDefence(stats) != null &&
  (stats.EnergyShield ?? 0) * 4 <
    Math.max(stats.Evasion ?? 0, stats.Armour ?? 0) / 2;

export function styleOf(cfg: GloamConfig): PlayStyle {
  const className = classNow(cfg) || "Shadow";
  const kit = KITS[className];
  const skills = mySkills(cfg);
  const all = skills.map((s) => factsOf(s.name));
  const known = all.filter((f) => f != null);
  const main = mainSkill(cfg);
  const f = main ? factsOf(main) : null;
  const stats = statsNow(cfg);
  /** the panel alone says too little to go against the class */
  const usual = !cfg.character?.stats.Life;
  const kinds = new Set(known.flatMap((x) => [...x.kinds]));
  const way: Way = f
    ? f.kinds.has("CreatesMinion")
      ? "minion"
      : f.kinds.has("Attack")
        ? "attack"
        : "spell"
    : kit.style === "spell"
      ? "spell"
      : "attack";
  const life = stats.Life ?? 0;
  const es = stats.EnergyShield ?? 0;
  const eclipse = isEclipse(cfg);
  const play = playOf(cfg);
  return {
    // those you named need not be all
    sure:
      Boolean(cfg.character) && known.length > 0 && known.length === all.length,
    known: known.length > 0,
    main,
    way,
    melee: f ? f.kinds.has("Melee") : kit.style === "melee",
    attacks: known.some((x) => x.kinds.has("Attack")),
    spells: known.some(hurts),
    minions: known.some(
      (x) => x.kinds.has("CreatesMinion") || x.kinds.has("Minion"),
    ),
    facts: known,
    kinds,
    hits: f ? HITS.filter((h) => f.kinds.has(h)) : [],
    weapons: f?.weapons ?? [],
    held: [
      ...new Set(
        cfg.worn.flatMap((w) =>
          INHAND.test(w.slot) && w.category ? [w.category] : [],
        ),
      ),
    ],
    crit: eclipse || stats.CritChance == null || stats.CritChance >= 25,
    ci: life === 1 && es > 0,
    shield: es > life * 0.6,
    evades:
      (stats.Evasion ?? 0) > 2500 ||
      mainDefence(stats) === "evasion" ||
      (usual && !kit.not.includes("evasion")),
    armoured:
      (stats.Armour ?? 0) > 2500 ||
      mainDefence(stats) === "armour" ||
      (usual && !kit.not.includes("armour")),
    noShield: noShield(stats),
    eclipse,
    hard: play.hard,
    ssf: play.ssf,
    className,
  };
}

/** "Lightning Arrow, a ranged attack" */
export function sayStyle(s: PlayStyle): string {
  if (!s.main) return `${aOrAn(s.className)}, before any skills are read in`;
  const what =
    s.way === "minion"
      ? "minions"
      : s.way === "spell"
        ? s.kinds.has("ThrowsTrap") && factsOf(s.main)?.kinds.has("ThrowsTrap")
          ? "a trap"
          : "a spell"
        : factsOf(s.main)?.kinds.has("ThrowsTrap")
          ? "a trap"
          : s.melee
            ? "a melee attack"
            : "a ranged attack";
  return `${s.main}, ${what}`;
}

// ------------------------------------------------------------- dead mods

/** words in a mod that only matter with a skill of that kind */
const NEEDS: Array<[RegExp, string, string]> = [
  [/\bMinions?\b/, "Minion", "you have no minions"],
  [/^Allies in your Presence/, "Minion", "it only helps minions and allies"],
  [/\bCompanions?\b/, "CreatesCompanion", "you have no companion"],
  [/\bTotems?\b/, "SummonsTotem", "you use no totems"],
  [/\bWarcr(y|ies)\b/, "Warcry", "you use no warcries"],
  [/\bHerald\b/, "Herald", "you use no herald"],
  [/\bOfferings?\b/, "Offering", "you use no offering"],
  [/\bBanners?\b/, "Banner", "you use no banner"],
  [/\bGrenades?\b/, "Grenade", "you throw no grenades"],
  [/\bTraps?\b/, "ThrowsTrap", "you throw no traps"],
  [/\bCurses?\b(?!.* on you)/, "AppliesCurse", "you use no curses"],
  [/\bMark Skills?\b/, "Mark", "you use no marks"],
  [/\bShapeshifted\b/, "Shapeshift", "you never shapeshift"],
  [/\bMeta Skills?\b/, "Meta", "you use no meta skill"],
];
const WITH: Array<[RegExp, string[]]> = [
  [/\bwith (Bows|Bow Skills)\b/, ["Bow"]],
  [/\bwith Crossbows\b|\bCrossbow Reload\b/, ["Crossbow"]],
  [/\bwith Daggers\b/, ["Dagger"]],
  [/\bwith Spears\b/, ["Spear"]],
  [/\bwith Maces\b/, ["One Hand Mace", "Two Hand Mace"]],
  [/\bwith Swords\b/, ["One Hand Sword", "Two Hand Sword"]],
  [/\bwith Axes\b/, ["One Hand Axe", "Two Hand Axe"]],
  [/\bwith Flails\b/, ["Flail"]],
  [/\bwith Quarterstaves\b/, ["Warstaff"]],
  [/\bfrom Equipped Quiver\b/, ["Quiver"]],
  [/\bfrom Equipped Focus\b/, ["Focus"]],
  [/\bfrom Equipped Shield\b/, ["Shield", "Targe", "CrestShield", "Buckler"]],
];
/** what only an attack uses, the plain damage and speed of a weapon too */
const ATTACK_ONLY =
  /^#% increased (Attack Speed|Attack Damage|Elemental Damage with Attacks)|^Adds # to # \w+ damage( to Attacks)?$|Accuracy Rating|\bfor Attack Damage\b|\bfor Attacks\b/i;
const SPELL_ONLY = /\bSpell (Physical )?Damage\b|\bfor Spells\b/;
const LEVELS = /to Level of all (.*?) ?Skills$/;
const NUMBER = /[+-]?\d+(?:\.\d+)?/g;

/**
 * Why a line on an item does nothing for you, or null when it can help. Only
 * says so when every skill you have rules it out.
 */
export function uselessFor(line: string, s: PlayStyle): string | null {
  const ref = line.replace(NUMBER, "#").trim();
  if (s.ci) {
    if (/^#?% to Chaos Resistance$/.test(ref))
      return "Chaos Inoculation makes you immune to chaos";
    if (/^#% to Maximum Chaos Resistance$/.test(ref))
      return "Chaos Inoculation makes you immune to chaos";
    if (/^#%? (to|increased) maximum Life$|^# to maximum Life$/.test(ref))
      return "Chaos Inoculation keeps your life at 1";
    if (
      /^# Life Regeneration|Life Leeched|as Life$|maximum Life on Kill/.test(
        ref,
      )
    )
      return "Chaos Inoculation keeps your life at 1";
  }
  if (s.held.length) {
    const asks = WITH.find(([re]) => re.test(ref));
    if (asks && !asks[1].some((w) => s.held.includes(w)))
      return "it needs a weapon or offhand you don't hold";
  }
  if (!s.sure) return null;
  const levels = LEVELS.exec(ref);
  if (levels) {
    const words = levels[1].split(" ").filter((w) => w && w !== "and");
    if (!words.length) return null;
    // "Fire Spell Skills" needs both on one skill
    const kindOf = (w: string) => (w === "Curse" ? "AppliesCurse" : w);
    const uses = s.facts.some((f) =>
      words.every((w) => f.kinds.has(kindOf(w))),
    );
    return uses ? null : `none of your skills is ${an(words.join(" "))} skill`;
  }
  for (const [re, kind, why] of NEEDS) {
    if (!re.test(ref)) continue;
    // a mod for minions can stand on a line about allies too
    return s.kinds.has(kind) || (kind === "Minion" && s.minions) ? null : why;
  }
  if (!s.attacks && ATTACK_ONLY.test(ref))
    return "none of your skills is an attack";
  if (!s.spells && SPELL_ONLY.test(ref))
    return "none of your skills is a damaging spell";
  if (!s.kinds.has("Spell") && /\bCast Speed\b/.test(ref))
    return "none of your skills is a spell";
  if (!s.kinds.has("Projectile") && /^#% increased Projectile/.test(ref))
    return "none of your skills has projectiles";
  if (!s.kinds.has("Melee") && /^#% increased Melee Damage$/.test(ref))
    return "none of your skills is melee";
  // an attack can have any element from the weapon, a spell can't
  const el = /^#% increased (Fire|Cold|Lightning|Chaos) Damage$/.exec(ref);
  if (el && !s.attacks && !s.minions && !s.kinds.has(el[1]))
    return `none of your skills does ${el[1].toLowerCase()} damage`;
  return null;
}
const an = (w: string) =>
  `${/^[AEIOU]/.test(w) ? "an" : "a"} ${w.toLowerCase()}`;

/** Weapons a skill of yours asks for and you don't hold; the skill can't be used */
export function wrongWeapon(
  cfg: GloamConfig,
): Array<{ skill: string; needs: string[] }> {
  const held = styleOf(cfg).held;
  // hands never read in say nothing
  if (!held.length) return [];
  return mySkills(cfg).flatMap(({ name }) => {
    const f = factsOf(name);
    return !f?.weapons.length ||
      f.weapons.includes("Unarmed") ||
      f.weapons.some((w) => held.includes(w))
      ? []
      : [{ skill: name, needs: f.weapons }];
  });
}

// ------------------------------------------------------------ priorities

/** Starting priorities for the way you play */
export function weightsForStyle(s: PlayStyle): Record<string, number> {
  if (s.eclipse) {
    return s.hard ? harder({ ...DEFAULT_WEIGHTS }) : { ...DEFAULT_WEIGHTS };
  }
  const w = weightsFor(s.className === "Shadow" ? "Huntress" : s.className);
  if (s.className === "Shadow") {
    Object.assign(w, { es: 2, evasion: 2, int: 1, dex: 1 });
  }
  if (!s.known || !s.main) return s.hard ? harder(w) : w;
  const attack = s.way === "attack";
  const spell = s.way === "spell";
  const minion = s.way === "minion";
  Object.assign(w, {
    meleeLevel: attack && s.melee ? 4 : 0,
    projLevel: attack && !s.melee && s.kinds.has("Projectile") ? 4 : 0,
    skillLevel: spell ? 5 : 1,
    minionLevel: minion ? 5 : 0,
    minionDmg: minion ? 4 : 0,
    physPct: attack ? 3 : 0,
    flatPhys: attack ? 3 : 0,
    flatLight: attack ? 3 : 0,
    flatFire: attack ? 3 : 0,
    flatCold: attack ? 3 : 0,
    attackSpeed: attack ? 3 : 0,
    accuracy: attack ? 1 : 0,
    attackEle: attack ? 3 : 0,
    extraDmg: minion ? 0 : 3,
    typeDmg: spell ? 3 : attack && s.hits.length ? 2 : 0,
    spellDmg: spell ? 4 : 0,
    castSpeed: spell ? 4 : minion ? 1 : 0,
    mana: spell ? 2 : 0,
    critChance: minion ? 0 : s.crit ? 3 : 1,
    critDamage: minion ? 0 : s.crit ? 3 : 0,
    spirit: minion ? 4 : 1,
    darkness: 0,
    es: s.shield ? 4 : s.noShield ? 0 : w.es,
    evasion: s.evades ? 2 : 0,
    armourStat: s.armoured ? 2 : 0,
  });
  if (s.ci) Object.assign(w, { life: 0, chaosRes: 0, es: 5 });
  return s.hard ? harder(w) : w;
}
/** Your resistances as far as they matter: with Chaos Inoculation chaos can't
 * hurt you, so that one is left out like an unknown one */
export const needRes = (cfg: GloamConfig): GloamConfig["res"] =>
  styleOf(cfg).ci ? { ...cfg.res, chaos: null } : cfg.res;

/** One death ends the character, so staying alive comes first */
function harder(w: Record<string, number>) {
  for (const k of [
    "coldRes",
    "lightRes",
    "fireRes",
    "chaosRes",
    "life",
    "es",
  ]) {
    if (w[k]) w[k] = Math.min(5, w[k] + 1);
  }
  return w;
}

/** After an import or another setting. Your own priorities always stay. */
/** Names your skills, and priorities nobody moved follow along */
export function setSkills(cfg: GloamConfig, skills: SkillInfo[]) {
  const was = untouched(cfg, classNow(cfg));
  cfg.readSkills = skills;
  if (cfg.character?.made != null) cfg.character.skills = skills;
  freshWeights(cfg, was);
}

export function freshWeights(
  cfg: GloamConfig,
  was = untouched(cfg, classNow(cfg)),
): boolean {
  if (!was) return false;
  const s = styleOf(cfg);
  const followed = !s.eclipse && cfg.guide && weightsFromBuild(cfg.guide);
  const next = followed || weightsForStyle(s);
  const changed = !sameWeights(cfg.weights, next);
  cfg.weights = next;
  cfg.play = { ...playOf(cfg), auto: { ...next } };
  delete cfg.play.worked;
  return changed;
}
