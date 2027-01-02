// What a craft that works would do for your whole build: a few finished pieces
// are put on, and the middle one of them speaks for all.
import type { ParsedItem } from "@/parser";
import { ModifierType } from "@/parser/modifiers";
import { scoreMods } from "./build";
import type { GloamConfig } from "./config";
import { triedOn } from "./full-damage";
import { both, type Gain } from "./gains";
import { textOf } from "./pieces";
import { settleRolls } from "./pob";

/** the lines its base came with */
export const builtInto = (item: ParsedItem) =>
  scoreMods({
    ...item,
    newMods: item.newMods.filter((m) => m.info.type === ModifierType.Implicit),
  } as ParsedItem).map((m) => m.text);

export interface Typical {
  lines: string[];
  /** as the game would copy it */
  text: string;
  gain: Gain;
  /** what all of them do on average */
  mean: Gain;
  /** hardly better than what you wear */
  poor: boolean;
}
/** what one piece does in place of yours, with your runes in it; undefined while
 * it is worked out */
export function putOn(
  cfg: GloamConfig,
  slot: string,
  text: string,
): Gain | null | undefined {
  const on = [{ slot, text, runes: true }];
  const damage = triedOn(cfg, on);
  const survival = triedOn(cfg, on, "guard");
  if (damage === undefined || survival === undefined) return undefined;
  return typeof damage === "number" && typeof survival === "number"
    ? { damage, survival, whole: true }
    : null;
}
/** undefined while it is worked out, null where the engine can't say */
export function typicalOf(
  cfg: GloamConfig,
  slot: string,
  base: string,
  implicits: string[],
  /** the mods of each finished one */
  like: string[][],
): Typical | null | undefined {
  if (!like.length || !cfg.character) return null;
  let waits = false;
  const known = like.flatMap((mods) => {
    const lines = mods.map(settleRolls);
    const text = textOf({
      rarity: "Rare",
      name: "Bench Hand",
      base,
      implicits,
      explicits: lines.map((line) => ({ line })),
    });
    if (!text) return [];
    const gain = putOn(cfg, slot, text);
    waits ||= gain === undefined;
    return gain ? [{ lines, text, gain }] : [];
  });
  if (waits) return undefined;
  if (known.length < like.length) return null;
  const mid = known.sort((a, b) => both(a.gain) - both(b.gain))[
    Math.floor(known.length / 2)
  ];
  const mean = (key: "damage" | "survival") =>
    known.reduce((sum, k) => sum + k.gain[key]!, 0) / known.length;
  return {
    ...mid,
    mean: {
      damage: mean("damage"),
      survival: mean("survival"),
      whole: true,
    },
    poor: both(mid.gain) < 0.02,
  };
}
