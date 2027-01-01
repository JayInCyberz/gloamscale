// Learns from what you sold how far the app's prices are off, and corrects the
// next ones. No Vue here, so it can be tested alone.
//
// The app aims at a price that sells within about a day. So each listing of
// yours says something: one that went in an hour could have cost more, one that
// sat for three days was too dear. How fast things sell is taken to drop
// steadily as the price goes up; the numbers below are a rule of thumb. One sale
// proves little, so a correction starts small and grows with every sale.
import { ItemCategory, ParsedItem } from "@/parser";
import { WEAPON } from "@/parser/meta";
import type { PriceInfo } from "./build";
import type { Sale } from "./sales";

export type Kind =
  "weapon" | "armour" | "jewellery" | "jewel" | "map" | "other";
export const KIND: Record<Kind, string> = {
  weapon: "weapons and off-hands",
  armour: "armour",
  jewellery: "rings, amulets and belts",
  jewel: "jewels",
  map: "waystones and tablets",
  other: "other items",
};
const OF: Partial<Record<ItemCategory, Kind>> = {
  [ItemCategory.Helmet]: "armour",
  [ItemCategory.BodyArmour]: "armour",
  [ItemCategory.Gloves]: "armour",
  [ItemCategory.Boots]: "armour",
  [ItemCategory.Ring]: "jewellery",
  [ItemCategory.Amulet]: "jewellery",
  [ItemCategory.Belt]: "jewellery",
  [ItemCategory.Jewel]: "jewel",
  [ItemCategory.Quiver]: "weapon",
  [ItemCategory.TowerShield]: "weapon",
  [ItemCategory.CrestShield]: "weapon",
  [ItemCategory.Targe]: "weapon",
  [ItemCategory.Buckler]: "weapon",
  [ItemCategory.Focus]: "weapon",
  [ItemCategory.Waystone]: "map",
  [ItemCategory.Tablet]: "map",
};
export function kindOf(item: Pick<ParsedItem, "category">): Kind {
  const c = item.category;
  return (c && (WEAPON.has(c) ? "weapon" : OF[c])) || "other";
}

/** One stretch of time at one price */
export interface Lesson {
  kind: Kind;
  /** your price over the app's, in log */
  over: number;
  /** hours it was certainly still there */
  from: number;
  /** hours after which it was certainly gone; null when it didn't sell */
  to: number | null;
  at: number;
  /** few listings to go by, so the app's price was a guess */
  thin: boolean;
}

const HOUR = 36e5;
const DAY = 24 * HOUR;
/** by then a lesson counts next to nothing */
const OLD = 90 * DAY;
/** How fast things go at the right price: half of them within a day */
const PACE = Math.LN2 / 24;
/** 35% dearer sells at a third of the speed */
const STEEP = 0.3;
/** After three days on sale, more waiting says nothing new */
const LONG = 72;
/** What one lesson counts: items differ in more than their price */
const TRUST = 0.35;
/** Off by a quarter would be no surprise */
const WIDE = 0.25;
/** What a ring says about boots, next to what boots say */
const OTHERS = 0.3;
const LEAST = 0.6;
const MOST = 1.5;
/** Fewer than this many prove nothing */
export const ENOUGH = 3;

export function lessonsOf(sales: Sale[], league?: string): Lesson[] {
  return sales.flatMap((s) => {
    if (s.skip || !s.kind) return [];
    if (league && s.league && s.league !== league) return [];
    const base = { kind: s.kind, thin: Boolean(s.thin) };
    const out: Lesson[] = (s.tried ?? []).map((t) => ({
      ...base,
      over: t.over,
      from: t.hours,
      to: null,
      at: t.at,
    }));
    if (s.est && s.ex > 0) {
      const over = Math.log(s.ex / s.est);
      const seen = ((s.seenAt ?? s.pricedAt) - s.pricedAt) / HOUR;
      if (s.soldAt) {
        const to = (s.soldAt - s.pricedAt) / HOUR;
        const from = s.exact ? to : Math.min(seen, to);
        out.push({ ...base, over, from, to, at: s.soldAt });
      } else if (seen >= 6) {
        // nothing is known after the last look at it
        out.push({ ...base, over, from: seen, to: null, at: s.seenAt! });
      }
    }
    return out;
  });
}

