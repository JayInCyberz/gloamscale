// What to change when something goes wrong: every support, mod and passive point
// that could help is tried on your whole build, and told with what it does for the
// problem and what it costs you. Asks the damage engine, so it fills in as the
// answers come. No Vue here, so it can be tested alone.
import type {
  EngineOpened,
  EngineSkill,
  EngineVitals,
  VitalTry,
} from "@ipc/engine";
import type { GloamConfig, WornItem } from "./config";
import { type RawMod, wornFit } from "./craft";
import { holdsUp } from "./explain";
import { nameOf, totalOf } from "./full-damage";
import { keeps } from "./support-catch";
import { gemTier } from "./guide";
import { buffFit, coinWay, spiritUnread } from "./buff-fit";
import { FULL, PRISM, roomIn } from "./gem-quality";
import { SUPPORT_SPIRIT } from "./gem-data";
import { spareSpirit } from "./spirit-buffs";
import { SPIRIT_GEMS } from "./spirit-gems";
import { SKILL_ROWS, SUPPORT_ROWS } from "./skill-data";
import { needRes, styleOf } from "./style";
import { CATEGORY, SPIRIT_STEP, type Suggestion, type Want } from "./suggest";
import {
  type About,
  type Heard,
  manaBack,
  manaFor,
  type Measure,
  tidy,
  type Where,
} from "./troubles";
import { linesFor } from "./what-adds";

export interface Row {
  id: string;
  where: Where;
  title: string;
  why?: string;
  /** what it does for the problem: "lasts 23 s → 31 s" */
  effect?: string;
  /** and to the rest: "−4% damage" */
  costs?: string;
  /** how good it is, all in all; undefined for what no number shows */
  worth?: number;
  /** its picture */
  art?: string;
  /** to look up the price of */
  buy?: string;
  /** a trade search for a piece with it */
  find?: Want;
}

export interface Near {
  name: string;
  stats: string[];
  path: number[];
  goal: number;
}
export interface Input {
  cfg: GloamConfig;
  heard: Heard;
  /** undefined while the engine works, or without a build code */
  opened?: EngineOpened;
  skill: EngineSkill | null;
  /** undefined: not yet; null: can't be said */
  vitals: (what: VitalTry) => EngineVitals | null | undefined;
  /** the big points close to your tree that fit the problem */
  near: Near[];
  mods: RawMod[];
  /** every support that adds damage, best first; undefined while it is worked out */
  supports?: string[];
  /** what What to fix has for it, where the engine has put a number on it */
  steps?: Suggestion[];
  /** the skill is not the one your damage comes from, so its own says nothing */
  aside?: boolean;
}
export interface Answer {
  /** what your own numbers say about it */
  now: string[];
  rows: Row[];
  /** still to be worked out */
  waiting: number;
}

export function aboutOf(cfg: GloamConfig, heard: Heard): About {
  const gems = new Set(
    (cfg.character?.skills ?? []).flatMap((s) => [s.name, ...s.supports]),
  );
  return {
    style: styleOf(cfg),
    // nothing known yet: the rolls of somebody who is through the campaign
    level: cfg.character?.level ?? (cfg.level > 1 ? cfg.level : 65),
    res: needRes(cfg),
    gems,
    spirit:
      cfg.character?.stats.SpiritUnreserved == null ? null : spareSpirit(cfg),
    hurt: heard.hurt,
    ailment: heard.ailment,
  };
}

/** The skill the question is about: one you name; for what is spent, the one that
 * spends; else the one your damage comes from */
