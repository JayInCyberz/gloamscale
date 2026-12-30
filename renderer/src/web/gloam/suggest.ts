// What to fix first on an imported character. Rules of thumb, no market data.
import { ItemCategory } from "@/parser/meta";
import {
  Element,
  ELEMENTS,
  GloamConfig,
  RES_CAP,
  ScoredMod,
  WornItem,
} from "./config";
import { fitOf, resOf, RES_KEY, RES_TOP, STAT_LABELS } from "./build";

/** the build's guide aims for 30 to 40%, so chaos past this is not chased */
export const CHAOS_GOAL = 30;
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
}
export interface Suggestion {
  id: string;
  group: "cheap" | "gear" | "skill";
  title: string;
  why: string;
  gains: Array<{ el: Element; from: number; to: number }>;
  want?: Want;
  /** things to look up a price for: "Glacial Rune" */
  buy?: string;
}

export const CATEGORY: Record<string, ItemCategory> = {
  "Helmet": ItemCategory.Helmet,
  "Body armour": ItemCategory.BodyArmour,
  "Gloves": ItemCategory.Gloves,
  "Boots": ItemCategory.Boots,
  "Amulet": ItemCategory.Amulet,
  "Belt": ItemCategory.Belt,
  "Left ring": ItemCategory.Ring,
  "Right ring": ItemCategory.Ring,
  "Set I main hand": ItemCategory.Dagger,
  "Set I off hand": ItemCategory.Dagger,
};
const ARMOUR = ["Helmet", "Body armour", "Gloves", "Boots"];

/** character level each gem level asks for, the same for every skill gem in 1.0 */
const GEM_REQ = [
  0, 3, 6, 10, 14, 18, 22, 26, 31, 36, 41, 46, 52, 58, 64, 66, 72, 78, 84, 90,
];
export const maxGemLevel = (level: number) =>
  GEM_REQ.filter((req) => req <= level).length;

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

/** resistance you lose with a piece, its runes too */
const given = (item: WornItem | undefined, el: Element) =>
  item ? resOf(item.mods, el) + (item.runes?.[el] ?? 0) : 0;

type Res = Partial<Record<Element, number>>;

/** "Set I off hand" reads better as "off hand (set I)" inside a sentence */
export const inText = (slot: string) => {
  const m = /^Set (I+) (.+)$/.exec(slot);
  return m ? `${m[2]} (set ${m[1]})` : slot.toLowerCase();
};

export function suggest(cfg: GloamConfig): Suggestion[] {
  // a rune is wasted on a piece that is about to be replaced
  const replaced = gearSlots(plan(cfg, null));
  return plan(cfg, replaced);
}
const gearSlots = (steps: Suggestion[]) =>
  new Set(steps.flatMap((s) => (s.want ? [s.want.slot] : [])));

