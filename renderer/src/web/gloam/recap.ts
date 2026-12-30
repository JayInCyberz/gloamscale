// What one session came to, small enough to keep and to put on a picture.
import { result, Session, sum } from "./ledger";

export interface Drop {
  name: string;
  count: number;
  /** all of them, in exalted */
  ex: number;
  /** its English name and rarity, for the picture */
  art: string;
  rarity: string | null;
}
export interface Recap {
  id: string;
  /** when it ended */
  at: number;
  ms: number;
  maps: number;
  /** null = the app didn't know whose deaths to count */
  deaths: number | null;
  loot: number;
  cost: number;
  net: number;
  best: Drop[];
  /** checked items, best ones included */
  items: number;
  xp: { from: number; to: number; exact: boolean } | null;
  className: string;
  league: string;
}
export interface Who {
  charId: string;
  level: number;
  /** without it the log's death lines can't be told apart */
  name: string;
  className: string;
  league: string;
}

const share = (pct: number | null | undefined) =>
  Math.min(99.99, Math.max(0, pct ?? 0)) / 100;

/** Levels with a part of one: 74.35 is level 74 with the bar at 35% */
export function xpOf(s: Session, who: Who): Recap["xp"] {
  const { began, bar } = s;
  if (!began || began.charId !== who.charId || who.level < began.level) {
    return null;
  }
  // an emptied field is a text, not a number
  const exact = typeof bar?.from === "number" && typeof bar.to === "number";
  const from = began.level + (exact ? share(bar!.from) : 0);
  const to = who.level + (exact ? share(bar!.to) : 0);
  // no level-up and no bar says nothing
  return to > from ? { from, to, exact } : null;
}

export function recapOf(
  s: Session,
  loot: ReturnType<typeof sum>,
  who: Who,
  now: number,
): Recap | null {
  const { ms, cost, net } = result(s, loot.ex, now);
  // opened and closed again
  if (ms < 6e4 || (!loot.list.length && !s.maps)) return null;
  return {
    id: now.toString(36),
    at: now,
    ms,
    maps: s.maps,
    deaths: who.name ? (s.deaths ?? 0) : null,
    loot: loot.ex,
    cost,
    net,
    best: loot.list
      .filter((r) => r.total)
      .slice(0, 3)
      .map((r) => ({
        name: r.name,
        count: r.count,
        ex: r.total!,
        art: r.art ?? r.name,
        rarity: r.rarity ?? null,
      })),
    items: loot.list.reduce((a, r) => a + r.count, 0),
    xp: xpOf(s, who),
    className: who.className,
    league: who.league,
  };
}
export const keepRecap = (list: Recap[], r: Recap) => [r, ...list].slice(0, 30);

export function sayTime(ms: number): string {
  const m = Math.round(ms / 6e4);
  if (m < 60) return `${m} min`;
  return m % 60 ? `${Math.floor(m / 60)} h ${m % 60} min` : `${m / 60} h`;
}
export const perHour = (r: Recap) =>
  r.ms >= 5 * 6e4 ? r.net / (r.ms / 36e5) : null;

/** "+0.62 of a level", "+1 level" */
export function sayXp(xp: NonNullable<Recap["xp"]>): string {
  const up = xp.to - xp.from;
  const n = Number(up.toFixed(up < 0.1 ? 3 : 2));
  return n < 1 ? `+${n} of a level` : `+${n} level${n > 1 ? "s" : ""}`;
}
/** the bar on the picture: whole levels at both ends */
export function barOf(xp: NonNullable<Recap["xp"]>) {
  const low = Math.floor(xp.from);
  const high = Math.max(low + 1, Math.ceil(xp.to));
  const at = (n: number) => (n - low) / (high - low);
  return { low, high, from: at(xp.from), to: at(xp.to) };
}
export const signed = (ex: number, fmtEx: (ex: number) => string) =>
  ex < 0 ? `−${fmtEx(-ex)}` : fmtEx(ex);

/** Label and number, in the order they matter */
export function facts(
  r: Recap,
  fmtEx: (ex: number) => string,
): Array<[label: string, value: string]> {
  const hour = perHour(r);
  return [
    ["Time", sayTime(r.ms)],
    ...(hour == null
      ? []
      : ([["An hour", signed(hour, fmtEx)]] as Array<[string, string]>)),
    ...(r.maps
      ? ([
          ["Maps", String(r.maps)],
          ["A map", signed(r.net / r.maps, fmtEx)],
        ] as Array<[string, string]>)
      : []),
    ...(r.deaths == null || !r.maps
      ? []
      : ([["Deaths", String(r.deaths)]] as Array<[string, string]>)),
  ];
}
/** the same in words, for a screen reader and to paste in a chat */
export function inWords(r: Recap, fmtEx: (ex: number) => string): string {
  return [
    `Profit ${signed(r.net, fmtEx)}.`,
    ...facts(r, fmtEx).map(([k, v]) => `${k}: ${v}.`),
    r.best.length
      ? `Best drops: ${r.best.map((b) => `${b.name}${b.count > 1 ? ` ×${b.count}` : ""} (${fmtEx(b.ex)})`).join(", ")}.`
      : "",
    r.xp ? `XP: ${sayXp(r.xp)}.` : "",
  ]
    .filter(Boolean)
    .join(" ");
}
