// Why a build is the way it is: where its damage comes from, which skill feeds
// which, what each support, passive and unique is there for, and what keeps it
// alive. Read off the build itself, so it works for any of them. It says only what
// the game's texts and the build show; what it can't tell, it leaves out.
import type { EngineStats } from "@ipc/engine";
import { STAT_LABELS } from "./build";
import { type GloamConfig, slotWords, type TreeSpec } from "./config";
import { KEYSTONES } from "./mechanics";
import { uniqueNamed } from "./pieces";
import { cardOf } from "./planner";
import { type Role, rolesOf } from "./roles";
import { deals, factsOf, type PlayStyle, styleOf } from "./style";
import { describe, lanesOf, type TreeData, type TreeNode } from "./tree";
import { sayKindOf } from "./weapons";
import { THORNS } from "./what-adds";
import type { WhyData } from "./why-data";

const list = (names: string[], word = "and") =>
  names.length < 2
    ? (names[0] ?? "")
    : `${names.slice(0, -1).join(", ")} ${word} ${names[names.length - 1]}`;
const uniq = <T>(a: T[]) => [...new Set(a)];

// ------------------------------------------------------------ in short

/** Where the damage starts and what that means for gear */
export function sayDamage(s: PlayStyle, lead?: string): string[] {
  if (lead === THORNS)
    return [
      `Most of the damage comes from Thorns, which strikes back at whoever hits you${s.main ? `, and not from ${s.main}` : ""}. It has numbers of its own: Thorns damage on the belt, body armour and shield, and what the tree and jewels add to it. The damage on your weapon does nothing for it.`,
    ];
  if (!s.main) return [];
  const f = factsOf(s.main);
  if (!f) return [];
  const out: string[] = [];
  if (s.way === "minion")
    out.push(
      `The damage comes from ${s.main}, a minion skill. Minions have numbers of their own, so what counts is the level of the gem and mods that name minions. The damage on your weapon does nothing for them.`,
    );
  else if (s.way === "spell")
    out.push(
      `The damage comes from ${s.main}, a spell. It brings its own damage, which grows with the gem's level, so skill levels and spell damage count and the damage on your weapon doesn't.`,
    );
  else if (f.weapons.length && f.weapons.every((w) => /Shield|Targe/.test(w)))
    out.push(
      `The damage comes from ${s.main}, an attack with your shield. The better the shield, the harder it hits, and what is on the weapon in your other hand counts for little.`,
    );
  else
    out.push(
      `The damage comes from ${s.main}, ${f.kinds.has("Melee") ? "a melee attack" : f.kinds.has("Projectile") ? "an attack with projectiles" : "an attack"}. It starts from your weapon, so a better weapon raises everything that comes after it.`,
    );
  if (f.weapons.length && f.weapons.length <= 3)
    out.push(
      `It only works with ${list(
        f.weapons.map((w) => sayKindOf(w)),
        "or",
      )}.`,
    );
  if (f.kinds.has("Cooldown") && s.way !== "minion")
    out.push(
      "It has a cooldown, so cooldown recovery can do more for it than speed.",
    );
  return out;
}

/** How a hit is made up, in the engine's numbers */
export function sayTypes(types: Record<string, number>): string {
  const all = Object.entries(types).sort((a, b) => b[1] - a[1]);
  const sum = all.reduce((n, [, v]) => n + v, 0);
  const big = all.filter(([, v]) => v / sum >= 0.05);
  if (!sum || !big.length) return "";
  const parts = big.map(
    ([k, v]) => `${Math.round((100 * v) / sum)}% ${k.toLowerCase()}`,
  );
  return `Its hits are ${list(parts)}.`;
}

// ------------------------------------------------------ what feeds what

