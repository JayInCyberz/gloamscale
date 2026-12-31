// What killed you. The game's log only says that you died and where. What did it
// stands in the game's own Death Summary (since 1.0): "Taken 592 Damage In 0.4
// Seconds", the damage of each type and how much of it you mitigated. Its
// wording is known from guides, not from a real screenshot, so anything that
// doesn't add up is left for you to fill in.
import type { SheetText, SheetWord } from "@ipc/types";
import { Element, ELEMENTS, GloamConfig, RES_CAP } from "./config";
import type { Suggestion } from "./suggest";

export const KINDS = [
  "physical",
  "fire",
  "cold",
  "lightning",
  "chaos",
] as const;
export type Kind = (typeof KINDS)[number];

export interface Death {
  id: string;
  at: number;
  char: string;
  level: number;
  /** "" when the log wasn't read */
  zone: string;
  area: number | null;
  /** damage by type, from the Death Summary */
  took: Partial<Record<Kind, number>>;
  /** how much of it was kept off, in % */
  kept: Partial<Record<Kind, number>>;
  /** the type you picked yourself */
  kind: Kind | null;
  seconds: number | null;
  hits: number | null;
  /** typed in by you: the summary shows names only on hover */
  who: string;
  /** resistances at the time */
  res: Partial<Record<Element, number>>;
}
export const KEEP = 60;
/** a summary read this soon after a death belongs to it */
export const SAME = 10 * 6e4;

export interface Summary {
  total: number | null;
  seconds: number | null;
  hits: number | null;
  took: Death["took"];
  kept: Death["kept"];
  /** the parts add up to the total */
  sure: boolean;
}

const numberIn = (t: string) => {
  const m = /^\(?(\d{1,3}(?:[,.]\d{3})+|\d+)\)?$/.exec(t);
  return m ? Number(m[1].replace(/[,.]/g, "")) : null;
};
const percentIn = (t: string) => {
  const m = /^\(?-?(\d{1,3})(?:\.\d+)?%\)?/.exec(t);
  return m ? Number(m[1]) : null;
};

/** The game writes "0.4". The point is easily lost, and only "04" gives it away. */
const secondsIn = (t: string) => {
  const m = /^(\d+)[.,](\d)/.exec(t);
  if (m) return Number(`${m[1]}.${m[2]}`);
  return /^0\d$/.test(t) ? Number(t) / 10 : null;
};

/** null when it is no Death Summary */
export function readSummary({ words, rows: lines }: SheetText): Summary | null {
  const mid = (w: SheetWord) => (w.y0 + w.y1) / 2;
  const rows: SheetWord[][] = [];
  for (const w of [...words].sort((a, b) => mid(a) - mid(b))) {
    const last = rows.at(-1)?.[0];
    if (last && mid(w) > last.y0 && mid(w) < last.y1) rows.at(-1)!.push(w);
    else rows.push([w]);
  }
  for (const r of rows) r.sort((a, b) => a.x0 - b.x0);
  const text = rows.map((r) => r.map((w) => w.text).join(" ")).join("\n");
  // a single line is read better than the whole page
  const head = [...lines, text]
    .map((t) => /([\d.,]+)\s+damage\s+in\s+([\d.,]+)\s+sec/i.exec(t))
    .find((m) => m);
  if (!head && !/death\s+summary/i.test(text)) return null;

  const took: Death["took"] = {};
  const kept: Death["kept"] = {};
  for (const [i, row] of rows.entries()) {
    for (const [at, w] of row.entries()) {
      const kind = KINDS.find(
        (k) => k === w.text.toLowerCase().replace(/[^a-z]/g, ""),
      );
      if (!kind || took[kind] != null) continue;
      // up to the next type on the same line, or straight below the name
      const next = row.findIndex(
        (x, j) =>
          j > at && (KINDS as readonly string[]).includes(x.text.toLowerCase()),
      );
      const right = row.slice(at + 1, next === -1 ? undefined : next);
      // below: what stands nearer to this name than to any other
      const middle = (x: SheetWord) => (x.x0 + x.x1) / 2;
      const names = row.filter((x) =>
        (KINDS as readonly string[]).includes(x.text.toLowerCase()),
      );
      const under = (rows[i + 1] ?? []).filter(
        (x) =>
          Math.abs(middle(x) - middle(w)) < (w.x1 - w.x0) * 1.5 &&
          names.every(
            (o) =>
              Math.abs(middle(x) - middle(w)) <=
              Math.abs(middle(x) - middle(o)),
          ),
      );
      const beside = right.some((x) => numberIn(x.text) != null);
      const part = beside ? right : under;
      const n = part.map((x) => numberIn(x.text)).find((x) => x != null);
      if (n == null) continue;
      took[kind] = n;
      const p = (beside ? right : [...right, ...under])
        .map((x) => percentIn(x.text))
        .find((x) => x != null);
      if (p != null && p <= 100) kept[kind] = p;
    }
  }
  const total = head ? numberIn(head[1].replace(/[.,]$/, "")) : null;
  const secs = head ? secondsIn(head[2]) : null;
  const sum = Object.values(took).reduce((a, b) => a + b, 0);
  const hits =
    /hits\s+taken\D{0,3}(\d+)/i.exec(text) ??
    /(\d+)\s+hits\s+taken/i.exec(text);
  return {
    total,
    seconds: secs,
    hits: hits ? Number(hits[1]) : null,
    took,
    kept,
    sure:
      total != null &&
      sum > 0 &&
      Math.abs(sum - total) <= Math.max(2, total * 0.03),
  };
}

