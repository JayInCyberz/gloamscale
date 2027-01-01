// What the names read off the screen are worth: the rewards of an Expedition
// Remnant with the runes they need, and the item under the cursor.
import type { ScreenLabel, ScreenRead } from "../../../../ipc/types";
import type { Element, GloamConfig } from "./config";
import type { RuneFit } from "./rune-fit";
import { goalOf } from "./suggest";

export interface Book {
  /** plain name to its spelling and price in exalted; null = known, no market price */
  names: Map<string, { name: string; ex: number | null }>;
  /** plain base name to the uniques on it, dearest first */
  uniques: Map<string, Array<{ name: string; ex: number }>>;
}

export const plain = (name: string) =>
  name.toLowerCase().replace(/[^a-z0-9]/g, "");

export function makeBook(
  known: Iterable<string>,
  priced: Iterable<{ name: string; ex: number }>,
  uniques: Iterable<{ name: string; base: string; ex: number }>,
): Book {
  const book: Book = { names: new Map(), uniques: new Map() };
  for (const name of known) book.names.set(plain(name), { name, ex: null });
  for (const p of priced) {
    if (p.ex > 0) book.names.set(plain(p.name), { name: p.name, ex: p.ex });
  }
  for (const { name, base, ex } of uniques) {
    const key = plain(base);
    const list = book.uniques.get(key) ?? [];
    const seen = list.find((u) => u.name === name);
    // versions of one unique: the cheaper is the likelier
    if (seen) seen.ex = Math.min(seen.ex, ex);
    else list.push({ name, ex });
    book.uniques.set(key, list);
  }
  for (const list of book.uniques.values()) list.sort((a, b) => b.ex - a.ex);
  return book;
}

/** Letters to change to get from a to b, or more than `max` */
export function distance(a: string, b: string, max: number): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    let least = i;
    for (let j = 1; j <= b.length; j++) {
      next[j] = Math.min(
        row[j] + 1,
        next[j - 1] + 1,
        row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1),
      );
      least = Math.min(least, next[j]);
    }
    if (least > max) return max + 1;
    row = next;
  }
  return row[b.length];
}

const digits = (s: string) => s.replace(/\D/g, "");

/** The one name this can be. Two that fit equally well count as none. */
export function findName(text: string, book: Book) {
  return nearestIn(text, book.names);
}

function nearestIn<T>(text: string, names: Map<string, T>): T | null {
  const key = plain(text);
  if (key.length < 3) return null;
  const exact = names.get(key);
  if (exact) return exact;
  const max = Math.floor(key.length / 7);
  if (!max) return null;
  let best: T | null = null;
  let least = max + 1;
  let ties = 0;
  for (const [k, v] of names) {
    // "Level 19" is not a slip for "Level 18"
    if (digits(k) !== digits(key)) continue;
    const d = distance(key, k, max);
    if (d < least) [best, least, ties] = [v, d, 1];
    else if (d === least && d <= max) ties++;
  }
  return ties === 1 ? best : null;
}

/** "6x Regal Orb" to 6 and the name. A slip like "Ix" or "lx" is a one, "1O" a ten. */
export function splitStack(text: string): { stack: number; name: string } {
  const m = /^\W*([0-9IlO|]{1,3})\s?[xX]\s*(\S.*)$/.exec(text.trim());
  if (!m) return { stack: 1, name: text.trim() };
  const n = m[1].replace(/[Il|]/g, "1").replace(/O/g, "0");
  return { stack: Number(n) || 1, name: m[2] };
}

/** Every reward a Remnant can offer, by plain name, with the stacks it comes in */
export type RewardTable = Map<
  string,
  { name: string; stacks: Array<{ count: number; runes: number }> }
>;

export function makeTable(
  rewards: Array<{ id: string; refReward: string; count: number }>,
): RewardTable {
  const table: RewardTable = new Map();
  for (const { id, refReward: name, count } of rewards) {
    const row = table.get(plain(name)) ?? { name, stacks: [] };
    // "4SlotGemcuttersPrism3" takes four runes
    row.stacks.push({ count, runes: parseInt(id) || 0 });
    table.set(plain(name), row);
  }
  return table;
}

/**
 * The reward a row is. Only what a Remnant can offer counts, so a slip can't
 * turn one into another item, and a stack that doesn't exist was misread.
 */
