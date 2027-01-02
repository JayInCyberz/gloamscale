// What a piece brings in damage and in survival, and what that costs per exalted.
// Estimates to compare pieces with, not what the game would show:
// - survival is how much raw damage it takes to kill you: life and energy shield
//   over the share your resistances let through, for equal parts physical, fire,
//   cold, lightning and chaos. Chaos takes energy shield twice as fast. The engine
//   counts armour, evasion, block and a piece's base defences too. Until it answers,
//   or without a build code, they are left out on both sides.
// - damage is that of your whole build when Path of Building's engine can work it
//   out (full-damage.ts). Otherwise it is your weapon hits (damage.ts) with the flat
//   damage, attack speed, crit and melee levels of the piece in place of the old.
import {
  ALL_SKILLS,
  SKILL_SPEED,
  Element,
  ELEMENTS,
  RES_CAP,
  ScoredMod,
  WornItem,
} from "./config";
import type { EngineChange } from "@ipc/engine";
import { givesOf } from "./build";
import {
  armourTakes,
  type Bulk,
  bulkAfter,
  bulkIn,
  bulkOf,
  evadeChance,
} from "./bulk";
import { spellPower } from "./spell-damage";
import type { Full } from "./full-damage";
import type { PlayStyle } from "./style";
import {
  CritFrom,
  critNow,
  PER_LEVEL,
  restFactor,
  stepsOf,
  wornDamage,
  yours,
} from "./damage";

export interface Gain {
  /** 0.05 = 5% more; null when it can't be worked out */
  damage: number | null;
  survival: number | null;
  /** worked out with more guessing, for spells */
  rough?: boolean;
  /** the damage is that of your whole build, from full-damage.ts */
  whole?: boolean;
}

type Res = Partial<Record<Element, number | null>>;
export interface Me {
  res: Res;
  worn: WornItem[];
  level?: number;
  stats?: Record<string, number>;
  /** how you play; left out, everything is an attack */
  style?: PlayStyle;
  /** your whole build with other pieces on, see full-damage.ts */
  full?: Full;
  /** the same for what it takes to kill you */
  guard?: Full;
}
/** the levels that your attacks get */
export const levelKey = (s?: PlayStyle) =>
  s && !s.eclipse && !s.melee ? "projLevel" : "meleeLevel";

/** mods that count the same wherever they are */
const ES = /to maximum Energy Shield$/i;
/** crits of spells do nothing for the weapon hits counted here */
const FOR_SPELLS = /Critical (Hit Chance for Spells|Spell Damage Bonus)/;
export const sum = (mods: ScoredMod[], key: string) =>
  mods.reduce(
    (a, m) =>
      (m.key === key && !FOR_SPELLS.test(m.text)) ||
      (/^(melee|proj)Level$/.test(key) && ALL_SKILLS.test(m.text)) ||
      (key === "castSpeed" && SKILL_SPEED.test(m.text))
        ? a + m.value
        : a,
    0,
  );
export const resIn = (mods: ScoredMod[], el: Element) =>
  mods.reduce((a, m) => (m.els.includes(el) ? a + m.value : a), 0);

/** Eshtera's Path and its like: more with every piece that has such a mod */
const PER_PIECE =
  /(\w+) and (\w+) Resistances per Equipped Item with an? (\w+) Resistance Modifier/i;
export const perPiece = (mods: ScoredMod[]) =>
  mods.flatMap((m) => {
    const of = PER_PIECE.exec(m.text)?.map((w) => w.toLowerCase() as Element);
    return of ? [{ mod: m, els: [of[1], of[2]], per: of[3] }] : [];
  });
/** How many of these have a mod with it; what a rune gives is no mod */
export const withRes = (pieces: ScoredMod[][], el: Element) =>
  pieces.filter((mods) =>
    [...mods, ...perPiece(mods)].some((m) => m.els.includes(el)),
  ).length;
/** Those mods as what they come to next to everything else you wear */
export function settled(mods: ScoredMod[], around: ScoredMod[][]) {
  const grow = perPiece(mods);
  return grow.length
    ? mods.map((m) => {
        const g = grow.find((x) => x.mod === m);
        const n = g && withRes([...around, mods], g.per);
        return g ? { ...m, els: g.els, value: m.value * n! } : m;
      })
    : mods;
}
/** the pieces that count next to the one in `slot`: the second set is put away */
export const besides = (worn: WornItem[], slot?: string) =>
  worn.flatMap((w) =>
    w.slot === slot ||
    (w.slot.startsWith("Set II ") && !slot?.startsWith("Set II "))
      ? []
      : [w.mods],
  );
