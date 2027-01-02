// What the character panel says, from the words read off a picture of it.
// Near its top the panel says "Cold 31% (31%)"; the list further down has
// "Cold Resistance" beside "31% (Uncapped 31% Max 75%)".
// A number that does not add up is left out instead of guessed.
import type { SheetText, SheetWord } from "@ipc/types";
import { type CharacterInfo, Element, ELEMENTS, GloamConfig } from "./config";
import { baseClass, KITS } from "./kit";

export interface SheetRead {
  /** uncapped, as everywhere in this app */
  res: Partial<Record<Element, number>>;
  /** found, but the number was not clear */
  unclear: Element[];
  level: number | null;
  /** "Assassin" or "Shadow", as the panel puts it */
  className: string;
  stats: Partial<
    Record<
      | "Life"
      | "Evasion"
      | "EnergyShield"
      | "Armour"
      | "Mana"
      | "Spirit"
      | "Str"
      | "Dex"
      | "Int",
      number
    >
  >;
  /** it is the panel, even if the resistances are scrolled out of sight */
  panel: boolean;
}

/** Words beside each other, left to right */
function rowsOf(words: SheetWord[]): SheetWord[][] {
  const rows: SheetWord[][] = [];
  for (const w of [...words].sort((a, b) => a.y0 + a.y1 - b.y0 - b.y1)) {
    const mid = (w.y0 + w.y1) / 2;
    const row = rows.at(-1);
    const last = row?.[0];
    // commas and dashes are small, so the row's first full word sets its height
    if (last && mid > last.y0 && mid < last.y1) row!.push(w);
    else rows.push([w]);
  }
  return rows.map((r) => r.sort((a, b) => a.x0 - b.x0));
}

function off(a: string, b: string): number {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) {
      next[j] = Math.min(
        row[j] + 1,
        next[j - 1] + 1,
        row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1),
      );
    }
    row = next;
  }
  return row[b.length];
}
const like = (word: string, want: string) =>
  off(word.toLowerCase().replace(/[^a-z]/g, ""), want) <=
  (want.length > 6 ? 2 : want.length > 4 ? 1 : 0);

/** "Lighming" is Lightning: no other element is as close */
function elementIn(word: string | undefined): Element | undefined {
  const w = (word ?? "").toLowerCase().replace(/[^a-z]/g, "");
  return ELEMENTS.map((el) => ({ el, far: off(w, el) / el.length }))
    .filter((x) => x.far <= 0.5 && x.el[0] === w[0])
    .sort((a, b) => a.far - b.far)[0]?.el;
}

const PERCENT = /(-?\d{1,3})\s*%/g;

/** What a number can have been: "3896" may be "38%" */
function meant(text: string): number[] {
  const n = text.replace(/[\s%]/g, "");
  const can = [Number(n)];
  if (!text.includes("%"))
    for (const slip of ["96", "9", "6"])
      if (n.endsWith(slip) && /\d$/.test(n.slice(0, -slip.length)))
        can.push(Number(n.slice(0, -slip.length)));
  return can.filter((x) => x >= -200 && x <= 400);
}

/**
 * The panel says the number twice, so one slip can be told: a "%" read as "96",
 * or a dash that got lost in one of the two. Only when a single answer fits.
 */
function settle(text: string): number | null {
  const found = [...text.matchAll(/(-?\d{1,5})\s*(%?)/g)];
  if (found.length !== 3) return null;
  const [now, uncapped, max] = found.map((m) => meant(m[0]));
  const fits = new Set<number>();
  for (const cap of max.filter((x) => x >= 75 && x <= 90))
    for (const a of now)
      for (const b of uncapped) {
        if (Math.min(b, cap) === a) fits.add(b);
        // a speck before the row can pass for a dash, one in the brackets can't
        else if (b < 0 && a === -b) fits.add(b);
      }
  return fits.size === 1 ? [...fits][0] : null;
}

/** "31% (Uncapped 31% Max 75%)": what counts, or null when the numbers disagree */
export function readRes(text: string): number | null {
  // a dash can end up as a word of its own
  const joined = text.replace(/-\s+(?=\d)/g, "-");
  const all = [...joined.matchAll(PERCENT)].map((m) => Number(m[1]));
  const slips = settle(joined);
  if (slips != null) return slips;
  if (!all.length) return null;
  const [now, uncapped, max] = all;
  if (all.length === 1) return now >= -200 && now <= 90 ? now : null;
  if (/m[a4]x/i.test(text) && all.length === 2) {
    // one of the two others was not read
    return null;
  }
  const cap = max ?? 75;
  if (cap < 50 || cap > 90) return null;
  return Math.min(uncapped, cap) === now ? uncapped : null;
}

