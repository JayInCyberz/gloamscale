// What the names read off the screen are worth: drops on the ground, and the
// rewards of an Expedition Remnant with the runes they need.
import type { ScreenLabel, ScreenRead } from "../../../../ipc/types";
import type { Element, GloamConfig } from "./config";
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
function distance(a: string, b: string, max: number): number {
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
  const key = plain(text);
  if (key.length < 3) return null;
  const exact = book.names.get(key);
  if (exact) return exact;
  const max = Math.floor(key.length / 7);
  if (!max) return null;
  let best: { name: string; ex: number | null } | null = null;
  let least = max + 1;
  let ties = 0;
  for (const [k, v] of book.names) {
    // "Level 19" is not a slip for "Level 18"
    if (digits(k) !== digits(key)) continue;
    const d = distance(key, k, max);
    if (d < least) [best, least, ties] = [v, d, 1];
    else if (d === least && d <= max) ties++;
  }
  return ties === 1 ? best : null;
}

/** "6x Regal Orb" to 6 and the name. A slip like "Ix" or "lx" is a one. */
export function splitStack(text: string): { stack: number; name: string } {
  const m = /^\W*([0-9]{1,3}|[Il|])\s?[xX]\s+(\S.*)$/.exec(text.trim());
  if (!m) return { stack: 1, name: text.trim() };
  return { stack: Number(m[1]) || 1, name: m[2] };
}

export type Tone = "best" | "good" | "low";

export interface PriceTag {
  /** place in the game window, 0 to 1 */
  x: number;
  y: number;
  name: string;
  /** in exalted, for the whole stack; null = nothing to go by */
  ex: number | null;
  /** worded instead of a price */
  text?: string;
  stack: number;
  tone: Tone;
  notes: RuneNote[];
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
  return null;
}

export interface Answer {
  kind: ScreenRead["kind"];
  tags: PriceTag[];
  /** labels read, priced or not */
  read: number;
  /** a safer reward, when the best one is dangerous for you */
  safer: PriceTag | null;
}

type Colour = [number, number, number];
/** The game's orange, as text or as the label's own colour */
const isUnique = (l: ScreenLabel) =>
  [l.ink, l.back].some((c) => c != null && near(c, [188, 96, 37]));
const near = (a: Colour, b: Colour) =>
  a.every((v, i) => Math.abs(v - b[i]) <= 32);

export function priceScreen(
  read: ScreenRead,
  book: Book,
  minSellEx: number,
  res: GloamConfig["res"],
  /** the highest waystone tier you run */
  tier = 0,
): Answer {
  const remnant = read.kind === "remnant";
  const tags = read.labels.flatMap((l): PriceTag[] => {
    const { stack, name } = splitStack(l.text);
    const hit = findName(name, book);
    const at = { x: l.x1, y: (l.y0 + l.y1) / 2, stack };
    const notes = remnant ? runeNotes(l.runes ?? [], res) : [];
    if (hit?.ex != null) {
      const ex = hit.ex * stack;
      const tone = ex >= minSellEx ? "good" : "low";
      return [{ ...at, name: hit.name, ex, tone, notes }];
    }
    if (remnant) {
      return [{ ...at, name: hit?.name ?? name, ex: null, tone: "low", notes }];
    }
    const juice = hit && !isUnique(l) ? juiceNote(hit.name, tier) : null;
    if (juice) {
      return [{ ...at, name: hit!.name, ex: null, notes, ...juice }];
    }
    const uniques =
      hit && isUnique(l) ? book.uniques.get(plain(hit.name)) : null;
    if (!uniques?.length) return [];
    const [top] = uniques;
    return [
      {
        ...at,
        name: top.name,
        ex: top.ex,
        text: uniques.length > 1 ? "up to" : undefined,
        tone: top.ex >= minSellEx ? "good" : "low",
        notes,
      },
    ];
  });

  const ranked = tags.filter((t) => t.ex != null).sort((a, b) => b.ex! - a.ex!);
  const [top] = ranked;
  if (top && (remnant || top.ex! >= minSellEx) && ranked.length > 1) {
    top.tone = "best";
  }
  const risky = (t: PriceTag) => t.notes.some((n) => n.risk);
  const safer =
    remnant && top && risky(top)
      ? (ranked.find((t) => !risky(t)) ?? null)
      : null;
  return { kind: read.kind, tags, read: read.labels.length, safer };
}

/** Waystones and tablets: a name alone has no price, but it says this much */
export function juiceNote(
  name: string,
  tier: number,
): { text: string; tone: Tone } | null {
  const t = Number(/^Waystone \(Tier (\d+)\)$/.exec(name)?.[1]);
  if (t) {
    if (!tier || t < tier) return null;
    return {
      text: t > tier ? `tier ${t}, above your maps` : `tier ${t}, your maps`,
      tone: "good",
    };
  }
  return / Tablet$/.test(name) || name === "Tablet"
    ? { text: "its lines decide, price check it", tone: "good" }
    : null;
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
