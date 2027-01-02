// Search strings for the game's own search box (Ctrl+F).
// "a|b" is OR, "a" "b" is AND, "!a" is NOT. The box takes 250 characters.
import { shallowRef } from "vue";
import type { GloamConfig } from "./config";
import { ELEMENTS } from "./config";
import { LINES, TYPES } from "./maps";
import type { PlayStyle } from "./style";
import { goalOf } from "./suggest";
import { roleOf, sayKindOf, WEAPON_KINDS, weaponsNow } from "./weapons";

/** which searches the Regex tab shows */
export const kind = shallowRef<"gear" | "way" | "tab">("gear");

/** the Item page asks for the waystones that are safe for you */
export const asked = shallowRef(false);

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
    const d = +s[i];
    const last = i === s.length - 1;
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
const ATTACKS = "Attack damage";
const CASTS = "Spells and minions";
export const GEAR: Group[] = [
  g("Resistance", "any", [
    ["Cold", "\\+{n}% to cold r", 20, "%"],
    ["Chaos", "\\+{n}% to chaos r", 10, "%"],
    ["Lightning", "\\+{n}% to lightning r", 20, "%"],
    ["Fire", "\\+{n}% to fire r", 20, "%"],
    ["All elemental", "\\+{n}% to all el", 5, "%"],
  ]),
  g(ATTACKS, "any", [
    ["% physical", "{n}% increased phy", 50, "%"],
    ["Flat physical", "adds .*physical d"],
    ["Any flat elemental", "adds .*(cold|fire|lightning) d"],
    ["Flat cold", "adds .*cold d"],
    ["Flat fire", "adds .*fire d"],
    ["Flat lightning", "adds .*lightning d"],
    ["Attack speed", "{n}% increased attack sp", 10, "%"],
    ["Crit chance", "critical hit c"],
    ["Crit damage", "critical d"],
    ["+Melee skills", "all melee s"],
    ["+Projectile skills", "all proj"],
  ]),
  g(CASTS, "any", [
    ["Spell damage", "{n}% (more|increased) spell d", 20, "%"],
    ["Cast speed", "{n}% increased cast", 10, "%"],
    ["Extra damage", "of damage as extra"],
    ["+Spell levels", "all .*spell s"],
    ["+Minion levels", "all minion s"],
    ["Minion damage", "minions deal"],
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
    ["Penetrates resistance", "penetrates"],
    ["Faster monsters", "cast and move"],
    ["More monster crits", "increased critical hit c"],
    ["Your crits do less", "extra damage from c"],
    ["Temporal Chains", "temporal"],
    ["Marked for Death", "marked for"],
    ["Shocked ground", "shocked g"],
    ["Ignited ground", "ignited g"],
    ["Chilled ground", "chilled g"],
    ["Ailments more often", "ailment app"],
    ["More accurate monsters", "accuracy"],
    ["More stuns", "stun build"],
  ]),
];
const hides = WAY.find((x) => x.mode === "not")!;
/** the search for a mod you marked, when the list above has it */
const hideOf = (ref: string) =>
  hides.items.find((i) => ref.toLowerCase().includes(i.re));
