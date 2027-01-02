// What to fix first on an imported character. Rules of thumb; prices only pick
// the runes.
import { beltSteps } from "./belt";
import { uncutFor } from "./spirit-gems";
import { ItemCategory } from "@/parser/meta";
import {
  isPair,
  Element,
  ELEMENTS,
  GloamConfig,
  CHAOS_GOAL,
  RES_CAP,
  ScoredMod,
  WornItem,
} from "./config";
import { statsNow } from "./char-sheet";
import {
  factsOf,
  mySkills,
  type PlayStyle,
  styleOf,
  wrongWeapon,
  needRes,
} from "./style";
import { kindFor, roleOf, sayKindOf, wishFor } from "./weapons";
import { runesFor, wornDamage } from "./damage";
import type { EngineAttribute } from "@ipc/engine";
import {
  ATTR_RUNES,
  CAST_RUNES,
  HIT_RUNES,
  IRON_PCT,
  IRON_SPELL,
  pickRune,
  type PriceOf,
  SOCKET_ORB,
  resRune,
  type RuneShop,
} from "./runes";
import type { FairWeapon } from "./fair-weapon";
import { esIn, lifeIn, signed } from "./gains";
import { emptyCoins } from "./coin-slots";
import {
  attrsShort,
  fitOf,
  forYou,
  resOf,
  RES_KEY,
  RES_TOP,
  STAT_LABELS,
  type Attr,
  givesOf as attrsIn,
} from "./build";
import { GEM_ATTRS } from "./gem-data";
import { oneMore } from "./one-more";
import { FLUX_NAMES, fluxOf, fluxOn } from "./flux";
import { roughly } from "./craft";
import { aOrAn } from "./words";
import { eclipseGains, LONGER, sayLevels } from "./gem-levels";
import { skippedIn, spiritOf } from "./skipped";

export { CHAOS_GOAL };
export const goalOf = (el: Element) => (el === "chaos" ? CHAOS_GOAL : RES_CAP);

export interface WantedStat {
  key: string;
  label: string;
  min: number;
}
/** a trade search: everything in `must`, and at least `anyMin` of `any` */
export interface Want {
  slot: string;
  category: ItemCategory;
  must: WantedStat[];
  any: WantedStat[];
  anyMin: number;
  /** a second list to match, for the gear plan */
  also?: { min: number; any: WantedStat[] };
  /** only on this base: "Crescent Dagger" */
  base?: string;
}
/** What a step costs in all, null while the price isn't known */
export function costOf(
  s: Pick<Suggestion, "buy" | "count" | "also">,
  priceOf: (name: string) => number | null | undefined,
): number | null {
  const each = s.buy ? priceOf(s.buy) : null;
  return each
    ? each * (s.count ?? 1) + ((s.also && priceOf(s.also)) || 0)
    : null;
}
export interface Suggestion {
  id: string;
  group: "cheap" | "gear" | "skill";
  title: string;
  why: string;
  /** why it helps, and why this way and not another */
  because: string;
  gains: Array<{ el: Element; from: number; to: number }>;
  want?: Want;
  /** things to look up a price for: "Glacial Rune" */
  buy?: string;
  /** how many of it; missing means one */
  count?: number;
  /** one more thing it takes, such as the orb for a new socket */
  also?: string;
  /** the page that says which one, or where */
  on?: "tree" | "gems" | "xp";
  /** the piece you wear in this slot has the answer on its Item page */
  look?: string;
  /** 0.1 = 10% more damage, when the engine worked it out */
  more?: number;
  /** the base alone is an upgrade, so one without mods will do for now */
  plain?: boolean;
  /** life and energy shield a new piece brings over the old one */
  brings?: { life: number; es: number };
}

/** the step that only takes something out, so there is nothing to buy */
export const SPIRIT_STEP = "spirit-fit";
export const SKIPPED_STEP = "campaign-skipped";
/** steps without a trip to the market */
export const isFree = (s: { id: string }) =>
  s.id === SPIRIT_STEP || s.id === SKIPPED_STEP;
export const CATEGORY: Record<string, ItemCategory> = {
  "Helmet": ItemCategory.Helmet,
  "Body armour": ItemCategory.BodyArmour,
  "Gloves": ItemCategory.Gloves,
  "Boots": ItemCategory.Boots,
  "Amulet": ItemCategory.Amulet,
  "Belt": ItemCategory.Belt,
  "Left ring": ItemCategory.Ring,
  "Right ring": ItemCategory.Ring,
};
export const HANDS = ["Set I main hand", "Set I off hand"];
const isHand = (slot: string) => HANDS.includes(slot);
/** a hand is about damage, unless it holds a focus or a shield */
const forDamage = (slot: string, category: string) =>
  isHand(slot) && roleOf(category) !== "guard";
/** What goes in a slot: in a hand it depends on you. null = nothing to say. */
export const categoryOf = (slot: string, cfg: GloamConfig) =>
  CATEGORY[slot] ??
  (isHand(slot)
    ? kindFor(slot, new Map(cfg.worn.map((w) => [w.slot, w])), styleOf(cfg))
    : null);
const ARMOUR = ["Helmet", "Body armour", "Gloves", "Boots"];
/** what everybody wears; an off hand can be empty on purpose */
const SLOTS = [HANDS[0], ...Object.keys(CATEGORY)];
/** Slots nothing is known of. With an import a slot that isn't there is empty;
 * without one its piece was only never saved. */
export const unseenSlots = (cfg: GloamConfig) =>
  cfg.character && cfg.character.made == null
    ? []
    : SLOTS.filter((slot) => !cfg.worn.some((w) => w.slot === slot));

/** character level each gem level asks for, the same for every skill gem in 1.0 */
const GEM_REQ = [
  0, 3, 6, 10, 14, 18, 22, 26, 31, 36, 41, 46, 52, 58, 64, 66, 72, 78, 84, 90,
];
/** the character level a gem of this level asks for */
export const needsLevel = (gem: number) => GEM_REQ[gem - 1] ?? 100;
export const maxGemLevel = (level: number) =>
  GEM_REQ.filter((req) => req <= level).length;

/** the campaign's quests that give passive points are done by these levels,
 * the way Path of Building counts them */
const QUEST_POINTS: Array<[number, number]> = [
  [65, 24],
  [61, 20],
  [54, 16],
  [46, 12],
  [33, 8],
  [16, 4],
];
/** the passive points a character of this level has, from levels and quests */
export const questPoints = (level: number) =>
  QUEST_POINTS.find(([at]) => level >= at)?.[1] ?? 0;
export const pointsAt = (level: number) =>
  Math.max(0, Math.floor(level) - 1) + questPoints(level);

/** the Strength, Dexterity and Intelligence a skill gem of this level asks
 * for, the way Path of Building works it out */
export function gemAttrs(
  skill: string,
  gemLevel: number,
): { str: number; dex: number; int: number } {
  const w = GEM_ATTRS[skill] ?? [0, 0, 0];
  const at = needsLevel(Math.min(Math.max(1, Math.floor(gemLevel)), 20));
  const one = (multi: number) => {
    if (!multi) return 0;
    const req = Math.round((5 + (at - 3) * 1.7) * (multi / 100) ** 0.9) + 4;
    return req < 8 ? 0 : req;
  };
  return { str: one(w[0]), dex: one(w[1]), int: one(w[2]) };
}

/** what a gem at a new level asks of your attributes, in a sentence */
export function gemAsks(
  skill: string,
  gemLevel: number,
  stats: Record<string, number>,
): string {
  const req = gemAttrs(skill, gemLevel);
  const names = [
    ["str", "Strength"],
    ["dex", "Dexterity"],
    ["int", "Intelligence"],
  ] as const;
  const asks = names.filter(([k]) => req[k] > 0);
  if (!asks.length) return "";
  const needs = listed(asks.map(([k, n]) => `${req[k]} ${n}`));
  // a character read before its attributes were kept
  if (!("Dex" in stats)) return `At level ${gemLevel} it needs ${needs}.`;
  const lack = attrsShort(req, stats);
  return lack.length
    ? `At level ${gemLevel} it needs ${needs}, and you have ${listed(lack.map((l) => String(l.have)))}, so ${listed(lack.map((l) => `${l.more} more ${l.name}`))} first.`
    : `At level ${gemLevel} it needs ${needs}, which you have.`;
}

/** the highest level of a skill gem that your attributes carry, 0 for none; `top`
 * when they aren't known */
export function gemReach(
  skill: string,
  top: number,
  stats: Record<string, number>,
): number {
  if (!("Dex" in stats)) return top;
  let n = top;
  while (n > 0 && attrsShort(gemAttrs(skill, n), stats).length) n -= 1;
  return n;
}

/**
 * The level to buy: the highest you can use that your budget covers, else the
 * one that costs least. The top level can cost a thousand times the one below.
 */