export function skillFor(
  text: string,
  skills: EngineSkill[],
  cfg: GloamConfig,
  main: EngineSkill | null,
  spends: (s: EngineSkill) => number | undefined,
  /** the one with the most of it, not the strongest: what you wait for */
  most = false,
): EngineSkill | null {
  const said = ` ${tidy(text)} `;
  const strong = [...skills].sort((a, b) => totalOf(b, cfg) - totalOf(a, cfg));
  const named = strong
    .filter((s) =>
      [nameOf(s), s.gem ?? ""].some((n) => n && said.includes(` ${tidy(n)} `)),
    )
    // the skill itself rather than what it sets off
    .sort((a, b) => Number(nameOf(b) === b.gem) - Number(nameOf(a) === a.gem));
  if (named[0]) return named[0];
  const pays = (s: EngineSkill) => (spends(s) ?? 0) > 0;
  if (most) {
    const longest = [...strong].sort(
      (a, b) => (spends(b) ?? 0) - (spends(a) ?? 0),
    )[0];
    if (longest && pays(longest)) return longest;
  }
  if (main && pays(main)) return main;
  return strong.find(pays) ?? main ?? strong[0] ?? null;
}

// ------------------------------------------------------------- mods on gear

const PLACES: Record<string, { says: string; slots: string[] }> = {
  ring: { says: "ring", slots: ["Left ring", "Right ring"] },
  amulet: { says: "amulet", slots: ["Amulet"] },
  belt: { says: "belt", slots: ["Belt"] },
  helmet: { says: "helmet", slots: ["Helmet"] },
  body_armour: { says: "body armour", slots: ["Body armour"] },
  gloves: { says: "gloves", slots: ["Gloves"] },
  boots: { says: "boots", slots: ["Boots"] },
};
const HELD: Record<string, string> = {
  wand: "Wand",
  staff: "Staff",
  focus: "Focus",
  sceptre: "Sceptre",
  quiver: "Quiver",
};
const ARMOUR = ["helmet", "body_armour", "gloves", "boots"];

/** "(35-40)" at the middle of its roll */
const middle = (line: string) =>
  line.replace(/\((-?[\d.]+)-(-?[\d.]+)\)/g, (_, lo: string, hi: string) => {
    const n = (Number(lo) + Number(hi)) / 2;
    return String(lo.includes(".") ? Math.round(n * 10) / 10 : Math.round(n));
  });

export interface Roll {
  line: string;
  /** "ring, amulet" */
  on: string;
  slots: string[];
  side: "p" | "s";
}
/** What you wear that a mod with these tags can be on */
function placesOf(tags: string[], held: string[]) {
  const not = new Set(tags.filter((t) => t[0] === "!").map((t) => t.slice(1)));
  const own = new Set(
    tags.flatMap((t) =>
      t === "armour" || /^(str|dex|int).*_armour$/.test(t) ? ARMOUR : [t],
    ),
  );
  return {
    places: Object.keys(PLACES).filter((t) => own.has(t) && !not.has(t)),
    hands: Object.keys(HELD).filter(
      (t) => own.has(t) && held.includes(HELD[t]),
    ),
  };
}
/** An ordinary roll of a mod at your level, one tier under the best, and where it goes */
export function rollOf(
  mods: RawMod[],
  group: string,
  level: number,
  held: string[],
): Roll | null {
  // a mod of one name can have rows for other kinds of items
  const all = mods
    .filter((m) => m[1] === group && m[2] <= level)
    .map((pick) => ({ pick, ...placesOf(pick[5], held) }))
    .filter((x) => x.places.length || x.hands.length)
    .sort((a, b) => b.pick[2] - a.pick[2]);
  const found = all[1] ?? all[0];
  if (!found) return null;
  const { pick, places, hands } = found;
  return {
    line: pick[4].map(middle).join("\n"),
    on: [...places.map((t) => PLACES[t].says), ...hands].join(", "),
    slots: places.flatMap((t) => PLACES[t].slots),
    side: pick[0] as Roll["side"],
  };
}
const ref = (line: string) => line.replace(/[+-]?\d+(?:\.\d+)?/g, "#").trim();
/** a piece of yours that has room for it */
function roomFor(worn: WornItem[], roll: Roll): string {
  const at = worn.find(
    (w) =>
      roll.slots.includes(w.slot) &&
      !w.corrupted &&
      w.rarity !== "Unique" &&
      (w.open?.[roll.side === "p" ? "prefixes" : "suffixes"] ?? 0) > 0 &&
      !w.mods.some((m) => ref(m.text) === ref(roll.line)),
  );
  return at
    ? `Your ${at.slot.toLowerCase()} ${/s$/.test(at.slot) ? "have" : "has"} an open ${roll.side === "p" ? "prefix" : "suffix"}, so it could be crafted on.`
    : "";
}

