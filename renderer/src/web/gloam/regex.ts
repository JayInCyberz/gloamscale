// Search strings for the game's own search box (Ctrl+F).
// "a|b" is OR, "a" "b" is AND, "!a" is NOT. The box takes 250 characters.
import { shallowRef } from "vue";
import { LINES, TYPES } from "./maps";

/** which searches the Regex tab shows */
export const kind = shallowRef<"gear" | "way" | "tab">("gear");

export interface Group {
  name: string;
  mode: "any" | "all" | "not" | "tier";
  items: Array<{ label: string; re: string; min?: number; unit: string }>;
}
export interface Pick {
  group: string;
  label: string;
  min?: number;
}

export const LIMIT = 250;
/** regex for a whole number >= n, up to 999 */
export function atLeast(n: number) {
  n = Math.max(0, Math.min(999, Math.floor(n)));
  if (n <= 1) return "\\d+";
  const s = String(n);
  const parts: string[] = [];
  const tail = (k: number) => (k ? "\\d".repeat(k) : "");
  const cls = (d: number) => (d === 9 ? "9" : d === 0 ? "\\d" : `[${d}-9]`);
  for (let i = s.length - 1; i >= 0; i--) {
    const d = +s[i],
      last = i === s.length - 1;
    if (last) parts.push(s.slice(0, i) + cls(d));
    else if (d < 9)
      parts.push(s.slice(0, i) + cls(d + 1) + tail(s.length - 1 - i));
  }
  if (s.length < 3) parts.push(s.length === 1 ? "\\d\\d+" : "\\d{3}");
  return parts.length > 1 ? `(${parts.join("|")})` : parts[0];
}
const g = (
  name: string,
  mode: Group["mode"],
  items: Array<[string, string, number?, string?]>,
): Group => ({
  name,
  mode,
  items: items.map(([label, re, min, unit]) => ({
    label,
    re,
    min,
    unit: unit || "",
  })),
});
// {n} is replaced with the minimum you type
export const GEAR: Group[] = [
  g("Resistance", "any", [
    ["Cold", "\\+{n}% to cold r", 20, "%"],
    ["Chaos", "\\+{n}% to chaos r", 10, "%"],
    ["Lightning", "\\+{n}% to lightning r", 20, "%"],
    ["Fire", "\\+{n}% to fire r", 20, "%"],
    ["All elemental", "\\+{n}% to all el", 5, "%"],
  ]),
  g("Damage for daggers", "any", [
    ["% physical", "{n}% increased phy", 50, "%"],
    ["Flat physical", "adds .*physical d"],
    ["Flat lightning", "adds .*lightning d"],
    ["Attack speed", "{n}% increased attack sp", 10, "%"],
    ["Crit chance", "critical hit c"],
    ["Crit damage", "critical d"],
    ["+Melee skills", "all melee s"],
  ]),
  g("Defence and utility", "any", [
    ["Life", "\\+{n} to maximum l", 50],
    ["Energy shield", "energy sh"],
    ["Evasion", "evasion"],
    ["Movement speed", "{n}% increased mov", 20, "%"],
    ["Spirit", "spirit"],
    ["Item rarity", "rarity of i"],
  ]),
  g("Item type", "any", [
    ["Dagger", "s: daggers"],
    ["Ring", "s: rings"],
    ["Amulet", "s: amulets"],
    ["Belt", "s: belts"],
    ["Boots", "s: boots"],
    ["Gloves", "s: gloves"],
    ["Helmet", "s: helmets"],
    ["Body armour", "s: body arm"],
  ]),
];
export const WAY: Group[] = [
  g("Tier", "tier", [["Tier at least", "tier", 1]]),
  g("Must have", "all", [
    ["Item rarity", "item rarity: \\+?{n}%", 30, "%"],
    ["Pack size", "pack size: \\+?{n}%", 10, "%"],
    ["Waystone chance", "drop chance: \\+?{n}%", 50, "%"],
    ["Revives left", "available: [1-9]"],
    ["Delirious", "delirious"],
  ]),
  g("Hide", "not", [
    ["Corrupted", "corrupted"],
    ["Extra chaos damage", "as extra cha"],
    ["Extra fire damage", "as extra fi"],
    ["Extra cold damage", "as extra co"],
    ["Extra lightning damage", "as extra li"],
    ["Lower max resistance", "maximum player r"],
    ["Elemental Weakness", "elemental w"],
    ["Less recovery", "less recovery"],
    ["Fewer flask charges", "reduced flask c"],
  ]),
];
// one entry per line in maps.ts, so the search and the price check agree
export const TAB: Group[] = [
  g(
    "Item type",
    "any",
    TYPES.map((t): [string, string] => [
      t.type,
      `${t.type.toLowerCase()} tablet`,
    ]),
  ),
  ...(
    [
      ["Sells or worth keeping", 2],
      ["Helps your maps", 1],
    ] as const
  ).map(([name, grade]) =>
    g(
      name,
      "any",
      LINES.filter((x) => x.grade === grade).map((x): [string, string] => [
        x.label,
        x.re,
      ]),
    ),
  ),
];
const tiers = (n: number) => {
  const a: number[] = [];
  for (let t = Math.max(1, Math.min(16, n)); t <= 16; t++) a.push(t);
  const one = a.filter((t) => t < 10),
    ten = a.filter((t) => t > 9).map((t) => t - 10);
  const c = (x: number[]) =>
    x.length > 1 ? `[${x[0]}-${x[x.length - 1]}]` : String(x[0]);
  return `tier ${one.length && ten.length ? `(${c(one)}|1${c(ten)})` : one.length ? c(one) : "1" + c(ten)}\\)`;
};
/** picks: [{ group, label, min }]; join 'any' = one match is enough, 'all' = every pick must match */
export function build(
  groups: Group[],
  picks: Pick[],
  join: "any" | "all" = "any",
) {
  const any: string[] = [];
  const all: string[] = [];
  const not: string[] = [];
  const type: string[] = [];
  for (const p of picks) {
    const gr = groups.find((x) => x.name === p.group),
      it = gr?.items.find((x) => x.label === p.label);
    if (!gr || !it) continue;
    const re =
      gr.mode === "tier"
        ? tiers(p.min ?? it.min ?? 1)
        : it.re.replace("{n}", atLeast(p.min ?? it.min ?? 1));
    if (gr.mode === "not") not.push(re);
    else if (gr.mode === "any" && gr.name === "Item type") type.push(re);
    else if (gr.mode === "any" && join === "any") any.push(re);
    else all.push(re);
  }
  const parts: string[] = [];
  if (type.length) parts.push(type.join("|"));
  if (any.length) parts.push(any.join("|"));
  parts.push(...all);
  if (not.length) parts.push("!" + not.join("|"));
  const text = parts.map((p) => `"${p}"`).join(" ");
  return { text, length: text.length, over: text.length > LIMIT };
}