export function levelToBuy(
  now: number,
  level: number,
  budget: number,
  priceOf: PriceOf,
  /** the skill it is for: some are cut from Spirit gems */
  skill = "",
  /** your attributes; a level they don't carry would be switched off */
  stats: Record<string, number> = {},
) {
  const most = maxGemLevel(level);
  if (most <= now) return null;
  const reach = gemReach(skill, most, stats);
  // when not even the next level works, the attributes come first
  const can = reach > now ? reach : most;
  /** your level would allow more than your attributes do */
  const held = can < most && { held: most };
  let least: { n: number; ex: number } | undefined;
  for (let n = can; n > now; n--) {
    const ex = priceOf(uncutFor(skill, n));
    if (ex == null) continue;
    if (ex <= budget) return { n, ex, can, ...held };
    if (!least || ex < least.ex) least = { n, ex };
  }
  return { ...(least ?? { n: can, ex: null }), can, ...held };
}

/** Rolls a cheap piece can be expected to have at this level */
export function cheapRolls(level: number) {
  if (level < 40) return { ele: 12, chaos: 6, life: 30, speed: 15 };
  if (level < 60) return { ele: 20, chaos: 9, life: 50, speed: 20 };
  return { ele: 25, chaos: 12, life: 60, speed: 25 };
}

const mod = (key: string, value: number, quality: number): ScoredMod => ({
  text: "",
  key,
  els: ELEMENTS.filter((el) => RES_KEY[el] === key),
  value,
  quality,
  demand: 0,
});

/** campaign bonuses that are still there to fetch */
function skippedStep(cfg: GloamConfig): Suggestion[] {
  const found = skippedIn(cfg);
  if (!found.length) return [];
  const spots = found.flatMap((s) => s.of);
  return [
    {
      id: SKIPPED_STEP,
      group: "cheap",
      gains: [],
      on: "xp",
      title: `Look for the ${listed(
        found.map(({ of: [c] }) =>
          spiritOf(c) ? "Spirit" : c.gives.replace(/^\+\d+% /, ""),
        ),
      )} you may have skipped in the campaign`,
      why: `${found.map((s) => s.why).join(" ")} Look at ${listed(
        spots.map((c) => `${c.where} (act ${c.act}, ${c.gives})`),
      )}.`,
      because:
        "It is free and stays for good, and monsters there are no danger to you. Under XP and campaign you can tick off what you have. If you changed gear since you read your panel, or read it in a map, read it again in your hideout first.",
    },
  ];
}

/** resistance you lose with a piece, its runes too */
const given = (item: WornItem | undefined, el: Element) =>
  item ? resOf(item.mods, el) + (item.runes?.[el] ?? 0) : 0;

type Res = Partial<Record<Element, number>>;

/** "Set I off hand" reads better as "off hand (set I)" inside a sentence */
export const inText = (slot: string) => {
  const m = /^Set (I+) (.+)$/.exec(slot);
  return m ? `${m[2]} (set ${m[1]})` : slot.toLowerCase();
};

const BIG_GEM = 0.15;
const capital = (s: string) => s[0].toUpperCase() + s.slice(1);
const NONE: PriceOf = () => null;
/** "Put 2 Greater Storm Runes in your helmet" */
const putIn = (name: string, n: number, slot: string) => {
  const what =
    n > 1
      ? `${n} ${/ of /.test(name) ? name.replace(/^(.*?) of /, "$1s of ") : `${name}s`}`
      : `${/^[AEIOU]/.test(name) ? "an" : "a"} ${name}`;
  return `Put ${what} in your ${inText(slot)}`;
};
const isHit = (skill: string) => factsOf(skill)?.kinds.has("Hit") ?? false;
/** `priceOf` in exalted, so that runes fit the budget */
export function suggest(
  cfg: GloamConfig,
  priceOf?: PriceOf,
  /** your attributes by the engine; else those the import came with */
  now?: Attributes,
  /** the engine's word on runes and gem levels */
  adds?: Adds,
): Suggestion[] {
  // a rune is wasted on a piece that is about to be replaced
  const replaced = gearSlots(plan(cfg, null, priceOf, now, adds));
  return plan(cfg, replaced, priceOf, now, adds);
}
const gearSlots = (steps: Suggestion[]) =>
  new Set(steps.flatMap((s) => (s.want ? [s.want.slot] : [])));