/** Every type's share of one death, adding up to 1; {} when nobody knows */
export function shares(d: Death): Partial<Record<Kind, number>> {
  const sum = Object.values(d.took).reduce((a, b) => a + b, 0);
  if (sum > 0) {
    return Object.fromEntries(
      Object.entries(d.took).map(([k, n]) => [k, n / sum]),
    );
  }
  return d.kind ? { [d.kind]: 1 } : {};
}
export const mainKind = (d: Death): Kind | null =>
  (Object.entries(shares(d)).sort((a, b) => b[1] - a[1])[0]?.[0] as Kind) ??
  null;

export interface Pattern {
  /** deaths with a known type */
  known: number;
  all: number;
  kind: Kind;
  /** in how many of them it did the most */
  times: number;
  /** its part of all the damage, each death counting the same */
  share: number;
  /** over in under a second, or in one or two hits */
  burst: number;
  timed: number;
}
export function patternOf(deaths: Death[]): Pattern | null {
  const known = deaths.filter((d) => mainKind(d));
  if (!known.length) return null;
  const by = KINDS.map((kind) => ({
    kind,
    share: known.reduce((a, d) => a + (shares(d)[kind] ?? 0), 0) / known.length,
    times: known.filter((d) => mainKind(d) === kind).length,
  })).sort((a, b) => b.share - a.share);
  const timed = known.filter((d) => d.seconds != null || d.hits != null);
  return {
    ...by[0],
    known: known.length,
    all: deaths.length,
    timed: timed.length,
    burst: timed.filter(
      (d) =>
        (d.seconds != null && d.seconds < 1) || (d.hits != null && d.hits <= 2),
    ).length,
  };
}

export const cap = (s: string) => s && s[0].toUpperCase() + s.slice(1);
/** With only a few deaths it says so instead of calling it a pattern */
export function sayPattern(p: Pattern): string {
  if (p.known === 1)
    return `${cap(p.kind)} damage did it. One death is no pattern yet.`;
  if (p.known < 3)
    return `${cap(p.kind)} did the most damage so far. Two deaths are no pattern yet.`;
  if (p.times <= p.known / 3 || p.share < 0.35)
    return `No single type stands out in your last ${p.known}.`;
  return `${cap(p.kind)} did the most damage in ${p.times} of your last ${p.known} deaths.`;
}

export interface Fix {
  title: string;
  why: string;
  /** in exalted, null when it has to be searched for */
  ex: number | null;
  /** an offer or a rune with a name */
  link?: string;
  action: "none" | "search" | "bosses";
}
export interface Offered {
  name: string;
  slot: string;
  ex: number;
  /** what your resistance to the type would be with it, capped */
  to: number;
  link?: string;
}