/** `replaced`: slots that will get a new piece; null means runes are not placed yet */
function plan(cfg: GloamConfig, replaced: Set<string> | null): Suggestion[] {
  const out: Suggestion[] = [];
  const { character } = cfg;
  const level = character
    ? Math.max(character.level, cfg.level)
    : cfg.level > 1
      ? cfg.level
      : 70;
  const worn = new Map(cfg.worn.map((w) => [w.slot, w]));
  const res: Res = {};
  for (const el of ELEMENTS) {
    const now = cfg.res[el];
    if (now != null) res[el] = now;
  }
  const gap = (el: Element) =>
    res[el] == null ? 0 : Math.max(0, goalOf(el) - res[el]!);
  /** most needed first */
  const needs = () =>
    ELEMENTS.filter((el) => gap(el) >= 3).sort(
      (a, b) =>
        (cfg.weights[RES_KEY[b]] ?? 0) * (gap(b) / goalOf(b)) -
        (cfg.weights[RES_KEY[a]] ?? 0) * (gap(a) / goalOf(a)),
    );

  // 1. requirements that switch gear or gems off
  if (character) {
    for (const [stat, name] of [
      ["Str", "Strength"],
      ["Dex", "Dexterity"],
      ["Int", "Intelligence"],
    ]) {
      const have = character.stats[stat];
      const need = character.stats[`Req${stat}`];
      if (have != null && need != null && need > have) {
        const short = Math.ceil(need - have);
        out.push({
          id: `req-${stat}`,
          group: "cheap",
          title: `Get ${short} more ${name}`,
          why: `Something you use needs ${Math.round(need)} and you have ${Math.round(have)}, so it is switched off. Attribute nodes on the passive tree fix it fastest.`,
          gains: [],
        });
      }
    }
  }

  // 2. rune sockets on pieces that stay, most needed resistance first
  const runed = new Set<string>();
  for (const slot of replaced ? ARMOUR : []) {
    const item = worn.get(slot);
    if (!item?.sockets || replaced!.has(slot)) continue;
    const { empty, current, max } = item.sockets;
    const addable = item.corrupted ? 0 : Math.max(0, max - current);
    for (let i = 0; i < empty + addable; i++) {
      const el = needs()[0];
      if (!el) break;
      const [name, gain] = RUNES[el];
      const from = res[el]!;
      res[el] = from + gain;
      runed.add(slot);
      const isEmpty = i < empty;
      out.push({
        id: `rune-${slot}-${i}`,
        group: "cheap",
        title: isEmpty
          ? `Put a ${name} in your ${inText(slot)}`
          : `Add a socket to your ${inText(slot)} for a ${name}`,
        why: isEmpty
          ? "The socket is empty."
          : "An Artificer's Orb adds the socket.",
        gains: [{ el, from, to: from + gain }],
        buy: name,
      });
    }
  }
  for (const slot of replaced ? ["Set I main hand", "Set I off hand"] : []) {
    const empty = worn.get(slot)?.sockets?.empty;
    if (!empty || replaced!.has(slot)) continue;
    runed.add(slot);
    out.push({
      id: `rune-${slot}`,
      group: "cheap",
      title: `Put an Iron Rune in your ${inText(slot)}`,
      why:
        empty > 1
          ? `${empty} sockets are empty. It adds physical damage.`
          : "The socket is empty. It adds physical damage.",
      gains: [],
      buy: "Iron Rune",
    });
  }

  // 3. new pieces, one at a time, each counting on the ones before it
  const rolls = cheapRolls(level);
  const left = new Set(Object.keys(CATEGORY));
  for (let n = 0; n < 4; n++) {
    let best:
      | { slot: string; delta: number; mods: ScoredMod[]; els: Element[] }
      | undefined;
    for (const slot of left) {
      const item = worn.get(slot);
      // an empty slot means nothing until some gear is known, and uniques are chosen on purpose
      if (!cfg.worn.length || item?.rarity === "Unique") continue;
      if (runed.has(slot)) continue;
      // without an import, a missing piece only means it was never saved
      if (!item && !character) continue;
      if (CATEGORY[slot] === ItemCategory.Dagger) {
        const main = worn.get("Set I main hand")?.category;
        if ((item?.category ?? main) !== ItemCategory.Dagger) continue;
      }
      const base: Res = {};
      for (const el of ELEMENTS) {
        if (res[el] != null) base[el] = res[el]! - given(item, el);
      }
      const { mods, els } = target(slot, base, cfg.weights, rolls);
      const delta =
        fitOf(mods, cfg.weights, base, true) -
        (item ? fitOf(item.mods, cfg.weights, base, true) : 0);
      if (delta >= 1.5 && delta > (best?.delta ?? 0)) {
        best = { slot, delta, mods, els };
      }
    }
    if (!best) break;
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
    out.push({
      id: `gear-${slot}`,
      group: "gear",
      title: item
        ? `Replace your ${inText(slot)}`
        : `Fill your empty ${inText(slot)} slot`,
      why: whyWeak(item, slot),
      gains,
      want: wantFor(slot, els, mods, rolls),
    });
  }

  // 4. skills
  if (character) {
    const can = maxGemLevel(level);
    const behind = character.skills
      .filter((s) => can - s.level >= 2)
      .sort((a, b) => a.level - b.level);
    for (const s of behind.slice(0, 3)) {
      out.push({
        id: `gem-${s.name}`,
        group: "skill",
        title: `Raise ${s.name} to level ${can}`,
        why: `It is level ${s.level}. Use a higher uncut gem on it, and check its attribute requirement first.`,
        gains: [],
      });
    }
    for (const s of character.skills.filter((s) => s.supports.length < 2)) {
      out.push({
        id: `support-${s.name}`,
        group: "skill",
        title: `Add a support to ${s.name}`,
        why: `It has ${s.supports.length || "none"}. Every skill gem starts with 2 support sockets.`,
        gains: [],
      });
    }
    const idle = character.stats.SpiritUnreserved ?? 0;
    if (idle >= 30) {
      out.push({
        id: "spirit",
        group: "skill",
        title: `Use your ${Math.round(idle)} spare Spirit`,
        why: "It is enough for another persistent buff.",
        gains: [],
      });
    }
  }

  // 5. quality, small but nearly free
  const rough = [...ARMOUR, "Set I main hand", "Set I off hand"].filter((s) => {
    const w = worn.get(s);
    return (
      w?.quality != null && w.quality < 20 && !w.corrupted && !replaced?.has(s)
    );
  });
  if (rough.length) {
    out.push({
      id: "quality",
      group: "cheap",
      title: "Bring gear you will keep to 20% quality",
      why: `Below 20%: ${rough.map(inText).join(", ")}. Scraps for armour, whetstones for weapons.`,
      gains: [],
    });
  }
  const order = { cheap: 0, gear: 1, skill: 2 };
  return out.sort((a, b) => order[a.group] - order[b.group]);
}