/** `replaced`: slots that will get a new piece; null means runes are not placed yet */
function plan(
  cfg: GloamConfig,
  replaced: Set<string> | null,
  priceOf?: PriceOf,
  now?: Attributes,
  adds?: Adds,
): Suggestion[] {
  const out: Suggestion[] = [];
  const style = styleOf(cfg);
  const { character } = cfg;
  const level = character
    ? Math.max(character.level, cfg.level)
    : cfg.level > 1
      ? cfg.level
      : 70;
  const worn = new Map(cfg.worn.map((w) => [w.slot, w]));
  const res: Res = {};
  for (const el of ELEMENTS) {
    const now = needRes(cfg)[el];
    if (now != null) res[el] = now;
  }
  const gap = (el: Element) =>
    res[el] == null ? 0 : Math.max(0, goalOf(el) - res[el]!);
  const needs = () => resNeeds(cfg, res);

  const unseen = new Set(unseenSlots(cfg));

  // 1. requirements that switch gear or gems off
  /** the attribute the piece for an empty slot is to bring */
  const asks = new Map<string, WantedStat>();
  out.push(
    ...attributeSteps(
      cfg,
      { level, budget: cfg.budgetEx || 1, priceOf },
      asks,
      now,
    ),
  );

  out.push(...skippedStep(cfg));

  // buffs that can't all be on, which costs nothing to put right
  const tip = adds?.spirit;
  if (tip)
    out.push({
      id: SPIRIT_STEP,
      group: "cheap",
      title: `Leave out ${listed(tip.out)}`,
      why: `Your buffs ask for ${tip.over} more Spirit than the ${tip.spirit} you have. ${
        tip.supports
          ? `Without ${tip.out.length > 1 ? "these supports" : "this support"} every buff fits.`
          : "Without this the others fit."
      } Gems and jewels shows the other ways.`,
      because: `A buff that Spirit can't pay for does nothing at all. ${tip.says}`,
      gains: [],
      on: "gems",
    });

  // points the tree in the code leaves unspent
  // at the level the code was read in: points spent in the game since are not in it
  const used = character?.treePoints;
  const then = character?.level ?? level;
  const free = used == null ? 0 : pointsAt(then) - used;
  // a code with the gear and only a bit of tree most likely left it out
  const stub = !used || (used < pointsAt(then) / 2 && pointsAt(then) > 20);
  if (free >= 2 && !stub) {
    const short = out.filter((s) => s.id.startsWith("req-"));
    out.push({
      id: "points",
      group: "cheap",
      title: `Spend your ${free} spare passive points`,
      why: `The tree in your code uses ${used}. At level ${then} you have ${pointsAt(then)}: ${then - 1} from levels and ${questPoints(then)} from the campaign's quests, if you did them all.${short.length ? " Some can go to the attributes above." : ""}`,
      because:
        "A passive point costs nothing, so it comes before anything you buy. Passive tree shows where it does most.",
      gains: [],
      count: free,
      on: "tree",
    });
  }

  // a weapon set point is there once for each set, so the emptier one has some left
  const [one, two] = character?.setPoints ?? [0, 0];
  const second = cfg.worn.some((w) => w.slot.startsWith("Set II "));
  if (one !== two && one + two > 0 && !stub && second) {
    const few = one < two ? "I" : "II";
    const left = Math.abs(one - two);
    out.push({
      id: "set-points",
      group: "cheap",
      title: `Weapon set ${few} has ${count(left, "free passive point")}`,
      why: `Set I has ${count(one, "point")} of its own, set II ${two}. Every weapon set point can be spent once in each set, so these cost you nothing in the other one.`,
      because: `Hold the weapons of set ${few}, open the passive tree and take what helps the skills you use with them.`,
      gains: [],
      count: left,
      on: "tree",
    });
  }

  // a skill that can't be used at all is worse than any weak piece
  for (const { skill, needs } of wrongWeapon(cfg).slice(0, 2)) {
    out.push({
      id: `weapon-${skill}`,
      group: "cheap",
      title: `${skill} needs ${needs.every((n) => /Shield|Targe|Buckler/.test(n)) ? "a shield" : needs.length > 3 ? "another weapon" : aOrAn(needs.map((n) => sayKindOf(n).toLowerCase()).join(" or "))}`,
      why: "You hold none of the kinds it works with, in either weapon set.",
      because:
        "The game lets you socket the gem anyway and only greys the skill out, which is easy to miss.",
      gains: [],
    });
  }

  const coins = emptyCoins(cfg);
  if (coins) {
    out.push({
      id: "coins",
      group: "cheap",
      title:
        coins > 1
          ? "Put Prospero's Coins in your two empty slots"
          : "Put a second Prospero's Coin in",
      why: "Your ascendancy point Prospero's Blade opens two slots, and unique bosses drop the coins. Gems and jewels shows which mods do most for you.",
      on: "gems",
      because:
        "A coin only adds, so any you find beats an empty slot. A better one can take its place later.",
      gains: [],
    });
  }

  const basics = new Set(out.map((s) => s.id));
  // 2. rune sockets on pieces that stay, most needed resistance first
  const runed = new Set<string>();
  const shop: RuneShop = { level, budget: cfg.budgetEx || 1, priceOf };
  for (const slot of replaced ? ARMOUR : []) {
    const item = worn.get(slot);
    if (!item?.sockets || replaced!.has(slot)) continue;
    const { empty, current, max } = item.sockets;
    const addable = item.corrupted ? 0 : Math.max(0, max - current);
    for (let i = 0; i < empty + addable; i++) {
      // the first need with a rune you can pay for
      const pick = needs()
        .map((el) => ({ el, rune: resRune(el, gap(el), shop) }))
        .find((p) => p.rune);
      if (!pick) break;
      const { el } = pick;
      const { name, gives: gain, ex } = pick.rune!;
      const from = res[el]!;
      res[el] = from + gain;
      runed.add(slot);
      const isEmpty = i < empty;
      // the same again in the same piece is one trip to the market
      const last = out.at(-1);
      if (
        isEmpty &&
        last?.buy === name &&
        last.id.startsWith(`rune-${slot}-`)
      ) {
        last.count = (last.count ?? 1) + 1;
        last.title = putIn(name, last.count, slot);
        last.why = `${last.count} sockets are empty.`;
        last.gains[0].to = res[el]!;
        continue;
      }
      out.push({
        id: `rune-${slot}-${i}`,
        group: "cheap",
        title: isEmpty
          ? putIn(name, 1, slot)
          : `Add ${i > empty ? "another" : "a"} socket to your ${inText(slot)} for ${aOrAn(name)}`,
        why: isEmpty
          ? "The socket is empty."
          : "An Artificer's Orb adds the socket.",
        because: `${needFirst(el, from)} ${takeLess(el, from, from + gain)} ${ex != null && ex > shop.budget / 2 ? "It" : "A rune costs far less than a new piece, and it"} stays as long as the piece does.`,
        gains: [{ el, from, to: from + gain }],
        buy: name,
        ...(!isEmpty && { also: SOCKET_ORB }),
      });
    }
  }
  const blind: Blind = { cfg, level, unseen, res, needs, gap, priceOf };
  if (replaced) out.push(...blindRunes(blind));
  for (const slot of replaced ? ["Set I main hand", "Set I off hand"] : []) {
    const empty = worn.get(slot)?.sockets?.empty;
    if (!empty) continue;
    const item = worn.get(slot)!;
    const role = roleOf(item.category ?? "Dagger");
    if (role !== "hit" && role !== "cast") continue;
    const real = adds && bestRune(slot, role, empty, shop, adds.rune);
    if (replaced!.has(slot)) {
      // a better weapon can take days to find, and this one is nearly free
      const ex = real && priceOf?.(real.buy!);
      if (ex != null && real!.more! >= MUCH && ex * empty <= shop.budget / 8)
        out.push({
          ...real!,
          because: `It is worth its price even until you find a better weapon, which is a step further down. ${real!.because}`,
        });
      continue;
    }
    runed.add(slot);
    if (real) {
      out.push(real);
      continue;
    }
    if (role === "cast") {
      const el =
        style.hits.find((h): h is keyof typeof CAST_RUNES => h in CAST_RUNES) ??
        "Lightning";
      const rune = pickRune(CAST_RUNES[el], shop);
      const iron = pickRune(IRON_SPELL, shop);
      if (!rune) continue;
      out.push({
        id: `rune-${slot}`,
        group: "cheap",
        title: putIn(rune.name, empty, slot),
        count: empty,
        why: `${empty > 1 ? `${empty} sockets are empty.` : "The socket is empty."} It gives ${rune.adds}% of your damage again as ${el.toLowerCase()} damage.`,
        because: `On a wand or staff that is on top of everything else.${iron ? ` The ${iron.name} gives ${iron.adds}% increased spell damage there, which only joins the increases you have.` : ""}`,
        gains: [],
        buy: rune.name,
      });
      continue;
    }
    const damage = wornDamage(item);
    const pct = item.mods.reduce(
      (a, m) => (m.key === "physPct" ? a + m.value : a),
      0,
    );
    const by = damage ? runesFor(damage, pct, shop) : null;
    if (by && !by.length) continue;
    const plain = pickRune(IRON_PCT, shop);
    const best = by?.[0] ?? {
      rune: plain?.name ?? "Iron Rune",
      adds: 0,
      of: "physical",
    };
    const iron = by?.find((r) => r.of === "physical");
    const cold = by?.find((r) => r.of === "cold");
    const hit = damage && damage.phys + damage.ele + (damage.chaos ?? 0);
    out.push({
      id: `rune-${slot}`,
      group: "cheap",
      title: putIn(best.rune, empty, slot),
      count: empty,
      why: `${empty > 1 ? `${empty} sockets are empty.` : "The socket is empty."} It adds ${best.of} damage${
        hit && best.adds
          ? `, about ${Math.round(best.adds)} a hit on top of ${Math.round(hit)}`
          : ""
      }.`,
      because: !iron
        ? "An empty socket on a weapon is damage you already paid for."
        : best === iron
          ? `Its ${iron.pct}% increased physical damage beats what a cold, fire or lightning rune adds, because this weapon has a lot of physical damage.`
          : `${aOrAn(iron.rune).replace(/^a/, "A")} would add only about ${Math.round(iron.adds)}: its ${iron.pct}% joins the physical bonus the weapon has already, and counts from the bare weapon.${
              best.of === "lightning" && cold
                ? ` If you want more freeze, take ${aOrAn(cold.rune)}, about ${Math.round(cold.adds)} cold.`
                : ""
            }`,
      gains: [],
      buy: best.rune,
    });
  }

  // 3. new pieces, one at a time, each counting on the ones before it
  const rolls = cheapRolls(level);
  const spare = spareAttrs(cfg, now);
  // a ring that brings an attribute is spoken for already
  const asked = gearSlots(out);
  const left = new Set(
    [...Object.keys(CATEGORY), ...HANDS].filter((slot) => !asked.has(slot)),
  );
  // on a weak weapon, damage beats all else a piece can bring
  const sure = sureDamage(cfg, left, runed, style, adds);
  for (let n = 0; n < (sure.length ? 5 : 4); n++) {
    /** the first ones go to what the engine found much damage in */
    const added = sure.at(n);
    let best:
      | { slot: string; delta: number; mods: ScoredMod[]; els: Element[] }
      | undefined;
    for (const slot of added ? [added.slot] : left) {
      const item = worn.get(slot);
      // an empty slot means nothing until some gear is known, and uniques are chosen on purpose
      if (!cfg.worn.length || item?.rarity === "Unique") continue;
      if (runed.has(slot)) continue;
      // without an import, a missing piece only means it was never saved
      if (!item && !character) continue;
      // there is something, only what it is can't be told
      if (!item && character!.unread.some((u) => u.startsWith(slot))) continue;
      const kind = CATEGORY[slot] ?? kindFor(slot, worn, style);
      if (!kind) continue;
      const base: Res = {};
      for (const el of ELEMENTS) {
        if (res[el] != null) base[el] = res[el]! - given(item, el);
      }
      const { mods, els } = target(slot, kind, base, cfg, rolls, style);
      const delta =
        fitOf(mods, cfg.weights, base, true) -
        (item ? fitOf(forYou(item.mods, style), cfg.weights, base, true) : 0);
      if (added || (delta >= 1.5 && delta > (best?.delta ?? 0))) {
        best = { slot, delta, mods, els };
      }
    }
    if (!best && !added) break;
    if (!best) continue;
    const { slot, mods, els } = best;
    left.delete(slot);
    const item = worn.get(slot);
    const gains = ELEMENTS.flatMap((el) => {
      if (res[el] == null) return [];
      const from = res[el]!;
      const to = from + resOf(mods, el) - Math.round(given(item, el));
      res[el] = to;
      return to === from ? [] : [{ el, from, to }];
    });
    const kind = CATEGORY[slot] ?? kindFor(slot, worn, style)!;
    const want = wantFor(slot, kind, els, rolls, style);
    const keep = keptAttrs(item, spare);
    want.must.push(...keep);
    const ask = item ? undefined : asks.get(slot);
    if (ask) want.must.push(ask);
    if (added?.any) {
      want.any = added.any;
      want.anyMin = 1;
    }
    if (added?.base) want.base = added.base;
    out.push({
      id: `gear-${slot}`,
      group: "gear",
      title: added?.any
        ? isPair(slot)
          ? `Get ${inText(slot)} with added damage`
          : `Get a ring with added damage in place of your ${inText(slot)}`
        : item
          ? `Replace your ${inText(slot)}`
          : `Fill your empty ${inText(slot)} slot`,
      why: added
        ? `${added.says} ${signed(added.more)} damage, with your whole build counted${sayPlain(added)}.${plainDoes(added) ? ` Even a white one without mods gives about ${signed(added.bare!)}, so a cheap one helps at once.` : ""}${sayOther(added)}${added.any ? "" : ` ${whyWeak(item, slot)}`}`
        : whyWeak(item, slot),
      because: added?.any
        ? `It is added to every hit, and everything else you have multiplies it.${sayKept(keep, item)}`
        : whyThisSlot(
            gains,
            n,
            forDamage(slot, kind)
              ? roleOf(kind) === "hit"
                ? "Your weapon's own numbers are the base every attack starts from."
                : "It holds more damage mods than any other slot."
              : "",
            els,
          ) +
          (added?.does ? ` On a ${added.base} ${added.does}.` : "") +
          (ask
            ? ` The search asks for ${ask.min} ${ATTR_NAME[ask.key]} on it, which you are short of.`
            : "") +
          sayKept(keep, item),
      gains,
      want,
      more: added?.more,
      ...(plainDoes(added) && { plain: true }),
      brings: {
        life: lifeIn(mods) - lifeIn(item?.mods ?? []),
        es: esIn(mods) - esIn(item?.mods ?? []),
      },
    });
  }
  /** these go, now or a few steps on: nothing more is spent on them */
  const goes = new Set([...(replaced ?? []), ...gearSlots(out)]);

  if (replaced) out.push(...blindGear(blind));

  /** gems that bring more than most pieces would, so they go before gear */
  const big = new Map<string, number>();
  // 4. skills; of those you named only what was read in has a level
  const skilled = {
    skills: mySkills(cfg).filter((s) => s.level > 0),
    stats: character?.stats ?? statsNow(cfg),
  };
  if (skilled.skills.length) {
    const can = maxGemLevel(level);
    const purse = cfg.budgetEx || 1;
    const dear = (s: { ex: number }) => Number(s.ex > purse);
    /** what helps most for its price first */
    const worth = (s: { ex: number; more?: number }) =>
      (s.more ?? 0) / (1 + s.ex / (purse / 2));
    const behind = skilled.skills
      .filter((s) => can - s.level >= 2)
      // one level more that your attributes carry isn't worth a step
      .filter((s) => {
        const reach = gemReach(s.name, can, skilled.stats);
        return reach <= s.level || reach - s.level >= 2;
      })
      // it is kept low on purpose: more levels cost more mana
      .filter((s) => !(style.eclipse && s.name === "Shroud"))
      .map((s) => {
        const to = levelToBuy(
          s.level,
          level,
          purse,
          priceOf ?? NONE,
          s.name,
          skilled.stats,
        )!;
        return {
          ...s,
          can: to.can,
          held: to.held,
          to: to.n,
          ex: to.ex ?? 0,
          more: adds?.level(s.name, to.n),
        };
      })
      // attributes first and then the gem is a lot to pay for next to nothing
      .filter(
        (s) =>
          s.more === undefined ||
          s.more >= 0.05 ||
          gemReach(s.name, can, skilled.stats) > s.level,
      )
      // one you move or hide with is often kept low on purpose, for its
      // requirements, when its own damage is not what kills
      .filter(
        (s) =>
          s.more === undefined ||
          s.more > 0.003 ||
          !factsOf(s.name)?.kinds.has("Hit"),
      )
      // a level of Eclipse only makes it last a little longer, for more mana
      .filter(
        (s) =>
          s.name !== "Eclipse" ||
          s.more === undefined ||
          s.more > 0.003 ||
          (eclipseGains(cfg, s.level, s.to) ?? LONGER) >= LONGER,
      )
      .sort(
        (a, b) =>
          dear(a) - dear(b) ||
          worth(b) - worth(a) ||
          // for skills you named, the one your damage comes from
          (character
            ? 0
            : Number(b.name === style.main) - Number(a.name === style.main)) ||
          a.level - b.level,
      );
    const grown = (s: { name: string; level: number; to: number }) =>
      sayLevels(cfg, s.name, s.level, s.to);
    for (const s of behind.slice(0, 3)) {
      const grows = factsOf(s.name)?.grows ?? 0;
      // for skills you named: by what the game gives each level
      const guess =
        !character && s.name === style.main && !dear(s)
          ? (1 + grows) ** (s.to - s.level) - 1
          : 0;
      if (!dear(s) && (s.more ?? guess) >= BIG_GEM)
        big.set(`gem-${s.name}`, s.more ?? guess);
      out.push({
        id: `gem-${s.name}`,
        group: "skill",
        title: `Raise ${s.name} to level ${s.to}`,
        why: `It is level ${s.level}. ${
          s.more === undefined
            ? guess >= BIG_GEM
              ? `About ${Math.round(guess * 100)}% more damage from it. `
              : ""
            : s.more > 0.003
              ? `That gives your main skill ${signed(s.more)} damage. `
              : `Your damage stays the same${grown(s) ? `. ${grown(s)}` : ", only its own effect grows."} `
        }${
          dear(s)
            ? "It costs more than your budget, so it can wait. "
            : s.to < s.can
              ? `You can use level ${s.can}, but that one costs more than your budget. `
              : ""
        }Use the uncut gem on it. ${gemAsks(s.name, s.to, skilled.stats) || "Check its attribute requirement first."}${s.held ? ` Any higher your attributes don't carry it yet. ${gemAsks(s.name, s.held, skilled.stats)}` : ""}`,
        because: sayGrowth(s.name),
        gains: [],
        more: s.more,
        buy: uncutFor(s.name, s.to),
      });
    }
  }
  if (character) {
    // what you hit with first: a buff often goes without one
    // a made one knows only the supports you named
    const thin = (character.made == null ? character.skills : [])
      .filter((s) => s.supports.length < 2)
      .sort((a, b) => Number(isHit(b.name)) - Number(isHit(a.name)));
    if (thin.length) {
      const [one] = thin;
      const many = thin.length > 1;
      const has = many
        ? "Each has a free socket."
        : `It has ${one.supports.length || "none"}.`;
      const first = !isHit(one.name)
        ? " On a buff it matters less than on a skill you hit with."
        : many
          ? ` Start with ${one.name}, because it hits.`
          : "";
      out.push({
        id: `support-${one.name}`,
        group: "skill",
        title: `Add ${many ? "supports" : "a support"} to ${listed(thin.map((s) => s.name))}`,
        why: `${has}${first} Every skill gem starts with 2 support sockets.`,
        because:
          "A support works on top of your gear and tree, so filling an empty socket is often the cheapest boost there is.",
        gains: [],
        on: "gems",
      });
    }
    // the one source of Glory that costs next to nothing
    const quiet = character.skills
      .filter(
        (s) =>
          ["Shroud", "Bloodstalker"].includes(s.name) &&
          s.supports.length > 0 &&
          !s.supports.includes("Conceal"),
      )
      .map((s) => s.name);
    if (quiet.length && character.skills.some((s) => s.name === "Eclipse"))
      out.push({
        id: "conceal",
        group: "skill",
        title: `Put Conceal on ${listed(quiet)}`,
        why: "You gain 10 Darkness each time the skill puts you into Stealth, and that is a tenth of the Glory Eclipse asks for.",
        because:
          "Eclipse is most of your damage, so having it back sooner counts for more than a stronger hit. Your damage lists everything that fills it.",
        gains: [],
        on: "gems",
      });
    const idle = character.stats.SpiritUnreserved ?? 0;
    if (idle <= -1 && !tip) {
      const short = Math.round(-idle);
      out.push({
        id: "spirit-short",
        group: "skill",
        title: `Free ${short} Spirit`,
        why: `Your buffs ask for ${short} more Spirit than you have, so not all of them are on. Gems and jewels shows which to leave out. Or get Spirit on your amulet, body armour or sceptre.`,
        on: "gems",
        because: "A buff that Spirit can't pay for does nothing at all.",
        gains: [],
      });
    }
    if (idle >= 30) {
      out.push({
        id: "spirit",
        group: "skill",
        title: `Use your ${Math.round(idle)} spare Spirit`,
        why: "It is enough for another persistent buff. Gems and jewels lists the ones you can use and what each does.",
        on: "gems",
        because: "Spirit does nothing by itself. It only pays for buffs.",
        gains: [],
      });
    }
  }

  // rares you keep that aren't full yet
  const more = replaced
    ? cfg.worn
        .filter((w) => !goes.has(w.slot))
        .flatMap((w) => oneMore(w, cfg, priceOf ?? NONE) ?? [])
        .filter((m) => m.chance >= 0.15)
        .sort((a, b) => b.adds - a.adds)
    : [];
  if (more.length) {
    const orb = more[0].orb;
    out.push({
      id: "one-more",
      group: "cheap",
      title: `Use ${aOrAn(orb)} on your ${inText(more[0].slot)}`,
      why: `${isPair(more[0].slot) ? "They have" : "It has"} room for ${more[0].free > 1 ? `${more[0].free} more mods` : "one more mod"}. ${capital(roughly(more[0].chance))} times the new one helps you${more[0].hope.length ? `: ${more[0].hope.join(", ").toLowerCase()}` : ""}.${
        more.length > 1
          ? ` Then your ${more
              .slice(1, 4)
              .map((m) => inText(m.slot))
              .join(", ")}.`
          : ""
      }`,
      because: `An Exalted Orb adds a random mod and takes nothing away, so the piece can't get worse. Rough odds, by what players counted. Hold Alt over the piece in the game to see how many mods it has; on a full one the orb just doesn't work. Look at it weighs the other ways too, such as a bone first.`,
      gains: [],
      buy: orb,
      count: more[0].free,
      look: more[0].slot,
    });
  }

  // resistance past the cap counts for nothing, and a Flux makes another of it
  const flux = replaced
    ? FLUX_NAMES.flatMap((name) => {
        const ex = priceOf?.(name);
        const to = fluxOf(name)!;
        if (ex == null || ex > cfg.budgetEx) return [];
        return cfg.worn
          .filter((w) => !goes.has(w.slot))
          .flatMap((w) => fluxOn(w, cfg, to, res) ?? [])
          .filter(
            (f) =>
              (f.survival ?? 0) >= 0.02 &&
              f.worst! >= 0 &&
              f.turns.every((t) => t.was[0] > RES_CAP),
          )
          .map((f) => ({ ...f, name, to }));
      }).sort((a, b) => b.survival! - a.survival!)[0]
    : undefined;
  if (flux) {
    const { from, lose, was, now } = flux.turns[0];
    const many = flux.turns.length > 1;
    const on = inText(flux.slot);
    out.push({
      id: "flux",
      group: "cheap",
      title: many
        ? `Turn a resistance on your ${on} into ${flux.to}`
        : `Turn the ${from} resistance on your ${on} into ${flux.to}`,
      why: many
        ? `Use ${aOrAn(flux.name)} on ${isPair(flux.slot) ? "them" : "it"}. It takes one of ${flux.turns.length} resistances at random, and each of them pays: ${flux.turns.map((t) => `${t.from} ${t.was[0]}% to ${t.now[0]}%`).join(", or ")}.`
        : `You have ${was[0]}% ${from}, and only ${goalOf(from)}% counts. ${capital(aOrAn(flux.name))} turns those ${lose}% into ${flux.to === "chaos" ? "about " : ""}${flux.turns[0].get}% ${flux.to}, and ${from} goes to ${now[0]}%.`,
      because: `A Flux changes one fire, cold or lightning resistance of a piece into ${flux.to} of the matching tier. That is ${signed(flux.survival!)} survival${many ? " on average" : ""}, and you keep the piece. Steps above that change your resistances come first: load the build again after them.`,
      gains: [
        {
          el: flux.to,
          from: flux.turns[0].was[1],
          to: Math.min(...flux.turns.map((t) => t.now[1])),
        },
      ],
      buy: flux.name,
    });
  }

  // flasks and charms, nearly free as well
  for (const s of beltSteps(cfg, level))
    out.push({ ...s, group: "cheap", gains: [] });

  // 5. quality, small but nearly free
  const rough = [...ARMOUR, "Set I main hand", "Set I off hand"].filter((s) => {
    const w = worn.get(s);
    return (
      w?.quality != null &&
      w.quality < 20 &&
      !w.corrupted &&
      !goes.has(s) &&
      // on what you cast with it does nothing for your own spells
      !(isHand(s) && w.category && roleOf(w.category) === "cast")
    );
  });
  if (rough.length) {
    const arms = rough.filter(
      (s) => isHand(s) && roleOf(worn.get(s)!.category ?? "Dagger") === "hit",
    );
    const coat = arms.length < rough.length;
    const using = [
      coat && "Scraps for armour",
      arms.length && `${coat ? "whetstones" : "Whetstones"} for weapons`,
    ]
      .filter(Boolean)
      .join(", ");
    out.push({
      id: "quality",
      group: "cheap",
      title: "Bring gear you will keep to 20% quality",
      why: `Below 20%: ${rough.map(inText).join(", ")}. ${using}.`,
      because:
        "Quality multiplies the piece's own numbers, mods included: 20% on a weapon is 20% more of its physical damage. Skip a piece you mean to replace, because the quality goes with it.",
      gains: [],
    });
  }
  const order = { cheap: 0.2, gear: 2, skill: 3 };
  const gem = Math.max(0, ...big.values());
  const rank = (s: Suggestion) =>
    basics.has(s.id)
      ? 0
      : // a rune for a few exalted that does more than all of the others
        s.id.startsWith("rune-") && (s.more ?? 0) >= MUCH
        ? 0.1
        : // and a weapon that at least doubles your damage
          isTwice(s)
          ? 0.15
          : // a handful of orbs on a chance waits for what is sure to help
            s.id === "one-more" &&
              (priceOf?.(s.buy!) ?? 0) * (s.count ?? 1) >
                (cfg.budgetEx || 1) / 4
            ? 2.5
            : big.has(s.id)
              ? 1
              : gem && s.want && (s.more ?? 0) > gem
                ? 0.5
                : order[s.group];
  /** a gem you can't pay yet goes last */
  const later = (s: Suggestion) =>
    s.group === "skill" && s.buy
      ? Number((priceOf?.(s.buy) ?? 0) > (cfg.budgetEx || 1))
      : 0;
  return out.sort((a, b) => rank(a) - rank(b) || later(a) - later(b));
}

