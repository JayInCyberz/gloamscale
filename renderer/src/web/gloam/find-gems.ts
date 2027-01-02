// What the search says about skill gems, supports and passive points, and what it adds
// about a unique besides its price. No Vue here.
import type { GloamConfig } from "./config";
import type { Hit } from "./find";
import { SKILL_GEMS, SUPPORT_SPIRIT, SUPPORT_TIER } from "./gem-data";
import { buyOf, suggestedFor } from "./gems";
import type { Unique } from "./pieces";
import { AT_20 } from "./quality-data";
import { SUPPORT_ROWS } from "./skill-data";
import { uncutFor } from "./spirit-gems";
import { factsOf, mySkills, withWeapons } from "./style";
import { maxGemLevel } from "./suggest";
import type { TreeData } from "./tree";

type PriceOf = (name: string) => number | null;
const list = (names: string[]) =>
  names.join(", ").replace(/, ([^,]*)$/, " and $1");

export function gemHits(
  cfg: GloamConfig,
  priceOf: PriceOf,
  fmtEx: (ex: number) => string,
): Hit[] {
  const mine = mySkills(cfg);
  const cost = (buy: string) => {
    const ex = priceOf(buy);
    return ex == null ? "" : `, about ${fmtEx(ex)}`;
  };
  const out: Hit[] = [];
  const top = maxGemLevel(Math.max(1, cfg.level, cfg.character?.level ?? 0));
  for (const name of SKILL_GEMS) {
    const f = factsOf(name);
    if (!f?.text) continue;
    const own = mine.find((s) => s.name === name);
    const buy = uncutFor(name, top);
    out.push({
      id: `gem:${name}`,
      kind: "Gem",
      name,
      value: own ? "yours" : "",
      lines: [
        f.text,
        withWeapons(f),
        AT_20[name] ? `At 20% quality, on top: ${AT_20[name].join(", ")}.` : "",
        own
          ? `Yours${own.level ? ` is level ${own.level}` : ""}${own.level && own.supports.length ? " and" : ""}${own.supports.length ? ` has ${list(own.supports)} on it` : ""}.`.replace(
              /^Yours\.$/,
              "You have it.",
            )
          : `Cut it from an ${buy}${cost(buy)}, the highest your level can use.`,
      ].filter(Boolean),
      also: "skill gem",
      weight: own ? 0.7 : 0.35,
      art: name,
      ...(own && { to: { tab: "character", view: "gems" } as const }),
    });
  }
  for (const [name, text] of SUPPORT_ROWS) {
    // the data holds some that aren't in the game yet
    if (!SUPPORT_TIER[name]) continue;
    const on = mine.filter((s) => s.supports.includes(name));
    const fits = on.length ? [] : suggestedFor(name, cfg).slice(0, 4);
    const spirit = SUPPORT_SPIRIT[name];
    out.push({
      id: `gem:${name}`,
      kind: "Gem",
      name,
      value: on.length ? "yours" : "",
      lines: [
        text,
        spirit ? `It takes ${spirit} Spirit.` : "",
        on.length ? `You have it on ${list(on.map((s) => s.name))}.` : "",
        fits.length ? `The game suggests it for your ${list(fits)}.` : "",
        `Cut from an ${buyOf(name)}${cost(buyOf(name))}.`,
      ].filter(Boolean),
      also: "support gem",
      weight: on.length ? 0.6 : 0.3,
      art: name,
      ...(on.length && { to: { tab: "character", view: "gems" } as const }),
    });
  }
  return out;
}

/** Notable and keystone points, ascendancies included */
export function passiveHits(data: TreeData, own: number[]): Hit[] {
  const have = new Set(own);
  const out: Hit[] = [];
  const seen = new Set<string>();
  for (const n of data.nodes.values()) {
    if ((n.kind !== "n" && n.kind !== "k") || !n.stats.length) continue;
    const id = `passive:${n.ascendancy ?? ""}/${n.name}`;
    if (seen.has(id)) continue;
    seen.add(id);
    const mine = have.has(n.id);
    out.push({
      id,
      kind: "Passive",
      name: n.name,
      value: mine ? "yours" : "",
      lines: [
        ...n.stats,
        n.ascendancy
          ? `A point of the ${n.ascendancy}.`
          : n.kind === "k"
            ? "A keystone on the passive tree."
            : "A notable on the passive tree.",
        ...(mine ? ["You have it."] : []),
      ],
      also: "passive point notable",
      weight: mine ? 0.6 : 0.3,
      to: { tab: "tree" },
      show: n.name,
    });
  }
  return out;
}

/** What a unique is, before its price */
export const uniqueSays = (u: Unique): string[] => [
  `${u.base}${u.level > 1 ? `, from level ${u.level}` : ""}.`,
  ...[...u.implicits, ...u.explicits].slice(0, 9),
  ...(u.varies ? ["Its stats differ from one to the next."] : []),
];