export interface Feed {
  what: string;
  /** skills and supports that leave it */
  from: string[];
  /** `from` sets off what `to` left standing; `what` is only its name */
  trigger?: true;
  /** it comes from no skill, but from what `from` says in words */
  loose?: true;
  /** nothing in the build leaves it, as far as its skills tell */
  missing?: true;
  /** and those that spend it or hit harder because of it */
  to: string[];
  says: string;
  /** a rule in mechanics.ts */
  rule?: string;
}
/** [what the payoff is, the rule that explains it, where it can come from besides the skills] */
const THINGS: Record<string, [string, string?, string?]> = {
  "Freeze": [
    "A frozen enemy can't act, and the freeze can be spent for a much bigger hit.",
    "freeze",
  ],
  "Shock": ["A shocked enemy takes 20% more from everything you do.", "shock"],
  "Ignite": [
    "A burning enemy sets up the skill that spends the fire.",
    "ignite",
  ],
  "Broken Armour": [
    "With its armour gone an enemy takes more from physical hits.",
    "break",
  ],
  "Impale": [
    "One skill stores damage in the enemy and another pulls it out.",
    "impale",
  ],
  "Pin": [
    "A pinned enemy stands still, so everything you aim hits.",
    "electrocute",
  ],
  "Heavy Stun": [
    "A stunned enemy stands still for some seconds, which is when the big skill goes in.",
    "stun",
  ],
  "Poison": ["The poison on the enemy feeds the second skill.", "bleed"],
  "Bleeding": ["The bleeding on the enemy feeds the second skill.", "bleed"],
  "Exposure": [
    "It lowers resistances, so every elemental hit does more.",
    "resist",
  ],
  "Withered": ["Damage over time does more for each layer of it.", "ailments"],
  "Power Charge": [
    "The charges do nothing by themselves. They are ammunition for the skill that spends them.",
    "chain",
    "passives or gear",
  ],
  "Frenzy Charge": [
    "The charges do nothing by themselves. They are ammunition for the skill that spends them.",
    "chain",
    "passives or gear",
  ],
  "Endurance Charge": [
    "The charges do nothing by themselves. They are ammunition for the skill that spends them.",
    "chain",
    "passives or gear",
  ],
  "Cold Infusion": [
    "Pick it up, and the next skill that uses it gets stronger.",
    "chain",
  ],
  "Fire Infusion": [
    "Pick it up, and the next skill that uses it gets stronger.",
    "chain",
  ],
  "Lightning Infusion": [
    "Pick it up, and the next skill that uses it gets stronger.",
    "chain",
  ],
  "Stealth": [
    "An attack out of stealth is far stronger, so you go in and out of it all the time.",
    "stealth",
  ],
  "Darkness": [
    "An attack from stealth spends it all, for 2% more damage each.",
    "stealth",
  ],
  "Glory": [
    "It fills while you fight. Full, it pays for one big skill.",
    "chain",
    "fighting, for each skill in its own way",
  ],
  "Rage": [
    "Each point is 1% more attack damage, until it is spent.",
    "rage",
    "passives or gear",
  ],
  "Combo": [
    "Quick strikes build it and the finisher spends it.",
    "chain",
    "striking with the weapon the skill is tied to",
  ],
  "Corpse": [
    "The skill needs dead enemies to work with.",
    undefined,
    "anything you kill, unless it was frozen, since those shatter",
  ],
  "Parried": [
    "A parried enemy takes 50% more attack damage for 2 seconds.",
    undefined,
  ],
};
/** what a hit of that type does by itself */
const BY_NATURE: Record<string, string> = {
  Freeze: "Cold",
  Shock: "Lightning",
  Ignite: "Fire",
};
/** "your Slams, Warcries, and Shield Charge will instantly shatter them all" */
const SETS_OFF =
  /your ([\w, ]+?) will (?:instantly )?(?:shatter|detonate|explode)/i;

/** Skills that come with a passive point, which a build's list of gems can lack */
export const grantedBy = (tree: TreeData, spec: TreeSpec | null): string[] =>
  (spec?.nodes ?? []).flatMap((id) =>
    (tree.nodes.get(id)?.stats ?? []).flatMap(
      (l) => /^Grants Skill: (.+)$/.exec(l)?.[1] ?? [],
    ),
  );