/** what a search calls the mods that it can ask for */
const KEYS: Record<string, string> = {
  ManaRegeneration: "manaRegen",
  IncreasedMana: "mana",
  ManaLeechPermyriad: "manaLeech",
  LifeLeechPermyriad: "lifeLeech",
  LifeRegeneration: "lifeRegen",
  IncreasedLife: "life",
  EnergyShield: "es",
  StunThreshold: "stunThreshold",
  IncreasedAccuracy: "accuracy",
  MovementVelocity: "moveSpeed",
  IncreasedAttackSpeed: "attackSpeed",
  IncreasedCastSpeed: "castSpeed",
  CriticalStrikeChance: "critChance",
  BaseSpirit: "spirit",
  FireResistance: "fireRes",
  ColdResistance: "coldRes",
  LightningResistance: "lightRes",
  ChaosResistance: "chaosRes",
};
/** A piece with it, for the slot where yours does least for you */
function searchFor(
  cfg: GloamConfig,
  group: string,
  roll: Roll,
): Want | undefined {
  const key = KEYS[group];
  const n = Number(/\d+(?:\.\d+)?/.exec(roll.line)?.[0]);
  const own = (slot: string) => cfg.worn.find((w) => w.slot === slot);
  const slot = roll.slots
    .filter((s) => own(s)?.rarity !== "Unique")
    .sort((a, b) => (wornFit(cfg, a) ?? 0) - (wornFit(cfg, b) ?? 0))[0];
  if (!key || !n || !slot) return undefined;
  return {
    slot,
    category: CATEGORY[slot],
    must: [{ key, label: ref(roll.line), min: Math.floor(n * 0.8) }],
    any: [],
    anyMin: 0,
  };
}

// -------------------------------------------------------------- the answer

const signed = (n: number) =>
  `${n < 0 ? "−" : "+"}${Math.abs(n * 100) < 9.95 ? Math.round(Math.abs(n) * 1000) / 10 : Math.round(Math.abs(n) * 100)}%`;
/** less than this is no change */
const FELT = 0.01;
const num = (n: number) => Math.round(n).toLocaleString("en-US");
const one = (n: number) => String(Math.round(n * 10) / 10);

/** How much better the number of the problem gets, and what the rest pays for it */
export function judge(
  m: Measure,
  was: EngineVitals,
  v: EngineVitals,
): Pick<Row, "effect" | "costs"> & { worth: number; helps: boolean } {
  const [a, b] = [m.of(was), m.of(v)];
  const scale = m.scale?.(was) ?? Math.abs(a);
  const gain = (b - a) / (scale || 1);
  const rel = (key: "damage" | "pool") =>
    was[key] > 0 ? v[key] / was[key] - 1 : 0;
  const damage = rel("damage");
  const pool = rel("pool");
  const same = m.say(was) === m.say(v);
  // what these two gain is said as a share, like everywhere else in the app
  const asked = (key: "damage" | "pool") =>
    a === was[key] && b === v[key] && a > 0;
  const hit = `${signed(damage)} damage`;
  const live = `${signed(pool)} survival`;
  const more = [
    !asked("damage") && Math.abs(damage) >= 0.005 ? hit : "",
    !asked("pool") && Math.abs(pool) >= 0.005 ? live : "",
  ].filter(Boolean);
  return {
    effect: same
      ? undefined
      : asked("damage")
        ? hit
        : asked("pool")
          ? live
          : `${m.say(was)} → ${m.say(v)}`,
    costs: more.join(", ") || undefined,
    worth:
      Math.min(gain, 2) +
      (damage < 0 ? damage * 2 : damage * 0.3) +
      (pool < 0 ? pool * 2 : pool * 0.3),
    helps: gain >= FELT && !same,
  };
}

