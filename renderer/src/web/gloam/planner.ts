// The build you are working towards, piece by piece. The build itself is the one
// you follow (guide and target tree), so every other page goes by it too. No Vue
// here, so the rules can be tested alone.
import { type ParsedItem, parseClipboard } from "@/parser";
import {
  type AimMod,
  aimMods,
  bestFor,
  type Choice,
  choicesFor,
  leastOf,
  type Rung,
  rungsFor,
} from "./aim";
import {
  type Element,
  ELEMENTS,
  RES_CAP,
  type GloamConfig,
  type GuideBuild,
  type GuidePiece,
  RES_KEY,
  resOf,
  type WornItem,
  wornFrom,
  weightOf,
} from "./build";
import { pieceOf } from "./guide";
import { settleRolls } from "./pob";
import {
  type Base,
  baseOf,
  basesFor,
  bestBase,
  bothHands,
  itemClassOf,
  kindsIn,
  textOf,
  type Unique,
  uniqueNamed,
} from "./pieces";
import { baseClass, KITS } from "./kit";
import { WEAPON_KINDS } from "./weapons";
import { ItemCategory } from "@/parser/meta";

export interface Spot {
  slot: string;
  /** where it is in the game's inventory */
  area: string;
}
const BODY: Spot[] = [
  { slot: "Helmet", area: "helmet" },
  { slot: "Amulet", area: "amulet" },
  { slot: "Body armour", area: "body" },
  { slot: "Left ring", area: "ring1" },
  { slot: "Right ring", area: "ring2" },
  { slot: "Gloves", area: "gloves" },
  { slot: "Belt", area: "belt" },
  { slot: "Boots", area: "boots" },
];
export type Hands = "I" | "II" | "III";
export const spotsFor = (set: Hands): Spot[] => [
  { slot: `Set ${set} main hand`, area: "main" },
  { slot: `Set ${set} off hand`, area: "off" },
  ...BODY,
];
export const SLOTS = [...spotsFor("I"), ...spotsFor("II").slice(0, 2)].map(
  (s) => s.slot,
);

// ------------------------------------------------------------- one item

export interface Card {
  name: string;
  base: string;
  rarity: string;
  itemLevel?: number;
  /** quality, armour, damage and the like */
  numbers: string[];
  enchants: string[];
  runes: string[];
  implicits: string[];
  explicits: string[];
  flags: string[];
}
const FLAG = /^(Corrupted|Mirrored|Sanctified|Unidentified|Twice Corrupted)$/;
/** An item's copied text, sorted out for reading */
export function cardOf(text: string): Card {
  const parts = text
    .replace(/\r/g, "")
    .split(/\n-{8}\n/)
    .map((p) => p.split("\n").filter(Boolean));
  const [head = [], ...rest] = parts;
  const rarity = /^Rarity: (.+)$/m.exec(text)?.[1].trim() ?? "";
  const at = head.findIndex((l) => l.startsWith("Rarity: "));
  const [name = "", base = ""] = head.slice(at + 1);
  const card: Card = {
    name,
    base: base || name,
    rarity,
    numbers: [],
    enchants: [],
    runes: [],
    implicits: [],
    explicits: [],
    flags: [],
  };
  let mods = false;
  for (const part of rest) {
    for (const raw of part) {
      const line = raw.replace(/(\d)\([^)]*\d[^)]*\)/g, "$1").trim();
      const level = /^Item Level: (\d+)/.exec(line)?.[1];
      if (level) {
        card.itemLevel = Number(level);
        mods = true;
      } else if (
        line.startsWith("{") ||
        /^(Requires|Sockets|Note):?/.test(line)
      ) {
        // a heading of the game's, or something the card shows elsewhere
        if (line.startsWith("{")) mods = true;
      } else if (/ \(implicit\)$/.test(line))
        card.implicits.push(line.replace(/ \(implicit\)$/, ""));
      else if (/ \(rune\)$/.test(line))
        card.runes.push(line.replace(/ \(rune\)$/, ""));
      else if (/ \(enchant\)$/.test(line))
        card.enchants.push(line.replace(/ \(enchant\)$/, ""));
      else if (FLAG.test(line)) card.flags.push(line);
      else if (mods)
        card.explicits.push(
          line.replace(/ \((desecrated|fractured|crafted)\)$/, ""),
        );
      else if (/^[A-Z][\w ]+: /.test(line)) card.numbers.push(line);
    }
  }
  return card;
}
/** What you wear, also when only its mods were kept */
export const cardOfWorn = (w: WornItem): Card =>
  w.text
    ? cardOf(w.text)
    : {
        name: w.name,
        base: w.base ?? "",
        rarity: w.rarity ?? "",
        numbers: w.quality ? [`Quality: +${w.quality}%`] : [],
        enchants: [],
        runes: [],
        implicits: [],
        explicits: w.mods.map((m) => m.text).filter(Boolean),
        flags: w.corrupted ? ["Corrupted"] : [],
      };