export function feedsOf(
  cfg: GloamConfig,
  data: WhyData,
  granted: string[] = [],
): Feed[] {
  const skills = cfg.character?.skills ?? [];
  const names = uniq([...skills.map((s) => s.name), ...granted]);
  const parts = uniq([...names, ...skills.flatMap((s) => s.supports)]);
  const { main } = styleOf(cfg);
  const out: Feed[] = [];
  for (const [what, [says, rule, else_]] of Object.entries(THINGS)) {
    // the game marks these itself; some also profit from it
    const gives = (n: string) =>
      what === "Stealth" && !!factsOf(n)?.kinds.has("GrantsStealth");
    const to = parts.filter(
      (n) => data.links[n]?.[1].includes(what) && !gives(n),
    );
    if (!to.length) continue;
    let from = parts.filter(
      (n) => data.links[n]?.[0].includes(what) || gives(n),
    );
    const kind = BY_NATURE[what];
    if (!from.length && kind)
      from = names.filter((n) => {
        const f = factsOf(n);
        return f && f.kinds.has("Hit") && f.kinds.has(kind);
      });
    if (!from.length && !else_) {
      // worth a word only where the damage hangs on it
      if (main && to.includes(main))
        out.push({
          what,
          from: [],
          to,
          missing: true,
          says: "No skill in this build leaves it. It has to come from passives or gear, or this part of the skill goes unused.",
          ...(rule && { rule }),
        });
      continue;
    }
    out.push({
      what,
      from: from.length ? from : [else_!],
      ...(!from.length && { loose: true as const }),
      to,
      says,
      ...(rule && { rule }),
    });
  }
  for (const n of names) {
    const text = factsOf(n)?.text ?? "";
    const m = SETS_OFF.exec(text);
    if (!m) continue;
    const from = names.filter((x) => {
      if (x === n) return false;
      const f = factsOf(x);
      return (
        m[1].includes(x) || (/Warcries/.test(m[1]) && f?.kinds.has("Warcry"))
      );
    });
    if (from.length)
      out.push({
        what: "The shattering",
        trigger: true,
        from,
        to: [n],
        says: `${n} stands there until one of these sets it off, all of it at once.`,
      });
  }
  // the most important first: what the main skill lives on
  const near = (f: Feed) =>
    main && f.to.includes(main) ? 2 : main && f.from.includes(main) ? 1 : 0;
  return out.sort((a, b) => near(b) - near(a));
}

// ------------------------------------------------------------ supports

export interface SupportWhy {
  name: string;
  says: string;
  lines: string[];
  /** what it does, in a sentence or two */
  text: string;
  /** what it is there for when it adds no damage */
  job: string;
}
const JOBS: Array<[RegExp, string]> = [
  [
    /(?:more|increased) (?:[\w-]+ )*Damage|(?:as|Gain) (?:Extra|\d+% of Damage)|to Level of|Penetrat/i,
    "Damage",
  ],
  [
    /Break\w* (?:[\w%]+ )*Armour|Armour Break|Curse|Exposure|\bMark/i,
    "Weakens enemies",
  ],
  [/Area of Effect|centred on|wider/i, "Reach"],
  [
    /Cost Efficiency|(?:less|reduced|lower\w*) (?:\w+ )*cost|cost less/i,
    "Mana",
  ],
  [/cooldown|\bLimit\b|Seal|Repeat/i, "Used more often"],
  [/Speed|faster|Detonation Time/i, "Speed"],
  [
    /Projectile|Chain|Fork|Pierce|Return|fissure|Splash|Cascade/i,
    "Hits more enemies",
  ],
  [
    /Freeze|Chill|Stun|Pin\b|Electrocute|Immobilis|Slow|Maim|Hinder|Daze/i,
    "Control",
  ],
  [/Charge|Infusion|Rage|Remnant|Combo|Impale|Glory/i, "Fuel for other skills"],
  [/duration|lasts/i, "Lasts longer"],
  [
    /Leech|Recover|Guard|Block|Life|take \d+% less|Energy Shield/i,
    "Keeps you alive",
  ],
  [/Damage|Cull/i, "Damage"],
];
/** a line that says what the support changes, and not only how big something is */
const TELLS =
  /%|Supported|\bYou|increased|\bmore\b|chance|\bGain|additional|instead/;