export interface Adds {
  rune: RuneAdds;
  /** 0.1 = your main skill does 10% more with that gem at that level */
  level: (gem: string, level: number) => number | undefined;
  /** the same for one more mod on your gear */
  line?: (text: string) => number | undefined;
  /** the same for a fair rare weapon of your level in that hand */
  weapon?: (slot: string, beside?: string) => FairWeapon | undefined;
  /** how to get under your Spirit; undefined when all fits or it isn't known */
  spirit?: SpiritTip;
}
export interface SpiritTip {
  /** how much Spirit is missing, and how much you have */
  over: number;
  spirit: number;
  /** what to leave out: "Direstrike II on Ghost Dance" */
  out: string[];
  /** these are supports, so every buff stays on */
  supports: boolean;
  /** the game's words on them */
  says: string;
}
/** 0.1 = 10% more damage from that rune */
export type RuneAdds = (slot: string, rune: string) => number | undefined;
/** The rune for a weapon by what it does for your whole build; null until all
 * of them are known, or when none does anything */
function bestRune(
  slot: string,
  role: "hit" | "cast",
  empty: number,
  shop: RuneShop,
  adds: RuneAdds,
): Suggestion | null {
  const kinds =
    role === "cast"
      ? [...Object.values(CAST_RUNES), IRON_SPELL]
      : [...Object.values(HIT_RUNES), IRON_PCT];
  const all = kinds.flatMap((k) => {
    const rune = pickRune(k, shop);
    return rune ? [{ name: rune.name, more: adds(slot, rune.name) }] : [];
  });
  if (!all.length || all.some((r) => r.more === undefined)) return null;
  const [best, ...rest] = all.sort((a, b) => b.more! - a.more!);
  if (best.more! < 0.002) return null;
  return {
    id: `rune-${slot}`,
    group: "cheap",
    title: putIn(best.name, empty, slot),
    count: empty,
    why: `${empty > 1 ? `${empty} sockets are empty.` : "The socket is empty."} It gives ${signed(best.more!)} damage${empty > 1 ? " for each" : ""}, with your whole build counted.`,
    because: rest.length
      ? `Tried one after the other on your build: ${rest.map((r) => `${r.name} ${r.more! < 0.0005 ? "nothing" : signed(r.more!)}`).join(", ")}.`
      : "An empty socket on a weapon is damage you already paid for.",
    gains: [],
    buy: best.name,
    more: best.more,
  };
}

