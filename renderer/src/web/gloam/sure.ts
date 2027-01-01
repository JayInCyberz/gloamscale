// Perfect essences and Alloys tried on the very pieces you wear: each puts one
// sure mod on and takes one of the others at random. What comes is tried as a mod
// of its own, what goes by taking each of yours off in turn, on your whole build.
import type { GloamConfig, WornItem } from "./config";
import { sureMods } from "./craft";
import { triedOn } from "./full-damage";
import { both, type Gain } from "./gains";
import { linesGain, SEEN } from "./line-gains";
import { ofThePiece } from "./material";
import { swapOn } from "./one-more";
import type { PriceOf } from "./runes";

const HEAD = /^\{ (?:Crafted )?(?:Prefix|Suffix) Modifier/;
/** The text of a piece once for each of its mods, without that one */
export function without(text: string): Array<{ mod: string; text: string }> {
  const lines = text.split(/\r?\n/);
  return lines.flatMap((l, i) => {
    if (!HEAD.test(l)) return [];
    let end = i + 1;
    while (end < lines.length && lines[end] && !/^(\{|-{4})/.test(lines[end]))
      end++;
    return [
      {
        mod: lines.slice(i + 1, end).join(", "),
        text: [...lines.slice(0, i), ...lines.slice(end)].join("\n"),
      },
    ];
  });
}

export interface SureTry {
  slot: string;
  name: string;
  lines: string[];
  ex: number;
  /** on average, with what goes counted */
  gain: Gain;
  /** how many mods it picks from, and the one that would hurt most */
  of: number;
  worst: { mod: string; gain: Gain };
}

const sum = (a: number | null, b: number | null) =>
  a == null && b == null ? null : (a ?? 0) + (b ?? 0);

export function rankSure(
  cfg: GloamConfig,
  /** the text of each piece you wear, by slot */
  texts: Record<string, string>,
  priceOf: PriceOf,
  budget: number,
): { rows: SureTry[]; left: number } {
  let left = 0;
  const wait = <T>(x: T | undefined) => {
    if (x === undefined) left++;
    return x;
  };
  const rows = cfg.worn.flatMap((w: WornItem): SureTry[] => {
    const text = texts[w.slot];
    if (!text || !w.base || !w.itemLevel || w.slot.startsWith("Set II "))
      return [];
    const picks = sureMods(w.base, w.itemLevel).flatMap((m) => {
      const ex = priceOf(m.name);
      if (!ex || ex > budget || ofThePiece(m.kind, m.lines)) return [];
      // no room, or it has such a mod already
      if (!swapOn(w, cfg, m.name)) return [];
      const gain = wait(linesGain(cfg, m.lines));
      return gain && both(gain) > SEEN ? [{ ...m, ex, gain }] : [];
    });
    const outs = without(text);
    if (!picks.length || !outs.length || outs.length > 6) return [];
    const on = (t: string) => {
      const what = [{ slot: w.slot, text: t }];
      const damage = wait(triedOn(cfg, what));
      const survival = wait(triedOn(cfg, what, "guard"));
      return damage == null || survival == null ? null : { damage, survival };
    };
    const now = on(text);
    const lost = outs.map((o) => ({ mod: o.mod, then: on(o.text) }));
    if (!now || lost.some((l) => !l.then)) return [];
    const costs = lost.map(({ mod, then }) => ({
      mod,
      damage: (1 + then!.damage) / (1 + now.damage) - 1,
      survival: (1 + then!.survival) / (1 + now.survival) - 1,
    }));
    const mean = (k: "damage" | "survival") =>
      costs.reduce((a, c) => a + c[k], 0) / costs.length;
    const bad = [...costs].sort((a, b) => both(a) - both(b))[0];
    return picks.map((p) => ({
      slot: w.slot,
      name: p.name,
      lines: p.lines,
      ex: p.ex,
      gain: {
        damage: sum(p.gain.damage, mean("damage")),
        survival: sum(p.gain.survival, mean("survival")),
        whole: true,
      },
      of: costs.length,
      worst: {
        mod: bad.mod,
        gain: {
          damage: sum(p.gain.damage, bad.damage),
          survival: sum(p.gain.survival, bad.survival),
          whole: true,
        },
      },
    }));
  });
  return left
    ? { rows: [], left }
    : {
        rows: rows
          .filter((r) => both(r.gain) > 0.01)
          .sort((a, b) => both(b.gain) - both(a.gain)),
        left,
      };
}