export function supportWhy(name: string, data: WhyData): SupportWhy {
  const [says, lines] = data.supports[name] ?? ["", []];
  // what it gives counts, not what it takes
  const good = lines.filter(
    (l) => !/\b(less|reduced|penalty)\b/.test(l) || /take \d+% less/.test(l),
  );
  // its numbers tell more than its text, which names what it can't support too
  const of = (text: string) => JOBS.find(([re]) => re.test(text))?.[1];
  const told = says.replace(/\s*Cannot support.*/i, "");
  // "Explosion radius is 2 metres" alone says nothing of an explosion
  const tells = good.some((l) => TELLS.test(l));
  const numbers = lines.length ? `${lines.join(". ")}.` : "";
  return {
    name,
    says,
    lines,
    // numbers that are only its price would hide what you get for it
    text:
      tells && numbers
        ? numbers
        : [told, numbers].filter(Boolean).join(" ") ||
          "The app has no text for this one, so read it in the game.",
    job:
      (tells && of(good.join(" "))) || of(says.replace(/Cannot.*/, "")) || "",
  };
}

// ------------------------------------------------------------- passives

export interface Point {
  id: number;
  name: string;
  stats: string[];
  /** weapon set, 0 for both */
  set: number;
}
export interface Theme {
  name: string;
  points: number;
}
export interface TreeWhy {
  keystones: Array<Point & { why: string }>;
  ascendancy: Point[];
  notables: Point[];
  themes: Theme[];
  /** points counted, without the ascendancy */
  points: number;
}
const THEMES: Array<[string, RegExp]> = [
  [
    "Attributes and the road between",
    /^\+\d+ to (?:any |all )?(?:Strength|Dexterity|Intelligence|Attributes?)$/,
  ],
  ["Minions and companions", /Minion|Companion/],
  ["Critical hits", /Critical/],
  ["Speed", /(?:Attack|Cast|Skill|Projectile) Speed|Cooldown/],
  [
    "Ailments and control",
    /Freeze|Chill|Shock|Ignite|Bleeding|Poison|Electrocute|Stun Buildup|Pin |Immobilis|Flammability|Ailments? (?:you|inflicted)|Exposure|Curse/,
  ],
  ["Damage", /Damage(?! taken)|Penetrates|Level of/],
  ["Energy shield", /Energy Shield/],
  ["Evasion and deflect", /Evasion|Deflect|Evade/],
  ["Armour and block", /Armour|Block/],
  ["Life", /\bLife\b/],
  ["Mana and spirit", /Mana|Spirit|Reservation/],
  ["Resistances and thresholds", /Resistance|Threshold/],
  ["Area and reach", /Area of Effect|Range|Presence|Light Radius/],
];
export function themeOf(stats: string[]): string {
  const line = stats[0] ?? "";
  return THEMES.find(([, re]) => re.test(line))?.[0] ?? "Everything else";
}