/** What your own numbers say before anything is changed */
function sayNow(
  i: Input,
  a: About,
  was: EngineVitals | null | undefined,
): string[] {
  const { trouble } = i.heard;
  const { cfg, skill: s } = i;
  const out: string[] = [];
  const stats = i.opened?.stats;
  if (trouble.id === "mana" && was && s) {
    if (!was.spend)
      return [
        `${nameOf(s)} costs no mana${was.lifeSpend ? ", it costs life" : ""}. Name the skill you use when it runs out, such as “Shroud costs too much mana”.`,
      ];
    const t = manaFor(was);
    const back = [
      was.manaRegen && `${one(was.manaRegen)} from regeneration`,
      was.manaLeech && `${one(was.manaLeech)} from leech`,
      was.manaHit && `${one(was.manaHit)} from hits`,
    ].filter(Boolean);
    out.push(
      `${nameOf(s)} costs ${num(was.cost)} mana a use, so ${one(was.spend)} a second while you keep using it. You get ${one(manaBack(was))} a second back${back.length > 1 ? ` (${back.join(", ")})` : ""}.`,
      t === Infinity
        ? `By these numbers your ${num(was.mana)} mana should not run out on this skill alone. Other skills you press in between, or a map mod that slows recovery, are the likely cause.`
        : `From full, your ${num(was.mana)} mana lasts about ${one(t)} seconds without a pause.`,
      ...(t < Infinity
        ? [
            manaBack(was) < was.spend * 0.7
              ? "The skill's cost is the bigger half of the problem, so making it cheaper does more than a bigger pool."
              : "What you get back nearly covers it, so a little more regeneration or a slightly cheaper skill is enough.",
          ]
        : []),
    );
    return out;
  }
  if (["die", "oneshot", "res"].includes(trouble.id) && stats) {
    // the resistances the rest of the app shows, which can be newer
    const { fire, cold, lightning } = cfg.res;
    out.push(
      ...holdsUp(
        {
          ...stats,
          fire: fire ?? stats.fire,
          cold: cold ?? stats.cold,
          lightning: lightning ?? stats.lightning,
        },
        true,
      ),
    );
    return out;
  }
  if (trouble.id === "spirit" && stats)
    return [
      stats.spiritLeft < 0
        ? `Your buffs ask for ${num(-stats.spiritLeft)} more Spirit than the ${num(stats.spirit)} you have.`
        : `You have ${num(stats.spirit)} Spirit, and ${num(a.spirit ?? stats.spiritLeft)} of it is free.${(a.spirit ?? stats.spiritLeft) >= 30 ? " That is enough for another buff already." : ""}`,
    ];
  if (trouble.id === "attributes" && i.opened?.attributes) {
    const names = { Str: "Strength", Dex: "Dexterity", Int: "Intelligence" };
    const short = Object.entries(i.opened.attributes).filter(
      ([, x]) => x.need > x.have,
    );
    return short.length
      ? short.map(
          ([k, x]) =>
            `You have ${num(x.have)} ${names[k as keyof typeof names]} and need ${num(x.need)}${x.off.length ? `. Switched off: ${x.off.join(", ")}` : ""}.`,
        )
      : ["Nothing you wear or socket is short of an attribute right now."];
  }
  const m = trouble.measure?.(a);
  if (m && was) {
    const about = ["life", "shield", "move", "stun"].includes(trouble.id)
      ? "Now"
      : s
        ? nameOf(s)
        : "Now";
    if (trouble.id === "cooldown" && !was.cooldown)
      return [
        `${about} has no cooldown. Name the skill you wait for, such as “Shroud cooldown is too long”.`,
      ];
    if (trouble.id === "lasts" && !was.lasts)
      return [
        `${about} has no effect that lasts. Name the skill that ends too soon.`,
      ];
    if (trouble.id === "clear" && !was.reach) return [];
    if (trouble.id === "damage" && s)
      return [
        `${about} does ${m.say(was)} ${s.once ? "a use" : "a second"}.`,
        ...(stats && stats.spiritLeft < 0 && !spiritUnread(cfg)
          ? [
              `That counts all your buffs, but they ask for ${num(Math.ceil(-stats.spiritLeft))} more Spirit than you have, so some are off. What to fix says which to leave out.`,
            ]
          : []),
      ];
    out.push(`${about}: ${m.say(was)}.`);
    if (trouble.id === "miss" && m.of(was) >= 95)
      out.push(
        "That is from up close, so accuracy isn't what is missing. Look at how far away you hit from, and whether you are blinded, which takes 20% of your accuracy.",
      );
  }
  return out;
}

