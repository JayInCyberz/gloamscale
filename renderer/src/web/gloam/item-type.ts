// "Belts", "Helmets", "Daggers": the word you would look for something under.
// Found by the item's English name, also for listings saved without its base.
import { ITEM_BY_REF } from "@/assets/data";
import { ItemCategory as C } from "@/parser/meta";
import type { Kind } from "./learn";
import { lookOf } from "../ui/art";

/** In the order the filter shows them */
const TYPES: Array<[string, string[]]> = [
  ["Helmets", [C.Helmet]],
  ["Body armours", [C.BodyArmour]],
  ["Gloves", [C.Gloves]],
  ["Boots", [C.Boots]],
  ["Belts", [C.Belt]],
  ["Rings", [C.Ring]],
  ["Amulets", [C.Amulet]],
  ["Daggers", [C.Dagger, C.RuneDagger]],
  ["Claws", [C.Claw]],
  ["Swords", [C.OneHandedSword, C.TwoHandedSword]],
  ["Axes", [C.OneHandedAxe, C.TwoHandedAxe]],
  ["Maces", [C.OneHandedMace, C.TwoHandedMace]],
  ["Flails", [C.Flail]],
  ["Spears", [C.Spear]],
  ["Quarterstaves", [C.Warstaff]],
  ["Staves", [C.Staff]],
  ["Wands", [C.Wand]],
  ["Sceptres", [C.Sceptre]],
  ["Bows", [C.Bow]],
  ["Crossbows", [C.Crossbow]],
  ["Talismans", [C.Talisman]],
  ["Traps", [C.Trap]],
  ["Quivers", [C.Quiver]],
  ["Shields", [C.TowerShield, C.CrestShield, C.Buckler, C.Targe]],
  ["Foci", [C.Focus]],
  ["Jewels", [C.Jewel, C.AbyssJewel, C.ClusterJewel]],
  ["Waystones", [C.Map, C.Waystone]],
  ["Tablets", [C.Tablet]],
  ["Flasks and charms", [C.Flask, C.Charm]],
  ["Runes and cores", [C.Augment, "SoulCore"]],
  [
    "Gems",
    [
      C.Gem,
      C.UncutGem,
      "Active Skill Gem",
      "Support Skill Gem",
      "MetaSkillGem",
    ],
  ],
  ["Omens", ["Omen"]],
  ["Currency", [C.Currency]],
  ["Fragments and keys", [C.MapFragment, "PinnacleKey", "VaultKey"]],
  ["Relics", [C.Relic, C.SanctumRelic]],
];
export const OTHER = "Other";
const BY = new Map(TYPES.flatMap(([say, cats]) => cats.map((c) => [c, say])));
const ORDER = new Map(
  [...TYPES.map(([say]) => say), OTHER].map((t, i) => [t, i]),
);
export const orderOf = (type: string) => ORDER.get(type) ?? ORDER.size;

/** Names of what isn't in the item list, or was typed in short */
const WORDS: Array<[RegExp, string]> = [
  [/\b(waystone)s?\b/i, "Waystones"],
  [/\btablets?\b/i, "Tablets"],
  [/\brings?\b/i, "Rings"],
  [/\b(amulet|pendant|locket)s?\b/i, "Amulets"],
  [/\b(belt|sash)s?\b/i, "Belts"],
  [
    /\b(helm|helmet|cap|hood|mask|circlet|tiara|crown|greathelm)s?\b/i,
    "Helmets",
  ],
  [/\b(boots|shoes|sandals|greaves|sabatons)\b/i, "Boots"],
  [/\b(gloves|mitts|bracers|cuffs|gauntlets)\b/i, "Gloves"],
  [
    /\b(robe|vest|coat|armour|plate|mail|raiment|garb|jacket)s?\b/i,
    "Body armours",
  ],
  [/\bquarterstaff\b/i, "Quarterstaves"],
  [/\bcrossbows?\b/i, "Crossbows"],
  [/\b(jewel|emerald|sapphire|ruby|diamond)s?$/i, "Jewels"],
  [/\b(shield|buckler|targe)s?\b/i, "Shields"],
  [/\bomens?\b/i, "Omens"],
  [/\b(rune|soul core)s?\b/i, "Runes and cores"],
  [/\borbs?\b/i, "Currency"],
];
const plural = (word: string) =>
  TYPES.find(([say]) => say.toLowerCase() === `${word.toLowerCase()}s`)?.[0];

const typeByRef = (name: string): string | undefined => {
  const look = lookOf(name);
  const type = look?.category && BY.get(look.category);
  if (type) return type;
  // many currency items have no category in the game's data
  return look ? WORDS.find(([r]) => r.test(name))?.[1] : undefined;
};

const kept = new Map<string, string>();
/** `art`: the English name of its base or of the unique, when that was saved */
export function typeOfItem(name: string, art?: string, kind?: Kind): string {
  const id = `${art ?? ""}|${name}|${kind ?? ""}`;
  const had = kept.get(id);
  if (had) return had;
  const type = find(name, art) ?? (kind === "jewel" ? "Jewels" : OTHER);
  if (kept.size > 5000) kept.clear();
  // before the item list is loaded every answer would be "Other"
  if (ITEM_BY_REF("ITEM", "Exalted Orb")?.length) kept.set(id, type);
  return type;
}
function find(name: string, art?: string): string | undefined {
  const clean = name.replace(/ ×\d+$/, "").replace(/, unidentified$/, "");
  const whole =
    (art && typeByRef(art)) ??
    typeByRef(clean) ??
    typeByRef(clean.split(", ").pop()!);
  if (whole) return whole;
  // a magic item has words before and after its base
  const words = clean.split(" ");
  for (let n = words.length - 1; n > 0; n--)
    for (let i = 0; i + n <= words.length; i++) {
      const part = words.slice(i, i + n).join(" ");
      if (ITEM_BY_REF("ITEM", part)?.length) {
        const type = typeByRef(part);
        if (type) return type;
      }
    }
  return (
    WORDS.find(([r]) => r.test(clean))?.[1] ??
    words.map(plural).find((x) => x !== undefined)
  );
}