export function treeWhy(
  data: TreeData,
  spec: TreeSpec,
  className: string,
): TreeWhy {
  const out: TreeWhy = {
    keystones: [],
    ascendancy: [],
    notables: [],
    themes: [],
    points: 0,
  };
  const themes = new Map<string, number>();
  for (const [id, set] of lanesOf(spec)) {
    const n: TreeNode | undefined = data.nodes.get(id);
    if (!n || n.kind === "s") continue;
    const { name, stats } = describe(n, className, spec);
    const point = { id, name, stats, set };
    if (n.ascendancy) {
      if (n.kind === "n") out.ascendancy.push(point);
      continue;
    }
    if (n.free) continue;
    out.points += 1;
    if (n.kind === "k") {
      out.keystones.push({ ...point, why: KEYSTONES[name] ?? "" });
      continue;
    }
    if (n.kind === "j") {
      themes.set("Jewel sockets", (themes.get("Jewel sockets") ?? 0) + 1);
      continue;
    }
    if (n.kind === "n") out.notables.push(point);
    const theme =
      n.kind === "a" ? "Attributes and the road between" : themeOf(stats);
    themes.set(theme, (themes.get(theme) ?? 0) + 1);
  }
  out.themes = [...themes]
    .map(([name, points]) => ({ name, points }))
    .sort((a, b) => b.points - a.points);
  return out;
}

/** "Most of the 118 points go into critical hits, damage and energy shield." */
export function sayThemes(t: TreeWhy): string {
  const top = t.themes
    .filter(
      (x) =>
        x.points >= 4 &&
        x.name !== "Attributes and the road between" &&
        x.name !== "Everything else",
    )
    .slice(0, 3);
  if (!t.points || !top.length) return "";
  return `Of its ${t.points} points, the most go into ${list(
    top.map((x) => `${x.name.toLowerCase()} (${x.points})`),
  )}.`;
}

// ----------------------------------------------------------- staying alive

export interface Layer {
  name: string;
  value: string;
  says: string;
  rule: string;
}
const num = (n: number) => Math.round(n).toLocaleString("en-US");
export function layersOf(s: EngineStats): Layer[] {
  const out: Layer[] = [];
  if (!s.life) return out;
  const pool = s.life + s.shield;
  if (s.life <= 1 && s.shield > 0)
    out.push({
      name: "Pool",
      value: `${num(s.shield)} energy shield`,
      says: "Life is 1 by choice (Chaos Inoculation), so the shield is everything. Chaos damage can't hurt it.",
      rule: "es",
    });
  else if (pool > 0)
    out.push({
      name: "Pool",
      value:
        s.shield >= pool * 0.1
          ? `${num(s.life)} life and ${num(s.shield)} energy shield`
          : `${num(s.life)} life`,
      says:
        s.shield > s.life
          ? "Mostly shield, which comes back by itself once nothing hits you for a while."
          : "What a hit has to get through once every other layer let it pass.",
      rule: s.shield > s.life ? "es" : "layers",
    });
  if (s.evade >= 20)
    out.push({
      name: "Evasion",
      value: `${Math.round(s.evade)}% of hits miss`,
      says: "Against monsters of its own level. The hits that do land come in at full size.",
      rule: "evasion",
    });
  if (s.deflect >= 15)
    out.push({
      name: "Deflect",
      value: `${Math.round(s.deflect)}% of the rest are weakened`,
      says: "A deflected hit does 40% less, which softens what evasion lets through.",
      rule: "evasion",
    });
  if (s.phys >= 10)
    out.push({
      name: "Armour",
      value: `${Math.round(s.phys)}% off physical hits`,
      says: `From ${num(s.armour)} armour, for a usual hit. A boss's slam is hardly smaller.`,
      rule: "armour",
    });
  if (s.block >= 15)
    out.push({
      name: "Block",
      value: `${Math.round(s.block)}% of hits blocked`,
      says: "A blocked hit does nothing, except for attacks with a red glow.",
      rule: "block",
    });
  if (s.ward >= 200)
    out.push({
      name: "Runic ward",
      value: num(s.ward),
      says: "Takes over at the moment your life would be gone.",
      rule: "block",
    });
  const els = [s.fire, s.cold, s.lightning];
  const low = Math.min(...els);
  out.push({
    name: "Resistances",
    value: `${els.map((n) => `${Math.round(n)}%`).join(", ")}, chaos ${s.life <= 1 ? "immune" : `${Math.round(s.chaos)}%`}`,
    says:
      low >= 75
        ? "All three elements at the cap, as they should be."
        : `Fire, cold and lightning in that order. ${Math.round(low)}% is under the cap of 75% with the weapons of the main skill in hand. That is the first thing to fix.`,
    rule: "res",
  });
  return out;
}
/** How a planned build holds up, in a few sentences: its pool, the elements
 * under the cap, Spirit it lacks and its weak spot */