export function rewardIn(l: ScreenLabel, table: RewardTable, book: Book) {
  const { stack, name } = splitStack(l.text);
  const row = nearestIn(name, table);
  if (!row) {
    // a reward newer than the table; but "(Level 9)" may be a 19 cut short
    const hit = /\(level/i.test(name) ? null : book.names.get(plain(name));
    return { stack, name: hit?.name ?? name };
  }
  if (row.stacks.some((s) => s.count === stack)) {
    return { stack, name: row.name };
  }
  const size = l.runes?.length ?? 0;
  const fits = row.stacks.filter((s) => s.runes === size);
  // the smallest it can be, rather than a promise that is too good
  const counts = (fits.length ? fits : row.stacks).map((s) => s.count);
  return { stack: Math.min(...counts), name: row.name };
}

/** Why there is no price, in the player's words */
export function whyNone(name: string): string {
  if (/^uncut /i.test(name) && !/level/i.test(name)) {
    return "price depends on its level";
  }
  if (/unique /i.test(name)) return "a random unique";
  if (/random currency/i.test(name)) return "random currency";
  return "no market price";
}

/** What one of them is worth. `thin`: hardly any are sold, so don't count on it. */
export interface Worth {
  ex: number;
  thin: boolean;
}

export type Tone = "best" | "good" | "low";

export interface PriceTag {
  /** place in the game window, 0 to 1 */
  x: number;
  y: number;
  name: string;
  /** in exalted, for the whole stack; null = nothing to go by */
  ex: number | null;
  stack: number;
  tone: Tone;
  notes: RuneNote[];
  /** too few are sold for the price to mean much */
  thin?: boolean;
  /** what it does for your build */
  fit?: RuneFit | null;
  /** a permanent bonus: what it gives, and whether you took it before */
  boon?: { gives: string; have: boolean } | null;
  /** it sells for so much that it goes before the Boon beside it */
  beats?: true;
}

function uniqueNamed(text: string, book: Book) {
  const key = plain(text);
  for (const list of book.uniques.values()) {
    const hit = list.find((u) => plain(u.name) === key);
    if (hit) return hit;
  }
  return null;
}

/** The item under the cursor: the topmost line that is a name */
export function hovered(read: ScreenRead, book: Book) {
  for (const l of read.labels) {
    const { stack, name } = splitStack(l.text);
    const hit = uniqueNamed(name, book) ?? findName(name, book);
    if (hit) return { ...hit, stack, cost: read.cost ?? null, label: l };
  }
  // "Profane Waystone (Tier 9) of Buffering": the name sits between two others
  for (const l of read.labels) {
    const { stack, name } = splitStack(l.text);
    const hit = nameWithin(name, book);
    if (hit) return { ...hit, stack, cost: read.cost ?? null, label: l };
  }
  return null;
}

/** The longest name in a short line. A longer line is a sentence about it. */
function nameWithin(text: string, book: Book) {
  const words = text.split(/\s+/);
  if (words.length < 2 || words.length > 9) return null;
  // whole words only: every run of them, the longest first
  for (let n = words.length - 1; n > 0; n--)
    for (let i = 0; i + n <= words.length; i++) {
      const key = plain(words.slice(i, i + n).join(""));
      const hit = key.length >= 8 && book.names.get(key);
      if (hit) return hit;
    }
  return null;
}

export interface Answer {
  kind: ScreenRead["kind"];
  tags: PriceTag[];
  /** names read, priced or not */
  read: number;
  /** a safer reward, when the best one is dangerous for you */
  safer: PriceTag | null;
  /** the one that helps your character most, whatever it sells for */
  build: PriceTag | null;
  /** it costs less than half of what the best paying one brings in */
  buildCheap: boolean;
}

export interface RewardHelp {
  table: RewardTable;
  /** for one, by its full name */
  worth: (name: string) => Worth | null;
  fit: (name: string) => RuneFit | null;
  boon?: (name: string) => PriceTag["boon"];
  /** a reward that sells for this many exalted buys you more than a Boon gives */
  boonEx?: number;
}

/** The rewards of a Remnant: which one pays most, and which helps you most */
export function priceRewards(
  read: ScreenRead,
  book: Book,
  minSellEx: number,
  res: GloamConfig["res"],
  help: RewardHelp,
): Answer {
  const tags = read.labels.map((l): PriceTag => {
    const { stack, name } = rewardIn(l, help.table, book);
    const one = help.worth(name);
    const ex = one && one.ex * stack;
    const boon = help.boon?.(name) ?? null;
    return {
      x: l.x1,
      y: (l.y0 + l.y1) / 2,
      stack,
      name,
      ex,
      thin: one?.thin ?? false,
      tone:
        boon && !boon.have
          ? "good"
          : ex != null && !one!.thin && ex >= minSellEx
            ? "good"
            : "low",
      boon,
      notes: runeNotes(l.runes ?? [], res),
      fit: help.fit(name),
    };
  });
  // a price made by two or three sales is no reason to pick anything
  const ranked = tags
    .filter((t) => t.ex != null && !t.thin)
    .sort((a, b) => b.ex! - a.ex!);
  const [top] = ranked;
  // No orb buys a Boon, so it goes before whatever pays most. But the same Remnants
  // can offer Aldur's Legacy, which sold for some 280 divine on 1 January 2027.
  const boons = tags.filter((t) => t.boon && !t.boon.have);
  const dear = tags
    .filter((t) => t.ex != null && t.ex >= (help.boonEx ?? Infinity))
    .sort((a, b) => b.ex! - a.ex!)[0];
  if (boons.length && dear) {
    dear.tone = "best";
    dear.beats = true;
  } else if (boons.length) for (const t of boons) t.tone = "best";
  else if (ranked.length > 1) top.tone = "best";
  const risky = (t: PriceTag) => t.notes.some((n) => n.risk);
  // one worth next to nothing is no alternative
  const safer =
    top && risky(top)
      ? (ranked.find((t) => !risky(t) && t.ex! >= top.ex! / 4) ?? null)
      : null;
  const build = tags.reduce<PriceTag | null>(
    (best, t) => (t.fit && t.fit.points > (best?.fit?.points ?? 0) ? t : best),
    null,
  );
  const buildCheap =
    !!build &&
    build !== top &&
    build.ex != null &&
    !build.thin &&
    build.ex / build.stack < top.ex! / 2;
  return { kind: read.kind, tags, read: tags.length, safer, build, buildCheap };
}

export interface RuneNote {
  rune: string;
  text: string;
  /** dangerous for you, not only worth knowing */
  risk: boolean;
}

const TYPES: Record<string, Element[]> = {
  Fire: ["fire"],
  Volcanic: ["fire"],
  Cold: ["cold"],
  Lightning: ["lightning"],
  Electrocuting: ["lightning"],
  Toxic: ["chaos"],
  // explosions of all three when they die
  Celestial: ["fire", "cold", "lightning"],
};

/** What else the runes do that matters to a melee build that freezes */
const TRAITS: Record<string, string> = {
  Cyclonic: "lowers your resistances",
  Electrocuting: "can lock you in place",
  Celestial: "monsters explode on death",
  Toxic: "poison",
  Volcanic: "burning ground",
  Tempest: "can't be chilled",
  Momentum: "can't be slowed",
  Vision: "reflects curses",
  Bloodletting: "no life leech from them",
};
/** Good to pass on to the next Remnants */
const GAINS: Record<string, string> = {
  Opulent: "rarer monsters",
  Power: "stronger rune effects",
  Bond: "more rare monsters",
  Time: "monsters come back rarer",
  Death: "monsters merge into stronger ones",
  Oath: "extra monsters",
};
/** Worth a warning whatever your resistances, for a melee build */
const ALWAYS = new Set(["Electrocuting"]);

/** Dangers first, then what the passed-on rune is good for */
export function runeNotes(
  runes: NonNullable<ScreenLabel["runes"]>,
  res: GloamConfig["res"],
): RuneNote[] {
  const out: RuneNote[] = [];
  const low = (el: Element) => res[el] != null && res[el]! < goalOf(el) - 5;
  const all: Element[] = ["fire", "cold", "lightning", "chaos"];
  for (const { name, passed } of runes) {
    if (out.some((n) => n.rune === name)) continue;
    const short = (TYPES[name] ?? []).filter(low);
    // it lowers all of them, so any that is low already gets worse
    const gaps = name === "Cyclonic" ? all.filter(low) : short;
    const trait = TRAITS[name];
    if (gaps.length || ALWAYS.has(name)) {
      const have = gaps.map((el) => `${el} res ${res[el]}%`).join(", ");
      out.push({
        rune: name,
        text: [trait, have && `your ${have}`].filter(Boolean).join(", "),
        risk: true,
      });
    } else if (passed && (GAINS[name] || trait)) {
      out.push({
        rune: name,
        text: `passed on: ${GAINS[name] ?? trait}`,
        risk: false,
      });
    }
  }
  return out.sort((a, b) => Number(b.risk) - Number(a.risk));
}