/** The resistances short of their goal, the most needed first */
export function resNeeds(
  cfg: GloamConfig,
  res: GloamConfig["res"] | Res = needRes(cfg),
): Element[] {
  const gap = (el: Element) =>
    res[el] == null ? 0 : Math.max(0, 1 - res[el]! / goalOf(el));
  const need = (el: Element) => (cfg.weights[RES_KEY[el]] ?? 0) * gap(el);
  return ELEMENTS.filter((el) => gap(el) * goalOf(el) >= 3).sort(
    (a, b) => need(b) - need(a),
  );
}

const RES_RING: Record<Element, string> = {
  fire: "Ruby Ring",
  cold: "Sapphire Ring",
  lightning: "Topaz Ring",
  chaos: "Amethyst Ring",
};
/** The plain ring that starts with the resistance you need most */
export const ringFor = (cfg: GloamConfig): string =>
  RES_RING[resNeeds(cfg)[0] ?? "cold"];

interface Blind {
  cfg: GloamConfig;
  level: number;
  unseen: Set<string>;
  res: Res;
  needs: () => Element[];
  gap: (el: Element) => number;
  priceOf?: PriceOf;
}
/** What still can be said of armour that isn't read in: runes that lift the
 * lowest resistance */
function blindRunes(b: Blind): Suggestion[] {
  const { cfg, level, unseen, res, needs, gap, priceOf } = b;
  const out: Suggestion[] = [];
  const shop: RuneShop = { level, budget: cfg.budgetEx || 1, priceOf };
  const armour = ARMOUR.filter((slot) => unseen.has(slot));
  const at = armour.length === 1 ? armour[0] : "armour";
  const where = armour
    .map(inText)
    .join(", ")
    .replace(/, ([^,]*)$/, " or $1");
  // four sockets is what most have to spare; each goes to what is lowest by then
  const room = armour.length + Number(unseen.has("Body armour"));
  for (let i = 0; i < Math.min(4, room); i += 1) {
    const pick = needs()
      .map((el) => ({ el, rune: resRune(el, gap(el), shop) }))
      .find((p) => p.rune);
    if (!pick) break;
    const { el } = pick;
    const { name, gives } = pick.rune!;
    const from = res[el]!;
    const to = from + gives;
    res[el] = to;
    const same = out.find((s) => s.buy === name);
    if (same) {
      same.count = (same.count ?? 1) + 1;
      same.title = putIn(name, same.count, at);
      const [g] = same.gains;
      g.to = to;
      same.because = `${needFirst(el, g.from)} ${takeLess(el, g.from, to)}`;
      continue;
    }
    out.push({
      id: `rune-Armour-${el}`,
      group: "cheap",
      title: putIn(name, 1, at),
      why: `In an empty socket of your ${where}. In a full one it destroys the rune that was there.`,
      because: `${needFirst(el, from)} ${takeLess(el, from, to)}`,
      gains: [{ el, from, to }],
      buy: name,
    });
  }
  return out;
}

