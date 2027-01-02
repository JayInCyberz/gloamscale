// A Bloodvial, an essence or an Alloy you hold: what it can put on each piece you wear
import { vialsFor } from "./bloodmarks";
import { BLOODMARKS } from "./bloodmarks-data";
import type { WornItem } from "./config";
import { allSets, essenceMods, kindOf, NOT_WEAPON, tagsOf } from "./craft";

export interface MaterialPlace {
  kind: string;
  /** the lines of each mod it can bring there; one of them, if there are more */
  mods: string[][];
  /** what stops it on the piece you wear now */
  stop: string | null;
}
export interface Material {
  type: "vial" | "essence" | "swap";
  yours: MaterialPlace[];
  /** the other kinds of item it works on */
  rest: string[];
}

const stopOf = (w: WornItem, from: number) =>
  w.corrupted
    ? "corrupted"
    : w.rarity === "Unique"
      ? "unique"
      : w.itemLevel && w.itemLevel < from
        ? `item level ${w.itemLevel}, and it has to be ${from} or more`
        : null;

export function materialOf(name: string, worn: WornItem[]): Material | null {
  const isVial = BLOODMARKS.some(([vials]) => vials.includes(name));
  const essence = isVial ? null : essenceMods(name);
  if (!isVial && !essence) return null;

  // what you wear, by its own base: armour for evasion can take other mods
  const yours = new Map<string, MaterialPlace>();
  const all = new Set<string>();
  if (isVial)
    for (const [kind, tags] of allSets())
      if (vialsFor(tags).some((v) => v.vial === name)) all.add(kind);
  for (const { kind } of essence?.on ?? []) all.add(kind);
  // no player has ever held one
  all.delete("TrapTool");

  for (const w of worn) {
    const kind = w.base ? kindOf(w.base) : null;
    if (!kind || !all.has(kind)) continue;
    const on = essence?.on.find((o) => o.kind === kind);
    const mods = on
      ? on.mods
      : (vialsFor(tagsOf(w.base!)!).find((v) => v.vial === name)?.mods ?? []);
    const stop = stopOf(w, on?.from ?? 0);
    const had = yours.get(kind);
    // one of two rings that can take it is enough
    if (!had || (had.stop && !stop)) yours.set(kind, { kind, mods, stop });
  }
  return {
    type: isVial ? "vial" : essence!.swaps ? "swap" : "essence",
    yours: [...yours.values()],
    rest: [...all].filter((k) => !yours.has(k)),
  };
}

const ON_WEAPON =
  /^Adds .* Damage$|increased (Physical Damage|Attack Speed|Critical Hit Chance)$|Accuracy|this Weapon/;
const ON_ARMOUR =
  /increased (Armour|Evasion|Energy Shield)|to (Armour|Evasion Rating|maximum Energy Shield)$/;
/** Lines that change the piece itself: as a mod of yours they would count wrong */
export const ofThePiece = (kind: string, lines: string[]) =>
  !/^(Ring|Amulet|Belt|Quiver)$/.test(kind) &&
  lines.some((l) => (NOT_WEAPON.test(kind) ? ON_ARMOUR : ON_WEAPON).test(l));