/** How well a lesson fits, if the app's prices are off by `bias` */
function fits(l: Lesson, bias: number): number {
  const speed = PACE * Math.exp((bias - l.over) / STEEP);
  const from = Math.min(LONG, l.from);
  if (l.to == null) return -speed * from;
  const to = Math.max(0.25, Math.min(LONG, l.to));
  if (to - from < 0.25) return Math.log(speed) - speed * to;
  return Math.log(Math.exp(-speed * from) - Math.exp(-speed * to) + 1e-12);
}

function best(lessons: Lesson[], now: number, kind: Kind) {
  let top = -Infinity;
  let at = 0;
  for (let b = -0.8; b <= 0.8; b += 0.01) {
    let sum = -(b ** 2) / (2 * WIDE * WIDE);
    for (const l of lessons) {
      const old = 0.5 ** (Math.max(0, now - l.at) / (14 * DAY));
      const near = l.kind === kind ? 1 : OTHERS;
      sum += TRUST * old * near * (l.thin ? 0.5 : 1) * fits(l, b);
    }
    if (sum > top) [top, at] = [sum, b];
  }
  return at;
}

export interface Learned {
  /** times this, 1.1 = 10% more */
  factor: number;
  /** how many sold, and how many sat unsold at a price */
  sold: number;
  sat: number;
}
export interface Lore {
  all: Omit<Learned, "factor">;
  kinds: Record<Kind, Learned>;
}
/** `of`: the kind it comes from, "" for all you listed */
export type KindLesson = Learned & { of: string };

const sums = (list: Lesson[]) => ({
  sold: list.filter((l) => l.to != null).length,
  sat: list.filter((l) => l.to == null).length,
});
const factorOf = (bias: number) =>
  Math.round(100 * Math.min(MOST, Math.max(LEAST, Math.exp(bias)))) / 100;

export function learn(all: Lesson[], now: number): Lore {
  const lessons = all.filter((l) => now - l.at < OLD);
  const kinds = {} as Lore["kinds"];
  for (const kind of Object.keys(KIND) as Kind[]) {
    const mine = lessons.filter((l) => l.kind === kind);
    // a kind you never sold leans on the others, a little
    const bias = lessons.length ? best(lessons, now, kind) : 0;
    // but not against the little it says itself
    const own = mine.length ? best(mine, now, kind) : bias;
    kinds[kind] = {
      ...sums(mine),
      factor: bias * own < 0 ? 1 : factorOf(bias),
    };
  }
  return { all: sums(lessons), kinds };
}

/** What goes for this kind, or null while there is too little to go by */
export function lessonFor(lore: Lore, kind: Kind): KindLesson | null {
  const count = (l: { sold: number; sat: number }) => l.sold + l.sat;
  if (count(lore.all) < ENOUGH) return null;
  const own = lore.kinds[kind];
  if (Math.abs(own.factor - 1) < 0.03) return null;
  return count(own) >= ENOUGH
    ? { ...own, of: KIND[kind] }
    : { ...lore.all, factor: own.factor, of: "" };
}

export const percent = (factor: number) =>
  `${Math.abs(Math.round(100 * (factor - 1)))}%`;

/** Why the price moved, in one line */
export function sayLesson(l: KindLesson): string {
  const count = [
    l.sold && `${l.sold} sold`,
    l.sat && `${l.sat} that sat unsold`,
  ]
    .filter(Boolean)
    .join(" and ");
  const what = l.of ? `your own ${l.of}` : "everything you listed";
  return l.factor > 1
    ? `Raised ${percent(l.factor)}, because ${what} sold faster than expected (${count}).`
    : `Lowered ${percent(l.factor)}, because ${what} sold slower than expected (${count}).`;
}

/** The same price with your own sales in it */
export function withLesson(p: PriceInfo, lesson: KindLesson | null): PriceInfo {
  if (!lesson || p.source !== "listings") return p;
  // nobody pays more for yours than for a better one that is up for less
  const list = Math.min(
    p.list * lesson.factor,
    Math.max(p.list, p.cap ?? Infinity),
  );
  if (Math.abs(list / p.list - 1) < 0.02) return p;
  const factor = list / p.list;
  return {
    ...p,
    raw: p.list,
    list,
    quick: p.quick * factor,
    ...(p.span && {
      span: p.span.map((x) => x * factor) as [number, number],
    }),
    lesson: sayLesson({ ...lesson, factor }),
  };
}
