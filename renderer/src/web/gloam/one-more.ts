// Rare pieces you wear that aren't full: an Exalted Orb adds a mod to them and
// takes nothing away, which makes it about the cheapest gain there is.
import {
  type Element,
  ELEMENTS,
  type GloamConfig,
  type WornItem,
} from "./config";
import { forYou, resOf, STAT_LABELS } from "./build";
import {
  fitWorth,
  kindOf,
  landing,
  NOT_WEAPON,
  poolFor,
  setAtOf,
} from "./craft";
import { itemClassOf } from "./pieces";
import type { PriceOf } from "./runes";
import { styleOf } from "./style";

export interface OneMore {
  slot: string;
  /** how many mods it still takes */
  free: number;
  orb: string;
  /** 0-1, how often the new mod is one that helps you */
  chance: number;
  /** what to hope for, best first: "Life" */
  hope: string[];
  /** what one orb adds on average, in points of the build fit */
  adds: number;
}

/** under this many points a mod is hardly worth a word */
const HELPS = 1;
const ORBS: Array<[name: string, floor: number]> = [
  ["Exalted Orb", 0],
  ["Greater Exalted Orb", 35],
  ["Perfect Exalted Orb", 50],
];

const shape = (line: string) =>
  line.replace(/\((-?[\d.]+)-(-?[\d.]+)\)|\d+(?:\.\d+)?/g, "#");

export function oneMore(
  w: WornItem,
  cfg: GloamConfig,
  priceOf: PriceOf,
): OneMore | null {
  if (w.rarity !== "Rare" || w.corrupted || !w.free || !w.itemLevel || !w.base)
    return null;
  const kind = kindOf(w.base);
  const setAt = setAtOf(w.base);
  if (!kind || setAt == null || kind === "Jewel") return null;

  const style = styleOf(cfg);
  const base: Partial<Record<Element, number>> = {};
  for (const el of ELEMENTS) {
    const now = cfg.res[el];
    if (now != null) base[el] = now - resOf(w.mods, el);
  }
  const { vec, worth } = fitWorth(cfg, base, forYou(w.mods, style));
  const before = worth([]);
  const has = new Set(w.mods.map((m) => shape(m.text)));
  const all = landing(setAt, itemClassOf(w.base), !NOT_WEAPON.test(kind));
  const taken = new Set(
    all
      .filter((m) => m.lines.every((l) => has.has(shape(l.text))))
      .map((m) => m.side + m.group),
  );
  const tried = ORBS.flatMap(([orb, floor]) => {
    const price = orb === "Exalted Orb" ? 1 : priceOf(orb);
    if (price == null || price > Math.max(1, cfg.budgetEx / 4)) return [];
    const land = poolFor(all, w.itemLevel!, floor)
      .filter(
        (m) =>
          !taken.has(m.side + m.group) &&
          (!w.open || (m.side === "p" ? w.open.prefixes : w.open.suffixes)),
      )
      .map((m) => {
        const lines = forYou(m.lines, style);
        const v = vec(lines);
        return { m, lines, gain: worth([{ v } as never]) - before };
      });
    if (!land.length) return [];
    const adds = land.reduce((a, l) => a + l.gain, 0) / land.length;
    const good = land.filter((l) => l.gain >= HELPS);
    return [{ orb, land, good, adds, chance: good.length / land.length }];
  });
  // a dearer orb has to bring clearly more
  const best = tried.reduce<(typeof tried)[0] | null>(
    (a, b) => (!a || b.adds > a.adds * 1.25 ? b : a),
    null,
  );
  if (!best?.good.length) return null;
  const hope = [...best.good]
    .sort((a, b) => b.gain - a.gain)
    .flatMap(({ lines }) => {
      const [main] = lines;
      if (main.key) return [STAT_LABELS[main.key as keyof typeof STAT_LABELS]];
      return main.els.length === 3 ? ["All elemental res"] : [];
    });
  return {
    slot: w.slot,
    free: w.free,
    orb: best.orb,
    chance: best.chance,
    hope: [...new Set(hope)].slice(0, 3),
    adds: best.adds,
  };
}