/** without its text only what was compared is left of an older build */
export const cardOfPiece = (p: GuidePiece): Card =>
  p.text
    ? cardOf(p.text)
    : {
        name: p.name,
        base: p.base,
        rarity: p.rarity,
        numbers: [],
        enchants: [],
        runes: [],
        implicits: [],
        explicits: [],
        flags: [],
      };

const parsed = new Map<string, ParsedItem | null>();
export function readItem(text: string): ParsedItem | null {
  let it = parsed.get(text);
  if (it === undefined) {
    const r = parseClipboard(text);
    it = r.isOk() ? r.value : null;
    if (parsed.size > 300) parsed.clear();
    parsed.set(text, it);
  }
  return it;
}
/** The kind of base under a piece; what is compared keeps a unique's name only */
export const kindOfPiece = (p: GuidePiece): string | null =>
  (baseOf(p.base) ?? baseOf(p.text ? cardOf(p.text).base : ""))?.kind ??
  uniqueNamed(p.name)?.kind ??
  null;
/** A planned piece as if you wore it, to compare it with what you do */
export function asWorn(p: GuidePiece): WornItem | null {
  const item = p.text ? readItem(p.text) : null;
  return item && wornFrom(item, p.slot);
}
export function pieceFrom(item: ParsedItem, slot: string): GuidePiece {
  return {
    ...pieceOf(wornFrom(item, slot)),
    text: item.rawText,
    own: true,
  };
}
const fromText = (text: string | null, slot: string) => {
  const item = text ? readItem(text) : null;
  return item && pieceFrom(item, slot);
};

/** A rare with these mods, at the middle of their rolls */
export function rarePiece(
  slot: string,
  base: string,
  mods: AimMod[],
  extra: string[] = [],
  name = "Planned piece",
): GuidePiece | null {
  return fromText(
    textOf({
      rarity: "Rare",
      name,
      base,
      implicits: baseOf(base)?.implicits ?? [],
      explicits: [
        ...mods.flatMap((m) => m.shown.map((line) => ({ line, kind: m.side }))),
        ...extra.map((line) => ({ line })),
      ],
    }),
    slot,
  );
}
export const uniquePiece = (slot: string, u: Unique): GuidePiece | null =>
  fromText(
    textOf({
      rarity: "Unique",
      name: u.name,
      base: u.base,
      implicits: u.implicits,
      explicits: u.explicits.map((line) => ({ line })),
    }),
    slot,
  );

// ------------------------------------------------------------- the ladder

/** What you are after in a slot, ready to look for or to craft */
export interface Aim {
  slot: string;
  base: string;
  itemClass: string;
  mods: AimMod[];
  /** what no orb brings */
  rest: string[];
  rungs: Rung[];
  choices: Choice[];
  itemLevel: number;
  /** the aim is a unique, and this rare is what does the job until then */
  until?: string;
}

/** your most wanted mods first, since the steps on the way take the first few */
export function byWeight(
  mods: AimMod[],
  weights: Record<string, number>,
): AimMod[] {
  const worth = (m: AimMod) =>
    m.lines.reduce(
      (a, l) =>
        a +
        (l.els.length
          ? l.els.reduce((b, el) => b + (weights[RES_KEY[el]] ?? 0), 0)
          : l.key
            ? weightOf(l, weights)
            : 0) *
          l.quality,
      0,
    );
  return [...mods].sort((a, b) => worth(b) - worth(a));
}

function aimWith(
  slot: string,
  base: string,
  found: { mods: AimMod[]; rest: string[] },
  weights: Record<string, number>,
): Aim {
  const itemClass = itemClassOf(base);
  const mods = byWeight(found.mods, weights);
  return {
    slot,
    base,
    itemClass,
    mods,
    rest: found.rest,
    rungs: rungsFor(mods),
    choices: choicesFor(base, itemClass),
    itemLevel: Math.max(75, ...mods.map((m) => m.level)),
  };
}
export function aimOf(
  p: GuidePiece,
  weights: Record<string, number>,
): Aim | null {
  if (p.rarity === "Unique" || !p.text || !baseOf(p.base)) return null;
  const lines = cardOf(p.text).explicits;
  return aimWith(
    p.slot,
    p.base,
    aimMods(p.base, itemClassOf(p.base), lines),
    weights,
  );
}