/** Share less of the hits of this element */
const less = (from: number, to: number) =>
  1 - (100 - Math.min(RES_CAP, to)) / (100 - Math.min(RES_CAP, from));
/** below this it isn't worth the click */
const FELT = 0.04;

/** The cheapest thing that makes the next hit of this type clearly smaller */
export function cheapestFix(
  kind: Kind,
  p: Pattern | null,
  cfg: Pick<GloamConfig, "res">,
  steps: Suggestion[],
  offers: Offered[],
  priceOf: (name: string) => number | null | undefined,
): Fix {
  const quick = p && p.timed >= 2 && p.burst > p.timed / 2;
  if (kind === "physical") {
    return {
      title: quick
        ? "Get out of the big hits, then add life"
        : "Keep moving, then add evasion or life",
      why: quick
        ? "Most of it comes in one or two hits, and no resistance works against physical. The telegraphed ones can be learned."
        : "It comes in many smaller hits, and no resistance works against physical. Standing still is what makes them add up.",
      ex: 0,
      action: "bosses",
    };
  }
  const now = cfg.res[kind];
  if (now == null) {
    return {
      title: `Read in your ${kind} resistance first`,
      why: "Without it nothing can be worked out. Press the panel key on your character sheet.",
      ex: 0,
      action: "none",
    };
  }
  if (now >= RES_CAP) {
    return {
      title: `Your ${kind} resistance is full, so it isn't the gap`,
      why: "More life or energy shield, and staying out of the attack, is what is left.",
      ex: 0,
      action: "bosses",
    };
  }
  const words = (to: number) =>
    `Your ${kind} resistance goes from ${Math.round(now)}% to ${Math.round(Math.min(RES_CAP, to))}%, so ${kind} hits do about ${Math.round(less(now, to) * 100)}% less.`;
  const list: Fix[] = [
    ...steps.flatMap((s): Fix[] => {
      const g = s.gains.find((x) => x.el === kind);
      const each = s.buy ? priceOf(s.buy) : null;
      const ex = each && each * (s.count ?? 1);
      if (!g || !s.buy || ex == null) return [];
      const to = now + g.to - g.from;
      return less(now, to) < FELT
        ? []
        : [{ title: s.title, why: words(to), ex, action: "none" }];
    }),
    ...offers
      .filter((o) => less(now, o.to) >= FELT)
      .map((o): Fix => ({
        title: `${o.name} for your ${o.slot.toLowerCase()}`,
        why: words(o.to),
        ex: o.ex,
        link: o.link,
        action: "none",
      })),
  ].sort((a, b) => a.ex! - b.ex!);
  if (list[0]) return list[0];
  const gear = steps.find(
    (s) => s.want && s.gains.some((g) => g.el === kind && g.to > g.from),
  );
  return {
    title: gear?.title ?? `More ${kind} resistance on your next piece`,
    why: gear
      ? words(
          now +
            gear.gains.find((g) => g.el === kind)!.to -
            gear.gains.find((g) => g.el === kind)!.from,
        )
      : `Every 10% takes about ${Math.round(less(now, now + 10) * 100)}% off ${kind} hits.`,
    ex: null,
    action: "search",
  };
}

export const resNow = (cfg: GloamConfig): Death["res"] =>
  Object.fromEntries(
    ELEMENTS.flatMap((el) => (cfg.res[el] == null ? [] : [[el, cfg.res[el]]])),
  );
/** "MapCrypt_02" and "g1_4" are the log's own names */
export function placeName(
  d: Pick<Death, "zone" | "area">,
  /** what the game calls it, when the list has it */
  known = "",
): string {
  const level = d.area ? `, level ${d.area}` : "";
  if (known) return `${known}${level}`;
  const map = /^map_?(.+)$/i.exec(d.zone)?.[1];
  if (map) {
    const name = map
      .replace(/[_\d]+$/, "")
      .replace(/_/g, " ")
      .trim();
    return name ? `${cap(name)} map${level}` : `Map${level}`;
  }
  if (!d.zone) return "";
  return d.area ? `Area${level}` : "";
}
