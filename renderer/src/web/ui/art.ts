// Pictures of items. The app ships none of the game's art: a picture loads
// while you look at it, from the game's own image server. The few that have no
// address there come from the game data that the PoE community keeps on GitHub
// (tools/make-art.py). A drawing of our own only shows when nothing loads.
import { shallowRef } from "vue";
import { ITEM_BY_REF, ITEM_BY_TRANSLATED } from "@/assets/data";
import { ItemCategory } from "@/parser/meta";

export const MISSING = "/images/404.svg";

/** off when you turned pictures off; the drawings stay */
export const pictures = shallowRef(true);

export const hasArt = (icon?: string | null): icon is string =>
  Boolean(icon) && icon !== "%NOT_FOUND%";

export function currencyArt(ref: string) {
  const icon = ref && ITEM_BY_REF("ITEM", ref)?.[0]?.icon;
  return hasArt(icon) ? icon : MISSING;
}

// ---- addresses seen in trade listings, for items the app has no picture of
const SEEN = "gloam.art";
const seen = shallowRef<Record<string, string>>(
  (() => {
    try {
      return JSON.parse(localStorage.getItem(SEEN) ?? "{}");
    } catch {
      return {};
    }
  })(),
);
/** a listing shows its picture, so remember it for the next time */
export function learnArt(name?: string, icon?: string) {
  if (!name || !icon?.startsWith("https://web.poecdn.com/")) return;
  if (seen.value[name] === icon) return;
  const item =
    ITEM_BY_TRANSLATED("ITEM", name)?.[0] ??
    ITEM_BY_TRANSLATED("GEM", name)?.[0];
  if (!item || hasArt(item.icon) || seen.value[item.refName] === icon) return;
  seen.value = { ...seen.value, [item.refName]: icon };
  try {
    localStorage.setItem(SEEN, JSON.stringify(seen.value));
  } catch {
    // full: it is only a picture
  }
}

/** What is known of an item from its English name alone */
export function lookOf(name: string) {
  for (const ns of ["ITEM", "UNIQUE", "GEM"] as const) {
    const all = name ? ITEM_BY_REF(ns, name) : undefined;
    if (!all?.length) continue;
    const hit = all.find((i) => hasArt(i.icon)) ?? all[0];
    const base = hit.unique ? ITEM_BY_REF("ITEM", hit.unique.base)?.[0] : hit;
    return {
      icon: hasArt(hit.icon) ? hit.icon : (seen.value[name] ?? hit.icon),
      category: ns === "GEM" ? "Gem" : (base?.craftable?.category ?? null),
      rarity: ns === "UNIQUE" ? "Unique" : null,
    };
  }
  return null;
}

/** Line drawings on a 32 by 32 field */
export const GLYPHS = {
  ring: "M16 12a8 8 0 1 0 .01 0M12.5 6h7l2 3-5.5 4.500L10.5 9Z",
  amulet: "M6 4c0 8 4 13 10 14 6-1 10-6 10-14M16 18l5 5-5 6-5-6Z",
  belt: "M3 12h8v8H3M29 12h-8v8h8M11 10h10v12H11ZM16 14v4",
  helmet: "M6 24V15C6 8 10 4 16 4s10 4 10 11v9l-5 4v-8l-5-3-5 3v8ZM16 4v10",
  chest: "M10 5 4 9l3 6v12h18V15l3-6-6-4c-1 3-3 5-6 5s-5-2-6-5ZM16 15v7",
  gloves:
    "M9 28V17L6 12l2-2 4 4V5.500a1.5 1.5 0 0 1 3 0V12 4.500a1.5 1.5 0 0 1 3 0V12 5.500a1.5 1.5 0 0 1 3 0V13 8a1.5 1.5 0 0 1 3 0v11l-3 9ZM9 23h13",
  boots: "M10 4h9v13l8 5v5H9v-5l1-6ZM10 9h9M9 24h18",
  blade: "M25 4l3 0-1 5-13 13-4-4ZM8 16l8 8M11 21l-6 6M4 25l3 3",
  bow: "M8 4c14 2 18 10 20 20M8 4l20 20M6 26 24 8M24 8h-5M24 8v5",
  staff: "M6 28 20 12M20 12c-4-4 0-9 5-8 5 1 4 8-1 8-2 0-3-2-2-3M20 12l3 3",
  mace: "M5 28 17 15M15 7l4-3 9 9-3 4-6 1-5-5Z",
  shield:
    "M16 4c4 2 7 3 11 3 0 10-3 17-11 21C8 24 5 17 5 7c4 0 7-1 11-3ZM16 10v11M11 15h10",
  quiver:
    "M9 12h11l-3 16H9ZM11 12 9 4M15 12V4M19 12l3-8M7 6l2-2 2 2M20 5l2-1 1 2",
  jewel: "M10 5h12l6 8-12 15L4 13ZM4 13h24M10 5l6 8 6-8M16 13v15",
  flask: "M13 4h6v6l5 8a7 7 0 0 1-6 10h-4a7 7 0 0 1-6-10l5-8ZM12 4h8M9 18h14",
  gem: "M16 4l8 7v10l-8 7-8-7V11ZM8 11l8 4 8-4M16 15v13",
  coin: "M16 5a11 11 0 1 0 .01 0M16 10l5 6-5 6-5-6Z",
  map: "M5 8l7-3 8 3 7-3v19l-7 3-8-3-7 3ZM12 5v19M20 8v19",
  rune: "M9 4h14l3 6v12l-3 6H9l-3-6V10ZM14 10v12M14 11l6 4-6 4",
  item: "M16 4 27 16 16 28 5 16ZM16 11l4.5 5-4.5 5-4.5-5Z",
};
export type Glyph = keyof typeof GLYPHS;