/** Your resistances with nothing in that slot; at the end of the game you start at -60% */
export function resBeside(
  slot: string,
  gear: GuidePiece[],
  bonus: Partial<Record<Element, number>> = {},
): Record<Element, number> {
  const others = gear.filter((g) => g.slot !== slot && !/^Set II/.test(g.slot));
  return Object.fromEntries(
    ELEMENTS.map((el) => [
      el,
      (el === "chaos" ? 0 : -60) +
        (bonus[el] ?? 0) +
        others.reduce((a, g) => {
          const w = asWorn(g);
          return a + (w ? resOf(w.mods, el) + (w.runes?.[el] ?? 0) : 0);
        }, 0),
    ]),
  ) as Record<Element, number>;
}

/** Which kind of item belongs in a slot, by what is there or by the class */
export function kindIn(
  slot: string,
  build: Pick<GuideBuild, "className"> & { gear: GuidePiece[] },
): string | null {
  const all = kindsIn(slot);
  if (all.length === 1) return all[0];
  const at = build.gear.find((g) => g.slot === slot);
  const now = at && kindOfPiece(at);
  if (now) return now;
  const kit = KITS[baseClass(build.className)];
  const kinds = (kit?.weapons ?? ["Dagger"]).map((w) =>
    w === "Warstaff" ? "Quarterstaff" : w === "Shield" ? "Tower Shield" : w,
  );
  const [main] = kinds;
  if (/main hand$/.test(slot)) return main;
  const set = slot.replace(" off hand", "");
  const inMain = build.gear.find((g) => g.slot === `${set} main hand`);
  const holds = inMain ? kindOfPiece(inMain) : main;
  if (holds === "Bow") return "Quiver";
  if (holds && bothHands(holds)) return null;
  return (
    kinds.slice(1).find((k) => all.includes(k)) ??
    (all.includes(main) ? main : null)
  );
}

/** the kinds of weapon the build holds, or would be given */
const handsOf = (
  build: Pick<GuideBuild, "className"> & { gear: GuidePiece[] },
) =>
  ["Set I main hand", "Set I off hand"].flatMap((s) => {
    const k = kindIn(s, build);
    return k ? [k] : [];
  });

/** At the end every elemental resistance has to be at its cap, whatever you weigh */
export const capsFirst = <T extends Pick<GloamConfig, "weights">>(
  cfg: T,
): T => ({
  ...cfg,
  weights: {
    ...cfg.weights,
    ...Object.fromEntries(
      (["cold", "lightning", "fire"] as const).map((el) => [
        RES_KEY[el],
        Math.max(4, cfg.weights[RES_KEY[el]] ?? 0),
      ]),
    ),
  },
});
/** what a base gives without any mod */
export function builtIn(base: Base): Partial<Record<Element, number>> {
  const text = settleRolls(base.implicits.join("\n"));
  const out: Partial<Record<Element, number>> = {};
  for (const el of ELEMENTS) {
    const name = el[0].toUpperCase() + el.slice(1);
    const own = new RegExp(`(\\d+)% to ${name} Resistance`).exec(text)?.[1];
    if (own) out[el] = Number(own);
  }
  return out;
}
/** the plain ring with the resistance you lack most; none once all are capped */
function ringFor(res: Record<Element, number>, level: number): Base | null {
  const [low] = (["cold", "lightning", "fire"] as const)
    .filter((el) => res[el] < RES_CAP)
    .sort((a, b) => res[a] - res[b]);
  return (
    (low &&
      basesFor("Ring").find((b) => b.level <= level && builtIn(b)[low])) ||
    null
  );
}

/** The rare that would fit you best in a slot, by your priorities */
export function bestPiece(
  slot: string,
  build: { className: string; gear: GuidePiece[]; level: number },
  cfg: Pick<GloamConfig, "weights" | "useCaps">,
  bonus?: Partial<Record<Element, number>>,
): GuidePiece | null {
  const kind = kindIn(slot, build);
  if (!kind) return null;
  const res = resBeside(slot, build.gear, bonus);
  const base =
    (kind === "Ring" && ringFor(res, build.level)) ||
    bestBase(kind, build.className, build.level, handsOf(build));
  if (!base) return null;
  const built = builtIn(base);
  for (const el of ELEMENTS) res[el] += built[el] ?? 0;
  const mods = bestFor(
    base.name,
    ITEM_CLASS(base.name),
    82,
    capsFirst(cfg),
    res,
  );
  return rarePiece(
    slot,
    base.name,
    mods,
    [],
    `Best ${base.kind.toLowerCase()}`,
  );
}
const ITEM_CLASS = itemClassOf;

