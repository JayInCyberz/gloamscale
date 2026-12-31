// What a game update changed for you, from the game's data before and after it.
// No Vue here, so it can be tested alone.
import type { Digest } from "./game-data";

/** "1.0.1.2.3" is patch 1.0.1; the rest counts its hotfixes */
export const patchOf = (version: string) =>
  version.trim().split(".").slice(0, 3).join(".");
export const isVersion = (t: string) => /^\d+(\.\d+){2,6}$/.test(t.trim());

export interface Kept {
  /** the last look before the current patch; null = none */
  before: Digest | null;
  now: Digest;
}
/** Hotfixes add up: it always compares with the patch before this one */
export function shift(
  kept: Kept | null,
  next: Digest,
  bundled: Digest | null,
): Kept {
  if (!kept) {
    const older = bundled && patchOf(bundled.version) !== patchOf(next.version);
    return { before: older ? bundled : null, now: next };
  }
  return patchOf(kept.now.version) === patchOf(next.version)
    ? { before: kept.before, now: next }
    : { before: kept.now, now: next };
}

export interface Line {
  was: string | null;
  now: string | null;
}
const shape = (t: string) => t.replace(/\d+(\.\d+)?/g, "#");
/** The lines that differ, the same sentence with other numbers side by side */
export function diffLines(before: string[], after: string[]): Line[] {
  const gone = before.filter((l) => !after.includes(l));
  const fresh = after.filter((l) => !before.includes(l));
  const out: Line[] = [];
  for (const now of fresh) {
    const i = gone.findIndex((l) => shape(l) === shape(now));
    out.push({ was: i < 0 ? null : gone.splice(i, 1)[0], now });
  }
  // one left on each side is the same line in other words
  const lone = out.filter((l) => l.was == null);
  if (gone.length === 1 && lone.length === 1) {
    lone[0].was = gone[0];
    return out;
  }
  return [...out, ...gone.map((was) => ({ was, now: null }))];
}

/** "cold_damage_+%" as words */
const statWords = (id: string) =>
  id
    .replace(/^(non_skill_)?(base_)?/, "")
    .replace(/_?\+?%(_final)?/g, " %")
    .replace(/_\+/g, "")
    .replace(/_/g, " ")
    .replace(/ +/g, " ")
    .trim();
const statLines = (s: Record<string, number>) =>
  Object.entries(s).map(([id, n]) => {
    const words = statWords(id);
    return words.endsWith(" %")
      ? `${words.slice(0, -2)}: ${n}%`
      : `${words}: ${n}`;
  });

export interface Mine {
  /** gems you use, with what uses them */
  gems: Map<string, string>;
  /** points on your tree, or on that of the build you follow */
  passives: Map<number, string>;
}
export interface Change {
  id: string;
  kind: "gem" | "passive";
  name: string;
  /** "Your skill", "On Shadow Assault" */
  where: string;
  mine: boolean;
  lines: Line[];
}

export function changesOf({ before, now }: Kept, mine: Mine): Change[] {
  if (!before) return [];
  const out: Change[] = [];
  for (const [name, was] of Object.entries(before.gems)) {
    const is = now.gems[name];
    const lines: Line[] = is
      ? diffLines(was, is)
      : [{ was: "In the game", now: "Gone, or it has another name" }];
    if (lines.length)
      out.push({
        id: `gem-${name}`,
        kind: "gem",
        name,
        where: mine.gems.get(name) ?? "",
        mine: mine.gems.has(name),
        lines,
      });
  }
  for (const [id, [name, was]] of Object.entries(before.passives)) {
    const is = now.passives[id];
    const lines: Line[] = is
      ? diffLines(statLines(was), statLines(is[1]))
      : [{ was: "On the tree", now: "Gone" }];
    if (lines.length)
      out.push({
        id: `passive-${id}`,
        kind: "passive",
        name: is && is[0] !== name ? `${name}, now ${is[0]}` : name,
        where: mine.passives.get(Number(id)) ?? "",
        mine: mine.passives.has(Number(id)),
        lines,
      });
  }
  return out;
}
/** Gems that weren't there before */
export const newGems = ({ before, now }: Kept) =>
  before ? Object.keys(now.gems).filter((n) => !before.gems[n]) : [];

// ---- the patch notes, pasted in
export interface Term {
  /** what it is to you: "Your skills" */
  group: string;
  word: string;
}
export interface Note {
  group: string;
  words: string[];
  line: string;
}
const plain = (t: string) =>
  t.replace(/[’‘]/g, "'").replace(/\s+/g, " ").trim();
export function readNotes(text: string, terms: Term[]): Note[] {
  const tests = terms
    .filter((t) => t.word.length > 2)
    .map((t) => ({
      ...t,
      test: new RegExp(
        `(?<![\\p{L}'])${plain(t.word).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(e?s)?(?![\\p{L}])`,
        "iu",
      ),
    }));
  const seen = new Set<string>();
  const out: Note[] = [];
  for (const raw of text.split(/\n/)) {
    const line = plain(raw).replace(/^[-*•·]\s*/, "");
    // a heading names a thing but says nothing about it
    if (line.length < 25 || seen.has(line)) continue;
    seen.add(line);
    const hits = tests.filter((t) => t.test.test(line));
    if (!hits.length) continue;
    const { group } = hits[0];
    out.push({
      group,
      words: [
        ...new Set(hits.filter((h) => h.group === group).map((h) => h.word)),
      ],
      line: line.slice(0, 600),
    });
  }
  const order = [...new Set(terms.map((t) => t.group))];
  return out.sort((a, b) => order.indexOf(a.group) - order.indexOf(b.group));
}

// ---- the app's own data
export interface Part {
  name: string;
  /** what it is used for */
  use: string;
  /** days its sources are from */
  dates: string[];
}
export interface Aged extends Part {
  state: "ok" | "partly" | "old";
  say: string;
}
export function agedOf(part: Part, patchDay: string): Aged {
  const fresh = part.dates.filter((d) => d > patchDay).length;
  const all = part.dates.length;
  const state = fresh === all ? "ok" : fresh ? "partly" : "old";
  return {
    ...part,
    state,
    say:
      state === "ok"
        ? "Up to date with this patch"
        : state === "old"
          ? "From before this patch"
          : `${fresh} of ${all} sources are newer than this patch`,
  };
}

const count = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;

/** The line over the patch changes: how many of them touch you */
export function patchSummary(p: {
  first: boolean;
  /** your gems or passives are read in */
  known: boolean;
  /** changes to what you use */
  forYou: number;
  /** changes to everything else */
  others: number;
  gems: number;
  passives: number;
}): string {
  if (p.first) return "This is the first look.";
  if (!p.known) {
    return p.others === 1
      ? "1 gem or passive changed."
      : `${p.others} gems and passives changed.`;
  }
  if (p.forYou) return `${count(p.forYou, "thing")} you use changed.`;
  const looked = [
    p.gems && count(p.gems, "gem"),
    p.passives && count(p.passives, "passive"),
  ].filter(Boolean);
  return `Nothing you use changed: ${looked.join(" and ")} looked at.`;
}
