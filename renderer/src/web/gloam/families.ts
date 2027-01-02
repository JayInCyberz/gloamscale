// Which mods can't be on one item together. The game puts every mod in a family, and
// an item holds one of each: a prefix for cold spell levels keeps off the one for all
// spell levels, and "reduced chill duration" keeps off "reduced shock duration".
//
// The groups of the tables are finer than that, so craft.json names the families of
// every group that isn't one by itself (tools/add-families.py).

let rivals = new Map<string, Set<string>>();
export function setFamilies(
  families: Record<string, string[]>,
  groups: Iterable<string>,
) {
  const of = (g: string) => families[g] ?? [g];
  const members = new Map<string, Set<string>>();
  for (const g of groups)
    for (const f of of(g))
      members.set(f, (members.get(f) ?? new Set<string>()).add(g));
  rivals = new Map();
  for (const own of members.values()) {
    if (own.size < 2) continue;
    for (const g of own) {
      const had = rivals.get(g) ?? new Set<string>();
      for (const o of own) had.add(o);
      rivals.set(g, had);
    }
  }
}

/** Runs millions of times while crafts are played out */
export const clash = (a: string, b: string) =>
  a === b || (rivals.get(a)?.has(b) ?? false);