/** The piece for the middle of the way: fewer of the mods, and lower tiers */
export function wayPiece(aim: Aim): GuidePiece | null {
  const rung = aim.rungs.find((r) => r.id === "good");
  if (!rung) return null;
  const mods = aim.mods
    .slice(0, rung.need)
    .map((m) => leastOf(m, rung, aim.choices));
  return rarePiece(aim.slot, aim.base, mods, [], "On the way");
}
/** Until you have a unique, a rare does the job */
export function untilUnique(
  p: GuidePiece,
  build: { className: string; gear: GuidePiece[]; level: number },
  cfg: Pick<GloamConfig, "weights" | "useCaps">,
): Aim | null {
  const best = bestPiece(p.slot, build, cfg);
  const aim = best && aimOf(best, cfg.weights);
  return aim && { ...aim, until: p.name };
}

const PLAIN_KINDS: Record<string, ItemCategory> = {
  "Helmet": ItemCategory.Helmet,
  "Body Armour": ItemCategory.BodyArmour,
  "Gloves": ItemCategory.Gloves,
  "Boots": ItemCategory.Boots,
  "Amulet": ItemCategory.Amulet,
  "Ring": ItemCategory.Ring,
  "Belt": ItemCategory.Belt,
};
/** the parser's name of a kind, which the trade search goes by */
export const categoryFor = (kind: string): ItemCategory | null =>
  PLAIN_KINDS[kind] ??
  (Object.keys(WEAPON_KINDS).find((c) => WEAPON_KINDS[c][0] === kind) as
    ItemCategory | undefined) ??
  null;

// ------------------------------------------------------------- what to do

export interface Verdict {
  kind: "have" | "craft" | "buy" | "look" | "save" | "half";
  title: string;
  why: string;
}
/** Crafting has to be clearly cheaper: it can run dry long before the average */
export const CRAFT_IF = 0.7;
export function verdictOf(a: {
  have: number;
  need: number;
  /** what crafting one comes to; null when no way works */
  craft: number | null;
  /** what a bad run of luck costs */
  stopAt: number;
  /** what the cheapest good one costs; null when none was found */
  buy: number | null;
  searched: boolean;
  half: boolean;
  budget: number;
  ssf: boolean;
  fmt: (ex: number) => string;
}): Verdict {
  const { craft, buy, budget, fmt } = a;
  if (a.have >= a.need)
    return {
      kind: "have",
      title: "You have this",
      why: `What you wear has ${a.have} of these mods already. Go for the next step.`,
    };
  if (a.ssf) {
    return craft == null
      ? {
          kind: "save",
          title: "Wait for a drop",
          why: "No way of crafting it works more than 1 in 200 times. Pick up this base when you see it and check what is on it.",
        }
      : {
          kind: "craft",
          title: "Craft it",
          why: `You play self-found, so crafting is the way. It takes orbs worth about ${fmt(craft)}, bases included.`,
        };
  }
  if (buy != null && (craft == null || craft >= buy * CRAFT_IF)) {
    if (buy > budget)
      return {
        kind: "save",
        title: "Save up for it",
        why: `The cheapest one costs ${fmt(buy)}, over your limit of ${fmt(budget)} a piece. ${craft == null ? "Crafting it is a lottery." : `Crafting it comes to about ${fmt(craft)}, which is no clear saving.`} Take the step below first.`,
      };
    return {
      kind: "buy",
      title: "Buy it",
      why:
        craft == null
          ? `One costs ${fmt(buy)}. No way of crafting it works more than 1 in 200 times.`
          : `One costs ${fmt(buy)} and is certain. Crafting comes to about ${fmt(craft)} on average, and can cost ${fmt(a.stopAt)} with bad luck.`,
    };
  }
  if (buy != null)
    return {
      kind: craft! > budget ? "save" : "craft",
      title: craft! > budget ? "Save up, then craft it" : "Craft it",
      why: `Crafting comes to about ${fmt(craft!)} on average and buying one costs ${fmt(buy)}.${craft! > budget ? ` Both are over your limit of ${fmt(budget)} a piece.` : ""}`,
    };
  if (craft == null)
    return a.half
      ? {
          kind: "half",
          title: "Buy one that is half done, or buy it finished",
          why: "From a white base no way works more than 1 in 200 times. An item that has most of the mods already is a real start.",
        }
      : {
          kind: "look",
          title: "Buy it finished",
          why: "No way of crafting it works more than 1 in 200 times.",
        };
  const cap = fmt(craft / CRAFT_IF);
  if (a.searched)
    return {
      kind: craft > budget ? "save" : "craft",
      title: craft > budget ? "Take the step below first" : "Craft it",
      why: `None of the cheapest listings is good enough. Crafting comes to about ${fmt(craft)} on average.`,
    };
  return craft > budget
    ? {
        kind: "look",
        title: "Look for one before you craft",
        why: `Crafting comes to about ${fmt(craft)} on average, over your limit of ${fmt(budget)} a piece. A finished one for up to ${cap} is the better deal.`,
      }
    : {
        kind: "look",
        title: "Look for one first, craft if it is dear",
        why: `Pay up to ${cap} for a finished one. If they cost more, craft it for about ${fmt(craft)} on average.`,
      };
}