export function answerFor(i: Input): Answer {
  const { cfg, heard, skill } = i;
  const { trouble } = heard;
  const a = aboutOf(cfg, heard);
  const rows: Row[] = [];
  let waiting = 0;
  const was = skill ? i.vitals({}) : null;
  if (was === undefined) waiting += 1;
  let m = was ? trouble.measure?.(a) : undefined;
  // a number that isn't there can't get better
  if (was && m) {
    const none =
      (trouble.id === "mana" && !was.spend) ||
      (trouble.id === "cooldown" && !was.cooldown) ||
      (trouble.id === "lasts" && !was.lasts) ||
      (trouble.id === "clear" && !was.reach) ||
      (trouble.id === "shield" && !was.shield);
    if (none) m = undefined;
  }
  const weigh = (v: EngineVitals) =>
    judge(m!, was!, i.aside ? { ...v, damage: was!.damage } : v);
  /** tried on your build; false when it does nothing for the problem */
  const tried = (what: VitalTry) => {
    if (!m || !was) return null;
    const v = i.vitals(what);
    if (v === undefined) {
      waiting += 1;
      return null;
    }
    return v ? weigh(v) : false;
  };
  const add = (
    row: Omit<Row, "worth" | "effect" | "costs">,
    found: ReturnType<typeof judge>,
  ) =>
    rows.push({
      ...row,
      effect: found.effect,
      costs: found.costs,
      worth: found.worth,
    });

  // ---- supports
  const own = skill?.supports ?? [];
  if (skill && m && was) {
    const without = own.map((name) => ({
      name,
      v: i.vitals({ gem: { off: name } }),
    }));
    waiting += without.filter((x) => x.v === undefined).length;
    const known = without.flatMap((x) => (x.v ? [{ ...x, v: x.v }] : []));
    /** the one you would miss least */
    const spare = known
      .filter(
        (x) =>
          // these numbers are against an enemy on full life
          !/^Execute I/.test(x.name) &&
          !keeps(i.cfg, skill.gem ?? nameOf(skill), x.name) &&
          !trouble.supports?.includes(x.name),
      )
      .sort((x, y) => y.v.damage - x.v.damage)[0];
    if (trouble.lighter)
      for (const { name, v } of known) {
        const found = weigh(v);
        if (found.helps)
          add(
            {
              id: `off-${name}`,
              where: "Skills and gems",
              title: `Take ${name} off ${skill.gem ?? nameOf(skill)}`,
              why: "It makes the skill cost more. Put a support there that doesn't.",
              art: name,
            },
            found,
          );
      }
    const wanted = trouble.allSupports
      ? (i.supports ?? [])
      : (trouble.supports ?? []);
    if (trouble.allSupports && !i.supports) waiting += 1;
    for (const name of wanted) {
      const { family, tier } = gemTier(name);
      const old = own.find((n) => gemTier(n).family === family);
      if (old && gemTier(old).tier >= tier) continue;
      const full = own.length >= 2 && !i.aside;
      const off = old ?? (full ? spare?.name : undefined);
      if (!old && full && !off) continue;
      const found = tried({ gem: { on: name, ...(off && { off }) } });
      if (found && found.helps)
        add(
          {
            id: `on-${name}`,
            where: "Skills and gems",
            title: `Put ${name} on ${skill.gem ?? nameOf(skill)}`,
            why: old
              ? `In place of your ${old}.`
              : off
                ? spare!.v.damage > was.damage * 1.005
                  ? `In place of ${off}: taking that out alone is ${signed(spare!.v.damage / was.damage - 1)} damage by these numbers.`
                  : `In place of ${off}, the one you would miss least. In a free socket it costs you nothing.`
                : i.aside && own.length >= 2
                  ? "In a free socket, or in place of a support you can do without."
                  : "In a free socket.",
            art: name,
            buy: name,
          },
          found,
        );
    }
    // the gem itself a few levels lower
    const gem = skill.gem ?? nameOf(skill);
    const level = cfg.character?.skills.find((s) => s.name === gem)?.level ?? 0;
    if (trouble.lighter && level > 4) {
      const to = level - 3;
      const found = tried({ gem: { on: gem, level: to } });
      if (found && found.helps)
        add(
          {
            id: "lower",
            where: "Skills and gems",
            title: `Use ${gem} at level ${to} instead of ${level}`,
            why: "Each level makes it dearer. Cut a second one to try it, and keep yours.",
            art: gem,
          },
          found,
        );
    }
  }
  // nobody to try them on: what they do, in the game's words
  if (!i.opened)
    for (const name of trouble.supports ?? [])
      rows.push({
        id: `on-${name}`,
        where: "Skills and gems",
        title: `${name} on the skill this is about`,
        why: SUPPORT_ROWS.find(([n]) => n === name)?.[1],
        art: name,
        buy: name,
      });
  // ---- quality on your skill gems
  for (const g of roomIn(cfg)) {
    const its = i.opened?.skills.find((s) => s.gem === g.name);
    if (!its) continue;
    const found = tried({
      gem: { group: its.group, on: g.name, quality: FULL },
    });
    if (found && found.helps)
      add(
        {
          id: `quality-${g.name}`,
          where: "Skills and gems",
          title: `20% quality on ${g.name}`,
          why: `${g.adds.join(", ")}. It takes about ${g.prisms} ${PRISM}s.`,
          art: PRISM,
          buy: PRISM,
        },
        found,
      );
  }
  // ---- on a buff that is always on
  const left = i.opened?.stats.spiritLeft;
  /** Spirit you have free; null while that is a guess */
  const free =
    a.spirit ??
    (left != null && left < 1 && !spiritUnread(cfg) ? Math.floor(left) : null);
  if (trouble.onBuff?.length && m) {
    const buff = i.opened?.skills.find(
      (s) =>
        s.gem &&
        SKILL_ROWS[s.gem]?.[0].includes("Persistent") &&
        SKILL_ROWS[s.gem]?.[0].includes("Buff"),
    );
    for (const name of trouble.onBuff) {
      const { family, tier } = gemTier(name);
      if (!buff) break;
      const old = buff.supports.find((n) => gemTier(n).family === family);
      if (old && gemTier(old).tier >= tier) continue;
      // what it takes may be more than you have free
      const takes =
        (SUPPORT_SPIRIT[name] ?? 0) - ((old && SUPPORT_SPIRIT[old]) || 0);
      if (takes > 0 && free != null && takes > free) continue;
      const found = tried({
        gem: { group: buff.group, on: name, ...(old && { off: old }) },
      });
      if (found && found.helps)
        add(
          {
            id: `buff-${name}`,
            where: "Skills and gems",
            title: `Put ${name} on ${buff.gem}`,
            why: `${
              old
                ? `In place of your ${old}.`
                : "It works as long as the buff is on, and your main skill keeps its sockets."
            }${takes > 0 ? ` It takes ${takes} Spirit.` : ""}`,
            art: name,
            buy: name,
          },
          found,
        );
    }
  }
  // ---- buffs for Spirit
  for (const name of trouble.buffs?.(a) ?? []) {
    if (a.gems.has(name) || !SPIRIT_GEMS.has(name)) continue;
    rows.push({
      id: `spirit-${name}`,
      where: "Skills and gems",
      title: `${name}, a buff that takes Spirit`,
      why: `${SKILL_ROWS[name]?.[3] ?? ""}${free == null ? "" : free >= 30 ? ` You have ${free} Spirit free.` : " You have no Spirit free for it now."}`.trim(),
      art: name,
    });
  }

  // ---- a better weapon, a rune in it, a higher gem
  for (const s of trouble.damageMods ? (i.steps ?? []) : []) {
    // added damage on a ring is a row of its own below
    if (!s.more || s.more < 0.005 || (s.want && !/^Set /.test(s.want.slot)))
      continue;
    rows.push({
      id: s.id,
      where: s.id.startsWith("gem-") ? "Skills and gems" : "Gear",
      title: s.title,
      why: s.why,
      effect: `${signed(s.more)} damage`,
      worth: Math.min(s.more, 2) + s.more * 0.3,
      buy: s.buy,
      art: s.buy,
      find: s.want,
    });
  }

  // ---- mods on gear
  const lines: Array<Roll & { note?: string; id: string }> = [
    ...(trouble.mods?.(a) ?? []).flatMap(([group, note]) => {
      const roll = rollOf(i.mods, group, a.level, a.style.held);
      return roll ? [{ ...roll, note, id: group }] : [];
    }),
    ...(trouble.damageMods
      ? linesFor(a.style, skill ? nameOf(skill) : undefined).map((t) => ({
          line: t.line,
          on: t.on,
          slots: [],
          side: "p" as const,
          id: t.line,
        }))
      : []),
  ];
  for (const l of lines) {
    const row = {
      id: `mod-${l.id}`,
      where: "Gear" as const,
      title: `${l.line.replace(/\n/g, ", ")} on your ${l.on.replace(/, ([^,]*)$/, " or $1")}`,
      why:
        [l.note, roomFor(cfg.worn, l)].filter(Boolean).join(" ") || undefined,
      find: searchFor(cfg, l.id, l),
    };
    const found = tried({ line: l.line });
    if (found && found.helps) add(row, found);
    // no number for it, or nothing to count it on
    else if (l.note || !m) {
      if (l.note || !i.opened) rows.push(row);
    }
  }

  // ---- passive points
  const closest = new Map<string, Near>();
  for (const p of i.near) {
    const like = p.name + p.stats.join();
    const old = closest.get(like);
    if (!old || p.path.length < old.path.length) closest.set(like, p);
  }
  for (const p of closest.values()) {
    const row = {
      id: `point-${p.goal}`,
      where: "Passive tree" as const,
      title: `${p.name}, ${p.path.length} point${p.path.length > 1 ? "s" : ""} from your tree`,
      // a long line comes in parts
      why: p.stats.join(", ").replace(/(:),? |, (?=[a-z])/g, "$1 "),
    };
    if (m) {
      const found = tried({
        points: { on: p.path.map((id): [number, number] => [id, 0]) },
      });
      if (found && found.helps)
        add(row, { ...found, worth: found.worth / Math.sqrt(p.path.length) });
    } else if (!waiting) rows.push(row);
  }

  if (trouble.id === "spirit" && i.opened) {
    // this one costs nothing, so it goes first
    const free = i.steps?.find((s) => s.id === SPIRIT_STEP);
    if (free)
      rows.push({
        id: free.id,
        where: "Skills and gems",
        title: free.title,
        why: free.because,
        effect: "the rest fits, for free",
        worth: 2,
      });
    const fit = buffFit(cfg);
    const coin = fit && coinWay(cfg, fit);
    if (fit && coin)
      rows.push({
        id: "coin",
        where: "Gear",
        title: coin.title,
        why: coin.why,
        effect: "all your buffs fit",
        worth: 1,
      });
  }
  for (const [n, t] of trouble.tips(a).entries())
    rows.push({ id: `tip-${n}`, where: t.where, title: t.text, why: t.why });

  const seen = new Set<string>();
  return {
    now: sayNow(i, a, was),
    rows: rows
      .filter((r) => !seen.has(r.id + r.title) && seen.add(r.id + r.title))
      .sort((x, y) => (y.worth ?? -1) - (x.worth ?? -1)),
    waiting,
  };
}

/** The best of each kind, for the top of the page */
export function firstOf(rows: Row[], most = 3): Row[] {
  const out: Row[] = [];
  for (const r of rows) {
    if (r.worth == null || r.worth < 0.03) continue;
    if (out.some((o) => o.where === r.where)) continue;
    out.push(r);
  }
  // one kind alone has more than one good answer
  for (const r of rows)
    if (out.length < most && (r.worth ?? 0) >= 0.03 && !out.includes(r))
      out.push(r);
  return out.slice(0, most).sort((a, b) => b.worth! - a.worth!);
}