const RUNES: Record<Element, [string, number]> = {
  cold: ["Glacial Rune", 14],
  chaos: ["Soul Core of Tacati", 13],
  lightning: ["Storm Rune", 14],
  fire: ["Desert Rune", 14],
};

function target(
  slot: string,
  base: Res,
  weights: Record<string, number>,
  rolls: ReturnType<typeof cheapRolls>,
) {
  if (CATEGORY[slot] === ItemCategory.Dagger) {
    // half-decent rolls on three mods the build asks for
    return {
      els: [] as Element[],
      mods: [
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
  const els = ELEMENTS.filter((el) => worth(el) > 0.3)
    .sort((a, b) => worth(b) - worth(a))
    .slice(0, 2);
  const mods = els.map((el) => mod(RES_KEY[el], roll(el), 0.6));
  mods.push(mod("life", rolls.life, 0.4));
  if (slot === "Boots")
    mods.push(mod("moveSpeed", rolls.speed, rolls.speed / 35));
  return { mods, els };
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

function wantFor(
  slot: string,
  els: Element[],
  mods: ScoredMod[],
  rolls: ReturnType<typeof cheapRolls>,
): Want {
  const stat = (key: string, min: number): WantedStat => ({
    key,
    label: STAT_LABELS[key],
    min,
  });
  const category = CATEGORY[slot];
  if (category === ItemCategory.Dagger) {
    return {
      slot,
      category,
      must: [],
      anyMin: 2,
      any: [
        stat("physPct", 70),
        stat("critChance", 25),
        stat("attackSpeed", 8),
        stat("meleeLevel", 1),
        stat("critDamage", 14),
      ],
    };
  }
  // a little under the target, so that the search does not come back empty
  const min = (el: Element) =>
    Math.floor((el === "chaos" ? rolls.chaos : rolls.ele) * 0.8);
  const must = els.slice(0, 1).map((el) => stat(RES_KEY[el], min(el)));
  if (slot === "Boots") must.push(stat("moveSpeed", rolls.speed - 5));
  const any = els.slice(1).map((el) => stat(RES_KEY[el], min(el)));
  any.push(stat("life", Math.floor(rolls.life * 0.7)));
  if (!must.length) must.push(any.pop()!);
  return { slot, category, must, any, anyMin: 1 };
}