type Needed = "str" | "dex" | "int" | "spirit";
export type AttrMap = Partial<Record<Needed, number>>;
/** what the build needs and has of each, with its gear on */
export type Wants = Partial<Record<Needed, { need: number; have: number }>>;
const NEEDED: Needed[] = ["str", "dex", "int", "spirit"];
const STAT_NAME = { str: "Str", dex: "Dex", int: "Int" } as const;
/** enough for a ring or an amulet to roll what the build lacks */
export const LACK_WEIGHT = 4;

/** the attributes the engine says the build needs, and the Spirit its buffs ask for */
export function wantsOf(
  at: Record<"Str" | "Dex" | "Int", { need: number; have: number }>,
  st?: { spirit: number; spiritLeft: number },
): Wants {
  const out: Wants = {};
  for (const a of ["str", "dex", "int"] as const) {
    const x = at[STAT_NAME[a]];
    if (x) out[a] = { need: x.need, have: x.have };
  }
  if (st && st.spirit - st.spiritLeft > 0)
    out.spirit = { need: st.spirit - st.spiritLeft, have: st.spirit };
  return out;
}

/** what a planned piece gives of each attribute, and flat Spirit */
export function attrsOf(p: GuidePiece): AttrMap {
  const out: AttrMap = {};
  const add = (k: Needed, n: number) => (out[k] = (out[k] ?? 0) + n);
  for (const m of asWorn(p)?.mods ?? []) {
    if (m.key === "allAttr")
      for (const a of ["str", "dex", "int"] as const) add(a, m.value);
    else if (m.key === "spirit") {
      if (/to Spirit$/.test(m.text)) add("spirit", m.value);
    } else if (m.key === "str" || m.key === "dex" || m.key === "int")
      add(m.key, m.value);
  }
  return out;
}

/**
 * The best piece for each slot, twice round so each piece knows what the
 * others give. What the build lacks weighs more until the new pieces make
 * it up, and what a replaced piece gave has to be made up too.
 */
export function fillSlots(
  slots: string[],
  wants: Wants,
  now: (slot: string) => GuidePiece | null | undefined,
  pick: (slot: string, weights: GloamConfig["weights"]) => GuidePiece | null,
  weights: GloamConfig["weights"],
): Map<string, GuidePiece> {
  // short of, once the pieces to be replaced are off
  const short: AttrMap = {};
  for (const k of NEEDED) {
    const w = wants[k];
    if (w) short[k] = w.need - w.have;
  }
  for (const slot of slots) {
    const old = now(slot);
    const g = old ? attrsOf(old) : {};
    for (const k of NEEDED) if (wants[k]) short[k]! += g[k] ?? 0;
  }
  const out = new Map<string, GuidePiece>();
  const left = (k: Needed, but: string) =>
    (short[k] ?? 0) -
    [...out].reduce(
      (n, [s, p]) => n + (s === but ? 0 : (attrsOf(p)[k] ?? 0)),
      0,
    );
  for (const slot of [...slots, ...slots]) {
    const w = { ...weights };
    for (const k of NEEDED)
      if (left(k, slot) > 0) w[k] = Math.max(w[k] ?? 0, LACK_WEIGHT);
    const p = pick(slot, w);
    if (p) out.set(slot, p);
  }
  return out;
}