export function holdsUp(s: EngineStats, you = false): string[] {
  if (!s.life) return [];
  const ci = s.life <= 1 && s.shield > 0;
  const pool = ci
    ? `${num(s.shield)} energy shield`
    : s.shield >= (s.life + s.shield) * 0.1
      ? `${num(s.life)} life and ${num(s.shield)} energy shield`
      : `${num(s.life)} life`;
  const under = (
    [
      ["fire", s.fire],
      ["cold", s.cold],
      ["lightning", s.lightning],
    ] as Array<[string, number]>
  ).filter(([, n]) => n < 75);
  const res = under.length
    ? `${list(under.map(([el, n]) => `${el} at ${Math.round(n)}%`))} ${under.length > 1 ? "are" : "is"} under the cap of 75%.`
    : "Fire, cold and lightning are at the cap.";
  return [
    `${you ? "You have" : "It has"} ${pool}. ${res[0].toUpperCase()}${res.slice(1)}`,
    s.spiritLeft < 0
      ? `${you ? "Your" : "Its"} buffs ask for ${num(-s.spiritLeft)} more Spirit than ${you ? "you have" : "it has"}, so not all of them can be on.`
      : "",
    weakTo(s, you),
  ].filter(Boolean);
}

/** What hurts it most, from the biggest hits it lives through */
export function weakTo(s: EngineStats, you = false): string {
  if (!s.life) return "";
  const all = (
    [
      ["physical", s.maxPhys],
      ["fire", s.maxFire],
      ["cold", s.maxCold],
      ["lightning", s.maxLightning],
      ["chaos", s.life <= 1 ? Infinity : s.maxChaos],
    ] as Array<[string, number]>
  )
    .filter(([, n]) => n > 0)
    .sort((a, b) => a[1] - b[1]);
  if (all.length < 2) return "";
  const [[kind, n]] = all;
  return `${you ? "Your" : "Its"} weak spot is ${kind} damage: one ${kind} hit of about ${num(n)} kills ${you ? "you" : "it"} from full.`;
}

// --------------------------------------------------------------- gear

