// A tablet on the Item page: what it is for, which farm wants it, and what a map
// with it costs when you use it instead of selling it.
import type { ParsedItem } from "@/parser";
import type { FarmPick } from "./farms";
import { LINES, readTablet, TYPES } from "./maps";

/** which farms take a kind of tablet, in the words of farms.ts */
const FOR: Partial<Record<string, string[]>> = {
  Abyss: ["abyss-depths", "abyss-chests"],
  Breach: ["breach", "breach-cities"],
  Ritual: ["ritual"],
  Irradiated: ["expedition-full"],
  Overseer: ["essence"],
};
const ESSENCE = /^Additional Essence$/;

export interface TabletFacts {
  title: string;
  why: string;
  tone: "good" | "mid" | "low";
  /** "Adds a Breach." */
  adds: string;
  use: string;
  uses: number | null;
  lines: Array<{ label: string; does: string; grade: 0 | 1 | 2 }>;
  /** in the order of your farms */
  farms: Array<{ id: string; name: string; tablets: string; lacks: string[] }>;
  /** wanted mods of its own kind that it doesn't have */
  better: string[];
}

export function tabletFacts(item: ParsedItem, picks: FarmPick[]): TabletFacts {
  const t = readTablet(item);
  const about = TYPES.find((x) => x.type === t.type);
  const ids = new Set(t.type ? FOR[t.type] : []);
  if (t.lines.some((x) => ESSENCE.test(x.line.label))) ids.add("essence");
  const does = (x: (typeof t.lines)[number]) =>
    x.line.grade === 2
      ? x.top
        ? "sells, and a high roll"
        : "sells"
      : x.line.grade === 1
        ? x.line.type === "Any"
          ? "helps on any map"
          : `helps ${x.line.type} only`
        : "does little";
  const has = new Set(t.lines.map((x) => x.line.label));
  return {
    title: t.title,
    why: t.why,
    tone: t.tone,
    adds: about ? `Adds ${about.adds} to the map.` : "",
    use: about?.use ?? "",
    uses: t.uses,
    lines: t.lines.map((x) => ({
      label: x.line.label,
      does: does(x),
      grade: x.line.grade,
    })),
    farms: picks
      .filter((p) => ids.has(p.farm.id))
      .map((p) => ({
        id: p.farm.id,
        name: p.farm.name,
        tablets: p.farm.tablets,
        lacks: p.blockers,
      })),
    better: LINES.filter(
      (l) => l.grade === 2 && l.type === t.type && !has.has(l.label),
    ).map((l) => l.label),
  };
}

/** "It has 10 uses left. Used instead of sold, it costs you about 1.1 ex a map." */
export function mapCost(
  uses: number | null,
  ex: number | null,
  say: (ex: number) => string,
): string {
  if (!uses) return "";
  const left = `It has ${uses} ${uses === 1 ? "use" : "uses"} left`;
  return ex
    ? `${left}. Used instead of sold, it costs you about ${say(ex / uses)} a map.`
    : `${left}, one a map.`;
}