/** "You have no Lightning Resistance" */
const NO_RES = /^You have no (\w+) Resistances?$/i;
/** What your resistances change by with these pieces on for those */
export function resChange(
  me: Me,
  gone: string[],
  come: Array<{ slot: string; mods: ScoredMod[] }>,
): Record<Element, number> {
  const after = [
    ...me.worn.filter((w) => !gone.includes(w.slot)),
    ...come,
  ] as WornItem[];
  const all = (worn: WornItem[], el: Element) =>
    worn.reduce(
      (a, w) => a + resIn(settled(w.mods, besides(worn, w.slot)), el),
      0,
    );
  const none = come.flatMap((p) =>
    p.mods.flatMap((m) => NO_RES.exec(m.text)?.[1].toLowerCase() ?? []),
  );
  return Object.fromEntries(
    ELEMENTS.map((el) => {
      const off =
        none.includes(el) || (none.includes("elemental") && el !== "chaos");
      return [el, off ? -(me.res[el] ?? 0) : all(after, el) - all(me.worn, el)];
    }),
  ) as Record<Element, number>;
}
export const esIn = (mods: ScoredMod[]) =>
  mods.reduce((a, m) => (ES.test(m.text) ? a + m.value : a), 0);
/** 1 strength is 2 life */
export const lifeIn = (mods: ScoredMod[]) =>
  sum(mods, "life") + 2 * givesOf(mods, "str");

/**
 * Raw damage it takes to kill you, equal parts of the five kinds. `off`: the
 * share of physical hits that armour takes, and of all hits that miss.
 */
export function toKill(
  life: number,
  es: number,
  res: Res,
  off: { phys?: number; miss?: number } = {},
): number {
  const lets = (el: Element) => 1 - Math.min(RES_CAP, res[el] ?? 0) / 100;
  const pool = life + es;
  // one life means Chaos Inoculation, and that can't be hurt by chaos
  const immune = life <= 1 && es > 0;
  let taken = (1 - (off.phys ?? 0)) / pool;
  for (const el of ELEMENTS) {
    if (immune && el === "chaos") continue;
    taken += lets(el) / (el === "chaos" ? life + es / 2 : pool);
  }
  return 5 / taken / (1 - (off.miss ?? 0));
}

type Swapped = ReturnType<typeof bulkAfter>;
/** Your sums with the piece in `slot` swapped, known once its text is */
export function bulkSwap(
  me: Me,
  gone: WornItem[],
  come: Array<{ text?: string; mods: ScoredMod[] }>,
): Swapped | undefined {
  const armour = (w: WornItem) => BULKY.test(w.slot);
  const bare = (text?: string) =>
    !text || !Object.values(bulkOf(text)).some(Boolean);
  // a piece of armour whose numbers aren't known would look like none at all
  if (gone.some((w) => armour(w) && bare(w.text))) return undefined;
  if (gone.some(armour) && come.some((p) => bare(p.text))) return undefined;
  const of = (p: { text?: string; mods: ScoredMod[] }) =>
    bulkIn(p.text, p.mods, esIn);
  return bulkAfter(me.stats, me.worn.map(of), gone.map(of), come.map(of));
}
const BULKY = /^(Helmet|Body armour|Gloves|Boots|.* off hand)$/;

/** More survival with these resistances, life and shield added; 0.1 = 10% */
export function survivalOf(
  me: Me,
  add: { res: Res; life?: number; es?: number; bulk?: Swapped },
): number | null {
  // one unknown resistance would skew all of it
  if (ELEMENTS.some((el) => me.res[el] == null)) return null;
  const life = me.stats?.Life;
  const es = me.stats?.EnergyShield ?? 0;
  const after = Object.fromEntries(
    ELEMENTS.map((el) => [el, me.res[el]! + (add.res[el] ?? 0)]),
  );
  // without your life only the resistances can be compared
  const level = me.level ?? 84;
  const off = (b?: Bulk) =>
    b && {
      phys: armourTakes(b.armour, level),
      miss: evadeChance(b.evasion, level),
    };
  const { from, to } = add.bulk ?? {};
  const now = toKill(life ?? 1, life ? es : 0, me.res, off(from));
  const then = life
    ? toKill(
        // Chaos Inoculation keeps you at one life whatever a piece adds
        life <= 1 && es > 0 ? life : Math.max(1, life + (add.life ?? 0)),
        Math.max(
          0,
          es + (to && from ? to.shield - from.shield : (add.es ?? 0)),
        ),
        after,
        off(to),
      )
    : toKill(1, 0, after, off(to));
  return then / now - 1;
}

const FLAT = ["flatPhys", "flatLight", "flatFire", "flatCold"];
/** it has no score of its own, and hits like the others */
const FLAT_CHAOS = /^Adds \S+ to \S+ Chaos damage( to Attacks)?$/i;
export const flatIn = (mods: ScoredMod[]) =>
  FLAT.reduce((a, key) => a + sum(mods, key), 0) +
  mods.reduce((a, m) => (FLAT_CHAOS.test(m.text) ? a + m.value : a), 0);

