// Narrowing a long list down: by words, type of item and mod. No Vue here, so
// the rules can be tested alone.

export interface Thing {
  name: string;
  /** "Belts" */
  type: string;
  mods?: string[];
  /** anything else a word may find it by, such as its currency */
  also?: string;
}
export interface Filter {
  text: string;
  /** "" = every type */
  type: string;
  /** a mod without its numbers, "" = any */
  mod: string;
  /** the least that mod must have, null = any roll */
  least: number | null;
}
export const noFilter = (): Filter => ({
  text: "",
  type: "",
  mod: "",
  least: null,
});
export const isOn = (f: Filter) => Boolean(f.text.trim() || f.type || f.mod);

const NUMBER = /\d+(?:\.\d+)?/g;
/** "+34% to Cold Resistance" and "+12% to Cold Resistance" are one mod */
export const modName = (mod: string) =>
  mod
    .replace(/\(\d[^)]*\)/g, "")
    .replace(/[+-]?\d+(?:\.\d+)?%?/g, "#")
    .replace(/# to #/g, "")
    .replace(/^# (?:to )?/, "")
    .replace(/#/g, "")
    .replace(/\s+/g, " ")
    .trim();
/** "Adds 4 to 10 Cold Damage" counts as 7 */
export function rollOf(mod: string): number {
  const all = (mod.replace(/\(\d[^)]*\)/g, "").match(NUMBER) ?? []).map(Number);
  if (!all.length) return 0;
  return /\d to \d/.test(mod) ? (all[0] + all[1]) / 2 : all[0];
}

const plain = (t: string) => t.toLowerCase().replace(/['’]/g, "");

/** Every word must be in its name, type or mods */
export function fits(t: Thing, f: Filter): boolean {
  if (f.type && t.type !== f.type) return false;
  if (
    f.mod &&
    !t.mods?.some(
      (m) => modName(m) === f.mod && (f.least == null || rollOf(m) >= f.least),
    )
  )
    return false;
  const words = plain(f.text).split(/\s+/).filter(Boolean);
  if (!words.length) return true;
  const hay = plain(
    `${t.name} ${t.type} ${t.also ?? ""} ${t.mods?.join(" ") ?? ""}`,
  );
  return words.every((w) => hay.includes(w));
}

/** How many there are of each, given the rest of the filter */
export function countTypes(
  list: Thing[],
  f: Filter,
  order: (t: string) => number,
) {
  const by = new Map<string, number>();
  for (const t of list)
    if (fits(t, { ...f, type: "" })) by.set(t.type, (by.get(t.type) ?? 0) + 1);
  // what you picked stays there, or you couldn't take it off again
  if (f.type && !by.has(f.type)) by.set(f.type, 0);
  return [...by]
    .map(([type, count]) => ({ type, count }))
    .sort((a, b) => order(a.type) - order(b.type));
}
export function countMods(list: Thing[], f: Filter) {
  const by = new Map<string, number>();
  for (const t of list) {
    if (!t.mods?.length || !fits(t, { ...f, mod: "" })) continue;
    for (const m of new Set(t.mods.map(modName)))
      if (m) by.set(m, (by.get(m) ?? 0) + 1);
  }
  if (f.mod && !by.has(f.mod)) by.set(f.mod, 0);
  return [...by]
    .map(([mod, count]) => ({ mod, count }))
    .sort((a, b) => a.mod.localeCompare(b.mod));
}