const C = ItemCategory;
const KINDS: Array<[Glyph, ItemCategory[]]> = [
  ["ring", [C.Ring]],
  ["amulet", [C.Amulet, C.Talisman, C.Trinket]],
  ["belt", [C.Belt]],
  ["helmet", [C.Helmet]],
  ["chest", [C.BodyArmour]],
  ["gloves", [C.Gloves]],
  ["boots", [C.Boots]],
  [
    "blade",
    [
      C.Dagger,
      C.RuneDagger,
      C.Claw,
      C.OneHandedSword,
      C.TwoHandedSword,
      C.OneHandedAxe,
      C.TwoHandedAxe,
      C.Spear,
    ],
  ],
  ["bow", [C.Bow, C.Crossbow]],
  ["staff", [C.Staff, C.Warstaff, C.Wand, C.Sceptre]],
  ["mace", [C.OneHandedMace, C.TwoHandedMace, C.Flail]],
  ["shield", [C.TowerShield, C.Targe, C.CrestShield, C.Buckler, C.Focus]],
  ["quiver", [C.Quiver]],
  ["jewel", [C.Jewel, C.AbyssJewel, C.ClusterJewel]],
  ["flask", [C.Flask, C.Charm, C.Tincture]],
  ["gem", [C.Gem, C.SkillGem, C.SupportGem, C.MetaGem, C.UncutGem]],
  ["coin", [C.Currency, C.AssassinCoin]],
  ["map", [C.Map, C.Waystone, C.Tablet, C.MapFragment]],
  ["rune", [C.Augment]],
];
const BY_CATEGORY = new Map(
  KINDS.flatMap(([glyph, cats]) => cats.map((c) => [c, glyph] as const)),
);
export const glyphOf = (category?: string | null): Glyph =>
  BY_CATEGORY.get(category as ItemCategory) ?? "item";

/** "Ring 1", "Weapon 2" and the like, for a slot with nothing in it */
export function glyphOfSlot(slot: string): Glyph {
  const s = slot.toLowerCase();
  const hit = (
    [
      ["ring", "ring"],
      ["amulet", "amulet"],
      ["belt", "belt"],
      ["helm", "helmet"],
      ["body", "chest"],
      ["glove", "gloves"],
      ["boot", "boots"],
      ["weapon", "blade"],
      ["off", "blade"],
      ["jewel", "jewel"],
      ["flask", "flask"],
      ["charm", "flask"],
    ] as Array<[string, Glyph]>
  ).find(([word]) => s.includes(word));
  return hit?.[1] ?? "item";
}

/** One of each kind, for a slot that is empty or an item without a picture */
export const KIND_ART: Record<Glyph, string> = {
  ring: "Iron Ring",
  amulet: "Crimson Amulet",
  belt: "Rawhide Belt",
  helmet: "Rusted Greathelm",
  chest: "Rusted Cuirass",
  gloves: "Stocky Mitts",
  boots: "Rough Greaves",
  blade: "Glass Shank",
  bow: "Crude Bow",
  staff: "Ashen Staff",
  mace: "Wooden Club",
  shield: "Splintered Tower Shield",
  quiver: "Broadhead Quiver",
  jewel: "Ruby",
  flask: "Lesser Life Flask",
  gem: "Uncut Skill Gem",
  coin: "Exalted Orb",
  map: "Waystone (Tier 1)",
  rune: "Iron Rune",
  item: "",
};

/** Which of the game's colors an item wears */
export function toneOf(rarity?: string | null, category?: string | null) {
  if (rarity) {
    const r = rarity.toLowerCase();
    if (["normal", "magic", "rare", "unique"].includes(r)) return r;
  }
  const glyph = glyphOf(category);
  return glyph === "coin" || glyph === "gem" ? glyph : "normal";
}