const NEVER = "You never run";
/** the longest run of words in it, which the game's box finds in the text */
const wordsOf = (ref: string) =>
  ref
    .toLowerCase()
    .split(/[^a-z' ]+/)
    .map((t) => t.trim())
    .reduce((a, b) => (b.length > a.length ? b : a))
    .slice(-24)
    .trim();

/** The waystone searches, with the mods you marked that the list lacks */
export function wayFor(rules: GloamConfig["mapRules"]): Group[] {
  const own = Object.keys(rules).filter(
    (ref) => rules[ref] === "never" && !hideOf(ref),
  );
  return own.length
    ? [
        ...WAY,
        g(
          NEVER,
          "not",
          own.map((ref) => [ref.replace(/[+-]?#%? ?/g, ""), wordsOf(ref)]),
        ),
      ]
    : WAY;
}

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
/** The weapon bases that fit your build far better than any other */
export const bestBases = (cfg: GloamConfig) =>
  cfg.loot.special?.char === cfg.charId ? cfg.loot.special.bases : [];

/** The gear searches, with the weapons you use among the item types */
export function gearFor(weapons: string[], bases: string[] = []): Group[] {
  const own = weapons.flatMap((w) =>
    w !== "Dagger" && WEAPON_KINDS[w]
      ? [
          {
            label: sayKindOf(w),
            re: `s: ${WEAPON_KINDS[w][1].toLowerCase()}`,
            unit: "",
          },
        ]
      : [],
  );
  return GEAR.map((x) =>
    x.name === "Item type"
      ? {
          ...x,
          items: [
            ...bases.map((b) => ({ label: b, re: b.toLowerCase(), unit: "" })),
            ...own,
            ...x.items.filter(
              (i) => i.label !== "Dagger" || weapons.includes("Dagger"),
            ),
          ],
        }
      : x,
  );
}

export interface Preset {
  name: string;
  kind: "gear" | "way" | "tab";
  picks: Pick[];
}
/** Ready-made searches for the character in use */
export function presetsFor(cfg: GloamConfig, s: PlayStyle): Preset[] {
  const out: Preset[] = [];
  const cap = (el: string) => el[0].toUpperCase() + el.slice(1);
  const lacks = ELEMENTS.filter(
    (el) =>
      !(s.ci && el === "chaos") &&
      cfg.res[el] != null &&
      cfg.res[el]! < goalOf(el),
  );
  const need: Pick[] = lacks.map((el) => ({
    group: "Resistance",
    label: cap(el),
    min: el === "chaos" ? 10 : 20,
  }));
  if (lacks.some((el) => el !== "chaos"))
    need.push({ group: "Resistance", label: "All elemental", min: 5 });
  if (need.length)
    out.push({ name: "Resistances you lack", kind: "gear", picks: need });

  // worth a look whatever its mods are
  const bases = bestBases(cfg);
  if (bases.length)
    out.push({
      name: `Best for your build: any ${bases.join(" or ")}`,
      kind: "gear",
      picks: bases.map((label) => ({ group: "Item type", label })),
    });

  for (const w of weaponsNow(cfg, s).slice(0, 2)) {
    if (!WEAPON_KINDS[w]) continue;
    const role = roleOf(w);
    const picks = (group: string, labels: Array<[string, number?]>) =>
      labels.map(([label, min]) => ({ group, label, min }));
    out.push({
      name: `Good ${WEAPON_KINDS[w][1].toLowerCase()}`,
      kind: "gear",
      picks: [
        {
          group: "Item type",
          label: w === "Dagger" ? "Dagger" : sayKindOf(w),
        },
        ...(role === "cast"
          ? picks(CASTS, [
              ["Spell damage", 30],
              ["Cast speed", 15],
              ["Extra damage"],
              ["+Spell levels"],
            ])
          : role === "lead"
            ? [
                ...picks(CASTS, [["+Minion levels"]]),
                { group: "Defence and utility", label: "Spirit" },
              ]
            : picks(ATTACKS, [
                ["% physical", 50],
                ["Any flat elemental"],
                ["Crit chance"],
                [s.melee ? "+Melee skills" : "+Projectile skills"],
              ])),
      ],
    });
  }

  const hide: string[] = [];
  for (const el of ELEMENTS) {
    if (s.ci && el === "chaos") continue;
    if (cfg.res[el] != null && cfg.res[el]! < 50)
      hide.push(`Extra ${el} damage`);
  }
  hide.push("Lower max resistance");
  // what freezes and shocks you, with little to hold against it
  if (ELEMENTS.some((el) => el !== "chaos" && (cfg.res[el] ?? 75) < 50))
    hide.push("Ailments more often", "Shocked ground");
  if (lacks.some((el) => el !== "chaos")) hide.push("Elemental Weakness");
  if (s.hard) {
    hide.push("More monster crits", "Less recovery", "Penetrates resistance");
  }
  // what you said about a mod goes first
  const fine = new Set<string>();
  const mine: Pick[] = [];
  for (const [ref, mark] of Object.entries(cfg.mapRules)) {
    const known = hideOf(ref)?.label;
    if (mark === "fine") {
      if (known) fine.add(known);
    } else if (known) hide.push(known);
    else mine.push({ group: NEVER, label: ref.replace(/[+-]?#%? ?/g, "") });
  }
  out.push({
    name: "Safe for me",
    kind: "way",
    picks: [
      ...[...new Set(hide)]
        .filter((label) => !fine.has(label))
        .map((label) => ({ group: "Hide", label })),
      ...mine,
    ],
  });
  return out;
}

const tiers = (n: number) => {
  const a: number[] = [];
  for (let t = Math.max(1, Math.min(16, n)); t <= 16; t++) a.push(t);
  const one = a.filter((t) => t < 10);
  const ten = a.filter((t) => t > 9).map((t) => t - 10);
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
    const gr = groups.find((x) => x.name === p.group);
    const it = gr?.items.find((x) => x.label === p.label);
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