/** And the slots where a cheap piece costs you the least */
function blindGear({ cfg, level, unseen, res, needs }: Blind): Suggestion[] {
  const out: Suggestion[] = [];
  const rolls = cheapRolls(level);
  const ring = ["Left ring", "Right ring"].find((slot) => unseen.has(slot));
  for (const [slot, kind, what] of [
    [ring, ItemCategory.Ring, "ring"],
    [unseen.has("Belt") && "Belt", ItemCategory.Belt, "belt"],
  ] as const) {
    if (!slot) continue;
    const els = needs()
      .filter((el) => el !== "chaos" || slot !== "Belt")
      .slice(0, 2);
    if (!els.length) break;
    const gains = els.map((el) => {
      const from = res[el]!;
      const to = from + (el === "chaos" ? rolls.chaos : rolls.ele);
      res[el] = to;
      return { el, from, to };
    });
    out.push({
      id: `gear-${slot}`,
      group: "gear",
      title: `Look for ${aOrAn(what)} with ${els.join(" and ")} resistance`,
      why: `Your ${unseen.has("Left ring") ? what : inText(slot)} isn't read in, so this counts as if it gave no resistance. Take one that gives more than yours does.`,
      because:
        "Rings and belts have no armour or evasion of their own, so a cheap one with the right resistances costs you the least.",
      gains,
      want: wantFor(slot, kind, els, rolls, styleOf(cfg)),
    });
  }
  return out;
}

export type Attributes = Record<"Str" | "Dex" | "Int", EngineAttribute>;
export const ATTRS = [
  ["Str", "Strength"],
  ["Dex", "Dexterity"],
  ["Int", "Intelligence"],
] as const;
/** what an attribute point on the passive tree gives */
const PER_POINT = 5;
const count = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;
const sentence = (s: string) => s[0].toUpperCase() + s.slice(1);
/** "Dread Bite, Ornate Knife": its own name will do */
export const plainNames = (off: string[]) =>
  [...new Set(off.map((n) => n.split(",")[0]))].map((n) =>
    n === "Support gems" ? "your support gems" : n,
  );
export const listed = (names: string[]) =>
  names.length > 3
    ? `${names.slice(0, 2).join(", ")} and ${names.length - 2} more`
    : names.length > 1
      ? `${names.slice(0, -1).join(", ")} and ${names.at(-1)!}`
      : (names[0] ?? "");

/** Something is switched off, by the numbers the import came with. Only the
 * damage engine can tell what it is. */
export const fallsShort = (cfg: GloamConfig) => {
  const stats = cfg.character?.stats ?? {};
  return ATTRS.some(([a]) => stats[`Req${a}`] > stats[a]);
};

/** What a planned build lacks of each attribute, one sentence each */
export function shortLines(at: Attributes): string[] {
  return ATTRS.flatMap(([a, name]) => {
    const x = at[a];
    if (!x || x.need <= x.have) return [];
    const off = plainNames(x.off);
    const many = off.length > 1 || off[0] === "your support gems";
    const points = Math.ceil((x.need - x.have) / PER_POINT);
    const need = `${Math.round(x.need)} ${name} and the build has ${Math.round(x.have)}`;
    return [
      off.length
        ? `${sentence(listed(off))} ${many ? "need up to" : "needs"} ${need}, so ${many ? "they are" : "it is"} switched off. That is ${count(points, "attribute point")} on the passive tree.`
        : `Something in it needs ${need}, so it is switched off. That is ${count(points, "attribute point")} on the passive tree.`,
    ];
  });
}

/** "Dexterity and Intelligence" */
export const shortOf = (at: Attributes) =>
  ATTRS.filter(([a]) => at[a].need > at[a].have)
    .map(([, name]) => name)
    .join(" and ");

/** what you have of each attribute beyond what your gems and gear ask for;
 * null when it isn't known */
export function spareAttrs(cfg: GloamConfig, now?: Attributes) {
  const stats = cfg.character?.stats ?? {};
  const one = (a: (typeof ATTRS)[number][0]) =>
    now?.[a]
      ? now[a].have - now[a].need
      : stats[a] != null && stats[`Req${a}`] != null
        ? stats[a] - stats[`Req${a}`]
        : null;
  return { str: one("Str"), dex: one("Dex"), int: one("Int") };
}

/** The attributes a piece gives that you can't do without, to ask of the
 * piece that takes its place */
function keptAttrs(
  item: WornItem | undefined,
  spare: ReturnType<typeof spareAttrs>,
): WantedStat[] {
  return (["str", "dex", "int"] as const).flatMap((k) => {
    const gives = Math.floor(givesOf(item, k));
    const left = spare[k];
    return gives > 0 && left != null && left - gives < 0
      ? [{ key: k, label: STAT_LABELS[k], min: gives }]
      : [];
  });
}

const sayKept = (keep: WantedStat[], item?: WornItem) =>
  keep.length
    ? ` The search asks for the ${listed(keep.map((k) => `${k.min} ${ATTR_NAME[k.key]}`))} your ${item?.name ?? "old piece"} gives too, because you need ${keep.length > 1 ? "them" : "it"}.`
    : "";
const ATTR_NAME: Record<string, string> = {
  str: "Strength",
  dex: "Dexterity",
  int: "Intelligence",
};

/** more of one attribute than this is rare on a cheap ring */
const CHEAP_ATTR = 27;
/** the piece that can roll the attribute on any base */
const ALWAYS_ROLLS = { str: "Belt", dex: "Gloves", int: "Helmet" } as const;
/** an empty slot for a piece that brings the attribute, which costs you nothing you wear */
const emptyFor = (cfg: GloamConfig, key: "str" | "dex" | "int") =>
  [ALWAYS_ROLLS[key], "Left ring", "Right ring", "Amulet"].find(
    (slot) =>
      !cfg.worn.some((w) => w.slot === slot) &&
      !cfg.character?.unread.some((u) => u.startsWith(slot)),
  );
const givesOf = (item: WornItem | undefined, key: Attr) =>
  attrsIn(item?.mods ?? [], key);