/** "Fire 75% (92%)" in the box near the top: the brackets hold the uncapped one */
export function readTop(
  text: string,
): { el: Element; n: number | null } | null {
  const [, name, rest] = /^([a-z]+)\W*?(-?\s*\d.*)$/i.exec(text.trim()) ?? [];
  const el = elementIn(name);
  if (!el || /[a-z]/i.test(rest)) return null;
  const found = rest.replace(/-\s+(?=\d)/g, "-").match(/-?\d+\s*%?/g) ?? [];
  if (found.length !== 2) return { el, n: null };
  const [now, uncapped] = found.map(meant);
  const fits = new Set<number>();
  for (const a of now)
    for (const b of uncapped)
      if (a === b ? b <= 90 : a >= 75 && a <= 90 && b > a) fits.add(b);
      // a speck can pass for a dash before the row, not in the brackets
      else if (b < 0 && a === -b) fits.add(b);
  return { el, n: fits.size === 1 ? [...fits][0] : null };
}

export function readSheet({ words, rows }: SheetText): SheetRead {
  const out: SheetRead = {
    res: {},
    unclear: [],
    level: null,
    className: "",
    stats: {},
    panel: false,
  };
  const names = Object.entries(KITS).flatMap(([c, k]) => [
    c,
    ...k.ascendancies,
  ]);
  // the box near the top first; each cell comes twice and has to say the same
  const top = rows.map(readTop).filter((r) => r != null);
  for (const el of ELEMENTS) {
    const mine = top.filter((r) => r.el === el);
    if (!mine.length) continue;
    out.panel = true;
    const said = new Set(mine.flatMap((r) => (r.n == null ? [] : [r.n])));
    if (said.size === 1) out.res[el] = [...said][0];
    else out.unclear.push(el);
  }
  // the number under "Life", read twice; it only counts when both say the same
  for (const [name, key] of [
    ["Life", "Life"],
    ["Energy Shield", "EnergyShield"],
    ["Mana", "Mana"],
    ["Spirit", "Spirit"],
  ] as const) {
    const said = rows
      .filter((r) => r.startsWith(`${name} `))
      .map((r) => r.slice(name.length + 1).replace(/[^\d\p{L}]/gu, ""));
    if (said.length > 1 && /^\d+$/.test(said[0]) && new Set(said).size === 1)
      out.stats[key] = Number(said[0]);
  }
  // beside the level, each read twice too. All three or none: a missing one
  // would pass for an attribute you don't have
  const attrs = (
    [
      ["Strength", "Str"],
      ["Dexterity", "Dex"],
      ["Intelligence", "Int"],
    ] as const
  ).flatMap(([name, key]) => {
    const said = rows
      .filter((r) => r.startsWith(`${name} `))
      .map((r) => r.slice(name.length + 1));
    return said.length > 1 &&
      said.every((n) => /^\d+$/.test(n) && n === said[0])
      ? [[key, Number(said[0])] as const]
      : [];
  });
  if (attrs.length === 3) Object.assign(out.stats, Object.fromEntries(attrs));
  for (const text of rows) {
    const m = /^level (\d{1,3}) (.+)$/i.exec(text);
    const cls = names.find((n) =>
      new RegExp(`^${n}\\b`, "i").test(m?.[2] ?? ""),
    );
    if (!cls || out.level != null || +m![1] < 1 || +m![1] > 100) continue;
    out.className = cls;
    out.level = Number(m![1]);
  }
  for (const row of rowsOf(words)) {
    const text = row.map((w) => w.text).join(" ");
    const at = row.findIndex((w) => like(w.text, "resistance"));
    if (at > 0) {
      const el = elementIn(row[at - 1].text);
      // "Maximum Fire Resistance" is another line
      const maximum = at > 1 && like(row[at - 2].text, "maximum");
      const rest = row
        .slice(at + 1)
        .map((w) => w.text)
        .join(" ");
      if (el && !maximum && /\d/.test(rest) && out.res[el] == null) {
        out.panel = true;
        const n = readRes(rest);
        if (n != null) out.res[el] = n;
        else out.unclear.push(el);
      }
    }
    if (row.length === 1 && like(row[0].text, "resistances")) out.panel = true;

    const cls = names.find((n) => new RegExp(`\\b${n}\\b`, "i").test(text));
    // "Level 84 Assassin" has the attributes beside it
    const both =
      cls && new RegExp(`\\blevel (\\d{1,3}) ${cls}\\b`, "i").exec(text);
    if (both && out.level == null && +both[1] >= 1 && +both[1] <= 100) {
      out.className = cls;
      out.level = Number(both[1]);
    }
    const level = /\blevel:?\s+(\d{1,3})\b/i.exec(text);
    if (cls && !out.className && row.length <= 6) {
      out.className = cls;
      // the level of an area or an item stands without a class
      const n = Number(level?.[1]);
      if (n >= 1 && n <= 100) out.level = n;
    }
    for (const [label, key] of [
      [/^maximum life ([\d,]+)\b/i, "Life"],
      [/^evasion rating ([\d,]+)\b/i, "Evasion"],
      [/^maximum energy shield ([\d,]+)\b/i, "EnergyShield"],
      [/^armour ([\d,]+)\b(?!%)/i, "Armour"],
    ] as const) {
      const n = label.exec(text);
      if (!n) continue;
      out.panel = true;
      out.stats[key] ??= Number(n[1].replace(/,/g, ""));
    }
  }
  for (const text of rows) {
    const w = text.split(" ");
    const at = w.findIndex((x) => like(x, "resistance"));
    const el = at > 0 ? elementIn(w[at - 1]) : undefined;
    if (!el || out.res[el] != null) continue;
    if (at > 1 && like(w[at - 2], "maximum")) continue;
    const n = readRes(w.slice(at + 1).join(" "));
    if (n != null) out.res[el] = n;
  }
  out.unclear = out.unclear.filter((el) => out.res[el] == null);
  return out;
}