/** without "with Bows" when you hold none, and the like */
export const yourMods = (me: Me, mods: ScoredMod[]) =>
  yours(
    mods,
    me.worn.filter((w) => w.slot.startsWith("Set I ")).map((w) => w.category),
    !me.style?.known || me.style.melee || me.style.kinds.has("Melee"),
  );

/** More damage from a ring, gloves or anything else that is not the weapon */
function damageAround(me: Me, next: ScoredMod[], old: ScoredMod[]) {
  const held = me.worn.flatMap((w) => {
    const d = w.slot.startsWith("Set I ") ? wornDamage(w) : null;
    return d?.aps
      ? [{ d, dagger: /Dagger/i.test(w.category ?? "Dagger") }]
      : [];
  });
  if (!held.length) return null;
  const around = me.worn.flatMap((w) =>
    /^Set /.test(w.slot) || w.damage ? [] : [w.mods],
  );
  const all = (f: (mods: ScoredMod[]) => number) =>
    around.reduce((a, mods) => a + f(mods), 0);
  const change = (f: (mods: ScoredMod[]) => number) => f(next) - f(old);
  const key = (k: string) => (mods: ScoredMod[]) => sum(mods, k);

  const crit = critNow(me.stats, me.worn);
  const flat = all(flatIn);
  const speed = 1 + all(key("attackSpeed")) / 100;
  // "increased" from everywhere adds up, so more of it goes on top of the total
  const crits: CritFrom = {
    ...crit,
    scale: Math.max(0, crit.scale + change(key("critChance")) / 100),
    boost: Math.max(0, crit.boost + change(key("critDamage")) / 100),
  };
  let now = 0;
  let then = 0;
  for (const { d } of held) {
    const a = stepsOf(d, crit);
    const b = stepsOf(d, crits);
    now += (a.hit + flat) * a.crits;
    then += (b.hit + flat + change(flatIn)) * b.crits;
  }
  if (!now) return null;
  const level = held[0].dagger ? PER_LEVEL.dagger : PER_LEVEL.other;
  const rest = (mods: ScoredMod[]) =>
    restFactor(
      held.map((h) => h.d),
      yourMods(me, mods),
      me.level,
    );
  const mods = around.flat();
  const kept = mods.filter((m) => !old.includes(m));
  return (
    (then / now) *
      (rest([...kept, ...next]) / rest(mods)) *
      ((speed + change(key("attackSpeed")) / 100) / speed) *
      (1 + level) ** change(key(levelKey(me.style))) -
    1
  );
}

/**
 * `weapon`: how much more it deals, already worked out by compareWeapons.
 * `text`: the item as copied, for the whole build.
 */
export function gainOf(
  me: Me,
  slot: string,
  mods: ScoredMod[],
  weapon: number | null = null,
  text?: string,
): Gain {
  const old = me.worn.find((w) => w.slot === slot)?.mods ?? [];
  const inHand = /^Set /.test(slot);
  const way = me.style?.known ? me.style.way : "attack";
  const spell = () => {
    if (slot.startsWith("Set II ")) return null;
    const now = me.worn.filter((w) => !w.slot.startsWith("Set II "));
    const then = [...now.filter((w) => w.slot !== slot), { mods }];
    return (
      spellPower(then, me.style!, me.stats) /
        spellPower(now, me.style!, me.stats) -
      1
    );
  };
  const whole = text ? me.full?.([{ slot, text }]) : undefined;
  const guess = () =>
    // without the whole build nothing is known of your minions' damage
    way === "minion"
      ? null
      : way === "spell"
        ? spell()
        : inHand
          ? weapon
          : damageAround(me, mods, old);
  return {
    damage: whole ?? guess(),
    ...(whole != null ? { whole: true } : way === "spell" && { rough: true }),
    survival:
      (text
        ? me.guard?.([{ slot, text, runes: takesRunes(text) }])
        : undefined) ??
      survivalOf(me, {
        res: resChange(me, [slot], [{ slot, mods }]),
        life: lifeIn(mods) - lifeIn(old),
        es: esIn(mods) - esIn(old),
        bulk: text
          ? bulkSwap(
              me,
              me.worn.filter((w) => w.slot === slot),
              [{ text, mods }],
            )
          : undefined,
      }),
  };
}

/**
 * A find with empty sockets gets the runes your piece has: they cost little, and
 * without them every find would look worse than it is.
 */
export const takesRunes = (text: string) =>
  !/\(rune\)/.test(text) &&
  (/^Sockets:/m.test(text) || !/^Corrupted\s*$/m.test(text));

/** What it takes from you, which only the whole build can weigh. Resistances it
 * takes are counted, so those can stay. */