/**
 * A ring or amulet that brings the missing attribute in place of the worst one
 * you wear. Null when no cheap one could: it has to make up for what the old
 * one gave as well, and you may need the other attributes of that.
 */
function attrPiece(
  cfg: GloamConfig,
  level: number,
  key: "str" | "dex" | "int",
  short: number,
  spareOf: (key: "str" | "dex" | "int") => number,
  taken: Set<string>,
): Want | null {
  const style = styleOf(cfg);
  const worn = new Map(cfg.worn.map((w) => [w.slot, w]));
  const [best] = ["Left ring", "Right ring", "Amulet"]
    .flatMap((slot) => {
      const item = worn.get(slot);
      const min = Math.ceil(short + givesOf(item, key));
      const keeps = (["str", "dex", "int"] as const).every(
        (k) => k === key || givesOf(item, k) <= Math.max(0, spareOf(k)),
      );
      if (taken.has(slot) || !item || item.rarity === "Unique") return [];
      if (min > CHEAP_ATTR || !keeps) return [];
      const fit = fitOf(forYou(item.mods, style), cfg.weights, {}, true);
      return [{ slot, min, fit }];
    })
    .sort((a, b) => a.fit - b.fit);
  if (!best) return null;
  const { must, any } = wantFor(
    best.slot,
    CATEGORY[best.slot],
    resNeeds(cfg).slice(0, 2),
    cheapRolls(level),
    style,
  );
  return {
    slot: best.slot,
    category: CATEGORY[best.slot],
    must: [{ key, label: STAT_LABELS[key], min: best.min }],
    any: [...must, ...any],
    anyMin: 1,
  };
}

/** What is switched off for want of an attribute, and the cheapest way to it */
function attributeSteps(
  cfg: GloamConfig,
  shop: RuneShop,
  asks: Map<string, WantedStat>,
  now?: Attributes,
): Suggestion[] {
  const stats = cfg.character?.stats;
  if (!stats) return [];
  const of = (a: (typeof ATTRS)[number][0]): EngineAttribute | null =>
    now?.[a] ??
    (stats[a] != null && stats[`Req${a}`] != null
      ? { have: stats[a], need: stats[`Req${a}`], off: [], nodes: 0 }
      : null);
  const guessed = new Set(
    cfg.character?.skills.filter((s) => !s.level).map((s) => s.name),
  );
  const taken = new Set<string>();
  // sockets one attribute's runes would fill are gone for the next
  let free = cfg.worn.reduce((n, w) => n + (w.sockets?.empty ?? 0), 0);
  return ATTRS.flatMap(([stat, name]): Suggestion[] => {
    const at = of(stat);
    if (!at || at.need <= at.have) return [];
    // what it needs hangs on a level that isn't known to be yours
    if (at.off.some((n) => guessed.has(n))) return [];
    const short = Math.ceil(at.need - at.have);
    const points = Math.ceil(short / PER_POINT);
    // points on an attribute you have too much of
    const spare = ATTRS.flatMap(([other, called]) => {
      const o = of(other);
      const n = o
        ? Math.min(o.nodes, Math.floor((o.have - o.need) / PER_POINT), points)
        : 0;
      return other !== stat && n > 0 ? [{ n, called, o: o! }] : [];
    }).sort((a, b) => b.n - a.n)[0];
    const rune = free ? pickRune(ATTR_RUNES[stat], shop) : null;
    const runes = rune ? Math.ceil(short / rune.adds) : 0;
    const fits = rune != null && runes <= free;
    if (fits) free -= runes;
    const off = plainNames(at.off);
    const many = off.length > 1 || off[0] === "your support gems";
    const have = `${Math.round(at.need)} and you have ${Math.round(at.have)}`;
    const key = stat.toLowerCase() as "str" | "dex" | "int";
    const slot = short <= CHEAP_ATTR ? emptyFor(cfg, key) : undefined;
    const bare = slot && !asks.has(slot) ? slot : undefined;
    if (bare) asks.set(bare, { key, label: STAT_LABELS[key], min: short });
    const want = bare
      ? null
      : attrPiece(
          cfg,
          shop.level,
          key,
          short,
          (k) => {
            const o = of(sentence(k) as typeof stat);
            return o ? o.have - o.need : 0;
          },
          taken,
        );
    if (want) taken.add(want.slot);
    const why = [
      off.length
        ? sentence(
            `${listed(off)} ${many ? "need up to" : "needs"} ${have}, so ${many ? "they are" : "it is"} switched off.`,
          )
        : `Something you use needs ${have}, so it is switched off.`,
      spare
        ? `Change ${count(spare.n, "attribute point")} on the passive tree from ${spare.called} to ${name}: you have ${Math.round(spare.o.have)} ${spare.called} and need ${Math.round(spare.o.need)}.${spare.n < points ? ` ${count(points - spare.n, "more point")} to go after that.` : ""}`
        : `${count(points, "attribute point")} on the passive tree ${points === 1 ? "fixes" : "fix"} it.`,
      rune && fits
        ? runes === 1
          ? `Or a ${rune.name} in an empty socket: it adds ${rune.adds}.`
          : `Or ${runes} ${rune.name}s in empty sockets: ${rune.adds} each.`
        : "",
      bare
        ? `Or fill your empty ${inText(bare)} slot with a piece that has it.`
        : "",
      want
        ? `Or another ${want.slot === "Amulet" ? "amulet" : "ring"} in place of your ${inText(want.slot)}.`
        : "",
    ];
    return [
      {
        id: `req-${stat}`,
        group: "cheap",
        title: `Get ${short} more ${name}`,
        why: why.filter(Boolean).join(" "),
        because:
          "Below its requirement an item or gem gives you nothing at all, so this comes before any upgrade.",
        gains: [],
        ...(want && { want }),
      },
    ];
  });
}

/** What a level adds, by the game's own numbers for that gem */
export function sayGrowth(skill: string): string {
  const grows = factsOf(skill)?.grows;
  return grows
    ? `It deals about ${Math.round(grows * 100)}% more with each level, on top of everything else you have.`
    : "A higher level makes it stronger, on top of everything else you have.";
}

function target(
  slot: string,
  kind: ItemCategory,
  base: Res,
  { weights }: GloamConfig,
  rolls: ReturnType<typeof cheapRolls>,
  style: PlayStyle,
) {
  if (forDamage(slot, kind)) {
    const role = roleOf(kind);
    // half-decent rolls on three mods the build asks for
    return {
      els: [] as Element[],
      mods:
        role === "cast"
          ? [
              mod("spellDmg", 35, 0.5),
              mod("castSpeed", 14, 0.45),
              mod("skillLevel", 1, 0.3),
            ]
          : role === "lead"
            ? [mod("minionLevel", 1, 0.3), mod("spirit", 30, 0.45)]
            : role === "quiver"
              ? [
                  mod("attackSpeed", 8, 0.45),
                  mod("critChance", 17, 0.45),
                  mod("flatLight", 15, 0.3),
                ]
              : [
                  mod("physPct", 90, 0.5),
                  mod("critChance", 30, 0.45),
                  mod("attackSpeed", 12, 0.45),
                ],
    };
  }
  const roll = (el: Element) => (el === "chaos" ? rolls.chaos : rolls.ele);
  const worth = (el: Element) =>
    base[el] == null
      ? 0
      : (weights[RES_KEY[el]] ?? 0) *
        (Math.min(roll(el), Math.max(0, goalOf(el) - base[el]!)) / RES_TOP[el]);
  // of two that a good roll would both fill, the lower one goes first
  const need = (el: Element) =>
    worth(el) * (1 + Math.max(0, goalOf(el) - (base[el] ?? 0)) / goalOf(el));
  const els = ELEMENTS.filter((el) => worth(el) > 0.3)
    .sort((a, b) => need(b) - need(a))
    .slice(0, 2);
  const mods = els.map((el) => mod(RES_KEY[el], roll(el), 0.6));
  mods.push(
    style.ci ? mod("es", rolls.life / 2, 0.4) : mod("life", rolls.life, 0.4),
  );
  if (slot === "Boots")
    mods.push(mod("moveSpeed", rolls.speed, rolls.speed / 35));
  return { mods, els };
}

/** "cold hits do 14% less to you" says more than "+14% cold resistance" */
export function takeLess(el: Element, from: number, to: number): string {
  const cap = (n: number) => Math.min(RES_CAP, n);
  const less = 1 - (100 - cap(to)) / (100 - cap(from));
  return less >= 0.01
    ? `From ${from}% to ${cap(to)}%, ${el} hits do about ${Math.round(less * 100)}% less to you.`
    : "";
}

/** What added damage is worth a step of its own, in the order it is looked for:
 * the line to try, and what a fair roll is on the trade site */