export interface SheetChange {
  what: string;
  from: number | null;
  to: number;
}
export type SheetBefore = Pick<GloamConfig, "res" | "level"> & {
  stats: Record<string, number>;
};
/** Life and the like: of the character that was read in, or off the panel */
export const statsNow = (
  cfg: Pick<GloamConfig, "character" | "panelStats">,
): Record<string, number> => cfg.character?.stats ?? cfg.panelStats ?? {};
/** What your panel showed is about the character you have now: after a build code
 * was read in, an older look at it speaks of other gear */
export const panelCounts = (
  cfg: Pick<GloamConfig, "character" | "sheet" | "charId">,
): boolean =>
  cfg.character == null ||
  cfg.character.made != null ||
  (cfg.sheet?.char === cfg.charId && cfg.sheet.at > cfg.character.importedAt);
/** Your level and attributes, for a search that leaves out what you can't wear;
 * null while nothing told them */
export function wearer(
  cfg: Pick<GloamConfig, "character" | "panelStats" | "level">,
): Wearer | null {
  const stats = statsNow(cfg);
  if (!cfg.character && !("Dex" in stats)) return null;
  // the panel knows of levels gained since the character was read in
  return { level: Math.max(cfg.character?.level ?? 1, cfg.level), stats };
}
export type Wearer = Pick<CharacterInfo, "level" | "stats">;
export function setStats(cfg: GloamConfig, stats: Record<string, number>) {
  const who = cfg.character;
  if (who) who.stats = stats;
  // a character made from what was read in is made again from these
  if (!who || who.made != null) cfg.panelStats = { ...stats };
}

/** Takes the numbers over. Gives back what changed, and how it was before. */
export function applySheet(
  cfg: GloamConfig,
  read: SheetRead,
): { changes: SheetChange[]; before: SheetBefore } {
  const before = JSON.parse(
    JSON.stringify({
      res: cfg.res,
      level: cfg.level,
      stats: statsNow(cfg),
    }),
  ) as SheetBefore;
  const changes: SheetChange[] = [];
  for (const el of ELEMENTS) {
    const to = read.res[el];
    if (to == null || to === cfg.res[el]) continue;
    changes.push({ what: el, from: cfg.res[el], to });
  }
  cfg.res = { ...cfg.res, ...read.res };
  // levels only go up, so a lower one is a digit that was not read
  if (read.level && read.level > cfg.level) {
    changes.push({ what: "level", from: cfg.level, to: read.level });
    cfg.level = read.level;
  }
  const had = statsNow(cfg);
  for (const [key, what] of [
    ["Life", "life"],
    ["EnergyShield", "energy shield"],
    ["Mana", "mana"],
    ["Spirit", "Spirit"],
    ["Str", "Strength"],
    ["Dex", "Dexterity"],
    ["Int", "Intelligence"],
  ] as const) {
    const to = read.stats[key];
    if (to != null && to !== had[key])
      changes.push({ what, from: had[key] ?? null, to });
  }
  setStats(cfg, { ...had, ...read.stats });
  return { changes, before };
}

/** The panel belongs to another class than the character in use */
export const otherClass = (read: SheetRead, now: string) =>
  Boolean(read.className && now && baseClass(read.className) !== now);