const TAKES =
  /\b(reduced|less|cannot|can't|no|lose|sacrifice|instead|only|slower)\b|^Take |^-\d|^You (are|have)/i;
const COUNTED =
  /^-\S+% to (?!.*Maximum)[\w ]+ Resistances?$|^You can only Socket/i;
export const hasCatch = (lines: string[]) =>
  lines.some((l) => TAKES.test(l) && !COUNTED.test(l));

/** Damage and survival count the same */
export const both = (g: Gain) => (g.damage ?? 0) + (g.survival ?? 0);

/** What the money buys: percent per exalted, or per divine once it costs one */
export function perCoin(gain: number, ex: number, divine: number | null) {
  const inDivine = divine != null && ex >= divine;
  // an offer for next to nothing isn't endlessly good
  const each = Math.max(ex, 0.5) / (inDivine ? divine : 1);
  return { each: gain / each, coin: inDivine ? "divine" : "exalted" };
}

/** Of several things for one place, best first: the most you get before a coin
 * buys less than half of what it buys with the best deal among them */
export function pickOne<T extends { gain: Gain; ex: number }>(
  list: T[],
): T | undefined {
  const rate = (t: T) => both(t.gain) / Math.max(t.ex, 0.5);
  const top = Math.max(...list.map(rate));
  return list.find((t) => rate(t) >= top / 2);
}

export interface Bid {
  id: string;
  slot: string;
  name: string;
  price: string;
  ex: number;
  gain: Gain;
  link?: string;
  /** the mods, or what to do with it */
  about: string;
  /** the item, where `name` says more than that: "4 × Flesh Catalyst" */
  item?: string;
  /** made, not bought: the base to start on */
  craft?: string;
  /** how the damage engine puts it on */
  put?: EngineChange;
  /** how many of it there is room for, each in a socket of its own */
  copies?: number;
  /** the slot it changes, where `slot` says more than that */
  on?: string;
  /** what it would switch off for want of an attribute */
  lack?: string;
}

/**
 * Best for the money first. One per slot, the two rings apart, and nothing that
 * makes you clearly weaker on one side. What would switch something off goes last.
 */
export function rankBids(bids: Bid[], most = 6): Bid[] {
  const good = bids.filter(
    (b) =>
      both(b.gain) >= 0.01 &&
      (b.gain.damage ?? 0) > -0.05 &&
      (b.gain.survival ?? 0) > -0.05,
  );
  const rate = (b: Bid) => both(b.gain) / Math.max(b.ex, 0.5);
  const slots = new Set<string>();
  const used = new Set<string>();
  return good
    .sort(
      (a, b) =>
        Number(Boolean(a.lack)) - Number(Boolean(b.lack)) || rate(b) - rate(a),
    )
    .filter((b) => {
      if (slots.has(b.slot) || used.has(b.id)) return false;
      slots.add(b.slot);
      used.add(b.id);
      return true;
    })
    .slice(0, most);
}

/** The crafts worth starting, best for the money first: clearly stronger, and not
 * clearly weaker on one side */
export const rankCrafts = <T extends { gain: Gain; ex: number }>(list: T[]) =>
  list
    .filter(
      ({ gain }) =>
        both(gain) >= 0.02 &&
        (gain.damage ?? 0) > -0.05 &&
        (gain.survival ?? 0) > -0.05,
    )
    .sort(
      (a, b) =>
        both(b.gain) / Math.max(b.ex, 0.5) - both(a.gain) / Math.max(a.ex, 0.5),
    );

export const signed = (x: number) => {
  // "+22538%" says nothing to anyone: eleven times as much and up is said as "×226"
  if (x >= 9.995) return `×${Math.round(1 + x).toLocaleString("en-US")}`;
  const n =
    Math.abs(x) < 0.0995 ? Math.round(x * 1000) / 10 : Math.round(x * 100);
  return `${n > 0 ? "+" : n < 0 ? "−" : ""}${Math.abs(n)}%`;
};
/** sold by the piece, so its price follows the market: "Gloves rune" */
export const byThePiece = (slot: string) => / (rune|gem)$/.test(slot);
/** "+4% damage, +7% survival" */
export function sayGain(g: Gain): string {
  const parts = [
    g.damage != null && Math.abs(g.damage) >= 0.0005
      ? `${g.rough ? "roughly " : ""}${signed(g.damage)} damage`
      : "",
    g.survival != null && Math.abs(g.survival) >= 0.0005
      ? `${signed(g.survival)} survival`
      : "",
  ].filter(Boolean);
  return parts.join(", ") || "no change in damage or survival";
}
/** "2.4% per exalted" */
export function sayRate(g: Gain, ex: number, divine: number | null): string {
  const { each, coin } = perCoin(both(g) * 100, ex, divine);
  if (each > 0 && each < 0.05) return `under 0.1% per ${coin}`;
  return `${each >= 10 ? Math.round(each) : Math.round(each * 10) / 10}% per ${coin}`;
}