const ADDED: Array<[key: string, line: string, min: number]> = [
  ["flatLight", "Adds 1 to 40 Lightning Damage to Attacks", 12],
  ["flatFire", "Adds 14 to 22 Fire Damage to Attacks", 11],
  ["flatCold", "Adds 12 to 20 Cold Damage to Attacks", 10],
  ["flatPhys", "Adds 8 to 14 Physical Damage to Attacks", 7],
];
/** from here on it goes before the resistances of a new piece */
const MUCH = 0.25;
interface Sure {
  slot: string;
  more: number;
  says: string;
  /** what to look for, when it isn't the usual for that slot */
  any?: WantedStat[];
  /** the base that makes the difference, and what any other one gives */
  base?: string;
  plain?: number;
  /** what that base does */
  does?: string;
  bare?: number;
  other?: FairWeapon["other"];
}
/** a base can do a lot for one of your skills and little for the other */
const sayOther = ({ other, more }: Sure) =>
  other && Math.abs(other.more - more) >= 0.05
    ? ` For ${other.skill}, your other strong skill, it is about ${signed(other.more)}.`
    : "";
const isTwice = (s: Suggestion) =>
  isHand(s.want?.slot ?? "") && (s.more ?? 0) >= 1 && !s.gains.length;
const sayPlain = (s: Sure) =>
  s.base && s.plain != null
    ? `; on another base it is about ${signed(s.plain)}`
    : "";
/** a base without mods costs little, so from here on it is a buy of its own */
const PLAIN_ONE = 0.5;
const plainDoes = (s?: Sure) => s?.bare != null && s.bare >= PLAIN_ONE;
/** Weapons, and added damage on a ring or gloves, when they help you that much */
function sureDamage(
  cfg: GloamConfig,
  left: Set<string>,
  runed: Set<string>,
  style: PlayStyle,
  adds?: Adds,
): Sure[] {
  const hands = HANDS.filter((slot) => left.has(slot) && !runed.has(slot))
    .filter((slot) =>
      cfg.worn.some((w) => w.slot === slot && w.rarity !== "Unique"),
    )
    .map((slot) => ({
      slot,
      after: "",
      fair: adds?.weapon?.(slot) ?? ({ more: 0 } as FairWeapon),
    }))
    .sort((a, b) => b.fair.more - a.fair.more)
    // one piece with that line can be enough, so the other hand counts on it
    .map((h, i, [first]) =>
      i && first.fair.base
        ? {
            slot: h.slot,
            after: first.slot,
            fair: adds?.weapon?.(h.slot, first.slot) ?? { more: 0 },
          }
        : h,
    )
    .map(({ slot, after, fair }) => {
      const what = fair.base
        ? `a fair rare ${fair.base} gives about`
        : "a fair rare one for your level gives about";
      return {
        ...fair,
        slot,
        does: fair.says,
        says: after
          ? `Once you have the new one in your ${inText(after)}, ${what}`
          : capital(what),
      };
    })
    .filter((h) => h.more >= MUCH);
  const flat = addedDamage(cfg, left, runed, style, adds);
  return [...hands, ...(flat ? [flat] : [])].sort((a, b) => b.more - a.more);
}
/** The ring or gloves that have the least of it */
function addedDamage(
  cfg: GloamConfig,
  left: Set<string>,
  runed: Set<string>,
  style: PlayStyle,
  adds?: Adds,
): Sure | null {
  if (style.way !== "attack" || !adds?.line) return null;
  const tried = ADDED.map(([key, line, min]) => ({
    stat: { key, label: STAT_LABELS[key], min },
    more: adds.line!(line) ?? 0,
  })).sort((a, b) => b.more - a.more);
  const [best] = tried;
  if (best.more < MUCH) return null;
  const has = (w: WornItem) =>
    w.mods.filter((m) => ADDED.some(([key]) => key === m.key)).length;
  const [spot] = ["Right ring", "Left ring", "Gloves"]
    .filter((slot) => left.has(slot) && !runed.has(slot))
    .flatMap((slot) => cfg.worn.find((w) => w.slot === slot) ?? [])
    .filter((w) => w.rarity !== "Unique" && has(w) < 2)
    .sort((a, b) => has(a) - has(b));
  if (!spot) return null;
  return {
    slot: spot.slot,
    more: best.more,
    says: `One good roll of ${best.stat.label.toLowerCase()} gives`,
    // the ones that do at least half as much
    any: tried.filter((t) => t.more >= best.more / 2).map((t) => t.stat),
  };
}

const needFirst = (el: Element, from: number) =>
  `${el[0].toUpperCase() + el.slice(1)} is what you need most at this point: ${goalOf(el) - from} short of ${goalOf(el)}%, and high on your priorities.`;

function whyThisSlot(
  gains: Suggestion["gains"],
  nth: number,
  hand: string,
  els: Element[] = [],
): string {
  const order = nth
    ? "It is the next biggest step once the ones above are done."
    : "Of all your slots, a cheap piece here helps the most.";
  if (hand) return `${order} ${hand}`;
  // the search asks for the first one, the second only maybe
  const up = gains
    .filter((g) => g.to > g.from)
    .sort(
      (a, b) =>
        Number(b.el === els[0]) - Number(a.el === els[0]) ||
        b.to - b.from - (a.to - a.from),
    )[0];
  const also = els[1] && gains.some((g) => g.el === els[1] && g.to > g.from);
  const down = gains.find((g) => g.to < g.from && g.to < goalOf(g.el));
  return [
    order,
    up && takeLess(up.el, up.from, up.to),
    also &&
      `On top of it the search takes ${els[1]} resistance or life, and one with the ${els[1]} resistance does more.`,
    down && `You lose some ${down.el}, which counts less with your priorities.`,
  ]
    .filter(Boolean)
    .join(" ");
}

function whyWeak(item: WornItem | undefined, slot: string): string {
  if (!item) return "Nothing is equipped there.";
  const best = [...item.mods].sort((a, b) => b.quality - a.quality)[0];
  const parts: string[] = [];
  if (item.rarity === "Normal" || item.rarity === "Magic") {
    parts.push(`it is only a ${item.rarity.toLowerCase()} item`);
  }
  if (slot === "Boots") {
    const speed = item.mods.find((m) => m.key === "moveSpeed");
    if (!speed) parts.push("it has no movement speed");
    else if (speed.value < 20)
      parts.push(`only ${speed.value}% movement speed`);
  }
  const rolled = item.mods.filter((m) => m.tier); // leaves out built-in mods
  const low = rolled.filter((m) => m.quality < 0.4).length;
  if (low && low >= rolled.length / 2) {
    parts.push(
      low === rolled.length
        ? rolled.length > 1
          ? "all its mods rolled low"
          : "its one mod rolled low"
        : `${low} of its ${rolled.length} mods rolled low`,
    );
  }
  if (!parts.length) {
    parts.push(
      best ? "it does little for what you lack" : "it has no useful mods",
    );
  }
  const text = parts.join(", ");
  return `${item.name}: ${text}.`;
}

/** A search for a piece in that slot that would lift you, as `suggest` asks for it */
export function wantIn(slot: string, cfg: GloamConfig): Want | null {
  const kind = categoryOf(slot, cfg);
  if (!kind) return null;
  const style = styleOf(cfg);
  const item = cfg.worn.find((w) => w.slot === slot);
  const base: Res = {};
  for (const el of ELEMENTS) {
    if (cfg.res[el] != null) base[el] = cfg.res[el]! - given(item, el);
  }
  const rolls = cheapRolls(Math.max(cfg.level, cfg.character?.level ?? 1));
  const { els } = target(slot, kind, base, cfg, rolls, style);
  return wantFor(slot, kind, els, rolls, style);
}

function wantFor(
  slot: string,
  category: ItemCategory,
  els: Element[],
  rolls: ReturnType<typeof cheapRolls>,
  style: PlayStyle,
): Want {
  const stat = (key: string, min: number): WantedStat => ({
    key,
    label: STAT_LABELS[key],
    min,
  });
  if (forDamage(slot, category)) {
    return {
      slot,
      category,
      must: [],
      anyMin: 2,
      any: wishFor(category, style),
    };
  }
  // a little under the target, so that the search does not come back empty
  const min = (el: Element) =>
    Math.floor((el === "chaos" ? rolls.chaos : rolls.ele) * 0.8);
  const must = els.slice(0, 1).map((el) => stat(RES_KEY[el], min(el)));
  if (slot === "Boots") must.push(stat("moveSpeed", rolls.speed - 5));
  const any = els.slice(1).map((el) => stat(RES_KEY[el], min(el)));
  any.push(
    style.ci
      ? stat("es", Math.floor(rolls.life / 2))
      : stat("life", Math.floor(rolls.life * 0.7)),
  );
  if (!must.length) must.push(any.pop()!);
  return { slot, category, must, any, anyMin: 1 };
}
