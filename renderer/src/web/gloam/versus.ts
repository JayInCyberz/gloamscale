// Your item beside the listings nearest to it, number by number, and what the
// weaker and the better ones ask. No Vue here, so it can be tested alone.
import { ItemCategory, ParsedItem } from "@/parser";
import { WEAPON } from "@/parser/meta";
import type { PricingResult } from "@/web/price-check/trade/pathofexile-trade";
import { FRESH, REPLACEABLE, scoreLine } from "./build";
import {
  inHeader,
  Likeness,
  presetOf,
  PROPERTY,
  theirs,
  traitsOf,
  Wide,
} from "./pricer";

export interface VersusRow {
  name: string;
  mine: string;
  cells: Array<{
    text: string;
    /** how much more yours has, empty when it is the same */
    off: string;
    side: "ahead" | "behind" | "even";
  }>;
}
export interface Versus {
  wide: Wide | "";
  cols: Array<{ price: string; age: string; old: boolean; side: string }>;
  rows: VersusRow[];
  /** where that puts yours, in a sentence or two */
  say: string;
}

/** in the points of the traits; a good resistance has about four */
const SAME = 1.5;
const MOST_COLS = 4;
const MOST_ROWS = 9;

/** "#% to Cold Resistance" to its name and what comes after the number */
export function nameLine(ref: string): { name: string; unit: string } {
  const adds = /^Adds # to # (.+)$/.exec(ref);
  if (adds) return { name: `Added ${adds[1]}`, unit: "" };
  const m = /^[+-]?#(%?) ?(?:to |increased )?(.+)$/.exec(ref);
  const name = (m ? m[2] : ref).replace(/#%? ?/g, "").trim();
  return {
    name: name[0].toUpperCase() + name.slice(1),
    unit: m?.[1] ?? (/#%/.test(ref) ? "%" : ""),
  };
}

const say = (n: number) => String(Math.round(n * 10) / 10);

interface Line {
  name: string;
  unit: string;
  value: number;
  /** how much a buyer cares */
  pull: number;
}
/** Mods that add up to one number are one line. Runes are not the item's own. */
function linesOf(item: ParsedItem, header: boolean): Map<string, Line> {
  const isWeapon = item.category != null && WEAPON.has(item.category);
  const itemClass = /^Item Class: (.+)$/m.exec(item.rawText)?.[1].trim() ?? "";
  const out = new Map<string, Line>();
  for (const mod of item.newMods) {
    if (REPLACEABLE.has(mod.info.type)) continue;
    mod.stats.forEach(({ stat, roll }, i) => {
      // counted in the damage or defence already
      if (header && inHeader(stat.ref, item)) return;
      const value = roll?.value ?? 0;
      const line = stat.ref.replace(/#/g, say(value));
      const s = scoreLine(itemClass, isWeapon, stat.ref, value, {
        line,
        shown: line,
        second: i > 0,
      });
      const had = out.get(stat.ref);
      out.set(stat.ref, {
        ...nameLine(stat.ref),
        value: (had?.value ?? 0) + value,
        pull: Math.max(had?.pull ?? 0, s.demand * s.quality),
      });
    });
  }
  return out;
}

const median = (list: number[]) => {
  const up = [...list].sort((a, b) => a - b);
  return up[up.length >> 1];
};
/** how far from yours, better or worse */
const gap = (l: Likeness) => Math.abs(l.more) + (1 - l.like) * 8;
const sideOf = (l: Likeness) =>
  Math.abs(l.more) < SAME ? "alike" : l.more > 0 ? "better" : "weaker";

export function versus(
  item: ParsedItem,
  listings: PricingResult[],
  likes: Map<string, Likeness> | undefined,
  wide: Wide | undefined,
  toEx: (n: number, currency: string) => number | null,
  fmt: (ex: number) => string,
): Versus | null {
  if (!likes) return null;
  const all = listings.flatMap((l) => {
    const like = likes.get(l.id);
    const ex = toEx(l.priceAmount, l.priceCurrency);
    if (!like || ex == null || l.isMine || l.gone) return [];
    const old = (l.age ?? 0) > FRESH;
    // yesterday's prices only when there are none of today
    return old && wide !== "week" ? [] : [{ l, like, ex, old }];
  });
  if (!all.length) return null;

  // the two nearest from each side, then whoever is near
  const near = [...all].sort((a, b) => gap(a.like) - gap(b.like));
  const pick = new Set([
    ...near.filter((c) => c.like.more < 0).slice(0, MOST_COLS / 2),
    ...near.filter((c) => c.like.more >= 0).slice(0, MOST_COLS / 2),
  ]);
  for (const c of near) if (pick.size < MOST_COLS) pick.add(c);
  const isMap = item.category === ItemCategory.Map;
  const own = traitsOf(item, presetOf(item, "").stats).filter(
    (t) => PROPERTY[t.id],
  );
  const mine = linesOf(item, own.length > 0);
  const cols = [...pick]
    .sort((a, b) => a.ex - b.ex)
    .flatMap((c) => {
      const it = theirs(c.l, item.category);
      return it
        ? [{ ...c, has: it.has, lines: linesOf(it.item, own.length > 0) }]
        : [];
    });
  if (!cols.length) return null;

  const cell = (a: number, b: number, unit: string): VersusRow["cells"][0] => {
    const d = Math.round((a - b) * 10) / 10;
    const close = Math.abs(d) < 0.05 * Math.max(Math.abs(a), Math.abs(b));
    return {
      text: b ? say(b) + unit : "none",
      off: d ? `${d > 0 ? "+" : "−"}${say(Math.abs(d))}` : "",
      side: !d || close ? "even" : d > 0 ? "ahead" : "behind",
    };
  };
  const rows: VersusRow[] = own
    // not every site answer has them for a waystone
    .filter((t) => cols.some((c) => c.has.has(t.id)))
    .map((t) => {
      const [name] = PROPERTY[t.id];
      return {
        name,
        mine: say(Math.round(t.value)),
        cells: cols.map((c) =>
          cell(Math.round(t.value), Math.round(c.has.get(t.id) ?? 0), ""),
        ),
      };
    });
  const refs = new Map<string, Line>();
  for (const m of [mine, ...cols.map((c) => c.lines)]) {
    for (const [ref, line] of m) {
      if ((refs.get(ref)?.pull ?? -1) < line.pull) refs.set(ref, line);
    }
  }
  const ranked = [...refs]
    // yours first when equal, and what nobody pays for goes last
    .sort(
      ([a, x], [b, y]) =>
        y.pull - x.pull || (mine.has(a) ? -1 : 0) - (mine.has(b) ? -1 : 0),
    )
    .slice(0, MOST_ROWS - rows.length);
  for (const [ref, { name, unit }] of ranked) {
    const a = mine.get(ref)?.value ?? 0;
    rows.push({
      name,
      mine: a ? say(a) + unit : "none",
      cells: cols.map((c) => cell(a, c.lines.get(ref)?.value ?? 0, unit)),
    });
  }

  return {
    wide: wide ?? "",
    cols: cols.map(({ l, ex, like, old }) => ({
      price: fmt(ex),
      age: l.relativeDate,
      old,
      side: isMap ? "" : sideOf(like),
    })),
    rows,
    say: isMap ? "" : between(all, fmt),
  };
}

/** What the weaker and the better ones ask, which is where yours belongs */
export function between(
  all: Array<{ like: Likeness; ex: number }>,
  fmt: (ex: number) => string,
): string {
  const ask = (side: string) => {
    const list = all.filter((c) => sideOf(c.like) === side).map((c) => c.ex);
    return list.length ? { n: list.length, ex: median(list) } : null;
  };
  const [weak, alike, good] = ["weaker", "alike", "better"].map(ask);
  const part = (a: { n: number; ex: number } | null, one: string) =>
    a ? `${a.n} ${one} ${a.n === 1 ? "asks" : "ask about"} ${fmt(a.ex)}` : "";
  const list = [
    part(weak, "weaker"),
    part(alike, "about as good"),
    part(good, "better"),
  ].filter(Boolean);
  const facts = `${list.join(", ")}.`;
  if (alike) return facts;
  if (weak && good) {
    return weak.ex < good.ex
      ? `${facts} Yours belongs in between.`
      : `${facts} The better ones are up for less, so don't ask more than they do.`;
  }
  return weak
    ? `${facts} Yours is better than all of them, so it can ask more.`
    : `${facts} Yours is weaker, so it has to ask less.`;
}