export interface UniqueWhy {
  name: string;
  slot: string;
  lines: string[];
}
export interface GearWhy {
  uniques: UniqueWhy[];
  /** what its other pieces have in common, most often first */
  common: Array<{ name: string; slots: string[]; why: string }>;
}
/** why a build wants a stat; those left out speak for themselves or for nothing */
const STAT_WHY: Record<string, string> = {
  meleeLevel:
    "A level raises the skill's own multiplier, on top of everything else you have.",
  projLevel:
    "A level raises the skill's own multiplier, on top of everything else you have.",
  skillLevel:
    "A level raises the damage the skill brings by itself, on top of everything else.",
  minionLevel:
    "The only stat that makes minions both hit harder and live longer.",
  physPct:
    "It multiplies the weapon's own damage, before anything else counts.",
  flatPhys: "Damage added to each hit, which all your increases then multiply.",
  flatLight:
    "Damage added to each hit, which all your increases then multiply.",
  flatFire: "Damage added to each hit, which all your increases then multiply.",
  flatCold: "Damage added to each hit, which all your increases then multiply.",
  attackSpeed: "More hits a second, and you stand still for less time.",
  critDamage: "What a crit adds. It is worth more the more often you crit.",
  critChance:
    "Crits double a hit and more, so chance and crit damage go together.",
  moveSpeed: "Not being hit is the cheapest defence.",
  life: "The pool that hits have to get through.",
  es: "The pool that hits have to get through, and it refills by itself.",
  evasion: "Hits that miss do nothing.",
  armourStat: "Takes the edge off many small physical hits.",
  spirit: "Pays for skills that stay on.",
  rarity: "More loot. It does nothing in a fight.",
  coldRes:
    "Up to the cap of 75% each point takes off more than the one before.",
  fireRes:
    "Up to the cap of 75% each point takes off more than the one before.",
  lightRes:
    "Up to the cap of 75% each point takes off more than the one before.",
  chaosRes:
    "Little gear has it, and chaos damage takes double from energy shield.",
};
const EL_KEY = {
  cold: "coldRes",
  fire: "fireRes",
  lightning: "lightRes",
  chaos: "chaosRes",
} as const;
export function gearWhy(cfg: GloamConfig): GearWhy {
  const uniques: UniqueWhy[] = [];
  const at = new Map<string, Set<string>>();
  for (const w of cfg.worn) {
    if (w.rarity === "Unique") {
      uniques.push({
        name: w.name,
        slot: slotWords(w.slot),
        lines:
          (w.text
            ? cardOf(w.text).explicits
            : uniqueNamed(w.name)?.explicits) ?? [],
      });
      continue;
    }
    for (const m of w.mods)
      for (const key of [
        ...(m.key ? [m.key] : []),
        ...m.els.map((e) => EL_KEY[e]),
      ]) {
        if (!at.has(key)) at.set(key, new Set());
        at.get(key)!.add(slotWords(w.slot));
      }
  }
  return {
    uniques,
    common: [...at]
      .filter(([k, slots]) => STAT_WHY[k] && slots.size >= 2)
      .sort((a, b) => b[1].size - a[1].size)
      .slice(0, 8)
      .map(([k, slots]) => ({
        name: STAT_LABELS[k] ?? k,
        slots: [...slots],
        why: STAT_WHY[k],
      })),
  };
}

// ------------------------------------------------------------- the skills

export interface SkillWhy {
  name: string;
  /** the part it plays, from roles.ts */
  role: string;
  text: string;
  level: number;
  supports: SupportWhy[];
  main: boolean;
}
export function skillsWhy(cfg: GloamConfig, data: WhyData): SkillWhy[] {
  const main = styleOf(cfg).main;
  const roles = new Map(
    rolesOf(cfg)
      .filter((r) => r.name !== "Not known")
      .flatMap((r: Role) => r.skills.map((s) => [s.name, r.name])),
  );
  const seen = new Set<string>();
  return (cfg.character?.skills ?? [])
    .flatMap((s) => {
      if (seen.has(s.name)) return [];
      seen.add(s.name);
      return [
        {
          name: s.name,
          role: roles.get(s.name) ?? "",
          text: factsOf(s.name)?.text ?? "",
          level: s.level,
          supports: uniq(s.supports).map((n) => supportWhy(n, data)),
          main: s.name === main,
        },
      ];
    })
    .sort((a, b) => Number(b.main) - Number(a.main));
}

/** The rules worth reading for this build, most telling first */
export function rulesFor(s: PlayStyle, feeds: Feed[], tree: TreeWhy | null) {
  const f = s.main ? factsOf(s.main) : null;
  const keys = tree?.keystones.map((k) => k.name) ?? [];
  return uniq([
    "hit",
    ...feeds.flatMap((x) => (x.rule ? [x.rule] : [])),
    ...(s.way === "minion" || f?.kinds.has("SummonsTotem") ? ["minions"] : []),
    ...(s.crit && s.way !== "minion" ? ["crit"] : []),
    ...(s.ci || s.shield || keys.includes("Chaos Inoculation")
      ? ["es", "stunned"]
      : []),
    ...(s.evades ? ["evasion"] : []),
    ...(s.armoured ? ["armour"] : []),
    ...(f && deals(f) && s.hits.some((h) => h !== "Physical" && h !== "Chaos")
      ? ["resist"]
      : []),
    ...(s.kinds.has("Meta") ? ["trigger"] : []),
    ...(s.kinds.has("Persistent") ? ["spirit"] : []),
    "more",
    "layers",
  ]).slice(0, 8);
}
