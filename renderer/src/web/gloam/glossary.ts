// Words of crafting and combat, for the search. What each orb does comes from
// craft.ts, so the two never say different things.
import { saysOf } from "./says";
import { CRAFT_OMENS, LORD_OMENS } from "./bench";
import { orbDoes } from "./craft";
import { WORDS } from "./why";

export interface Term {
  name: string;
  says: string;
  /** other words people look for */
  also?: string;
}

const MORE: Term[] = [
  {
    name: "Item level",
    also: "ilvl",
    says: "Set when an item drops, from the area's level. It decides which tiers a mod can roll, so a good base with a low level can't get the best ones.",
  },
  {
    name: "Implicit",
    says: "The line every item of that base has. It takes no prefix or suffix spot, and most orbs leave it alone.",
  },
  {
    name: "Corrupted",
    also: "corruption vaal",
    says: "Changed by a Vaal Orb, for better, worse or not at all. After that no orb can change it.",
  },
  {
    name: "Omen",
    says: "Steers the next orb it names, for example to touch only prefixes. Keep it in your inventory, right click it to turn it on, and that orb uses it up.",
  },
  {
    name: "Desecrate",
    also: "desecration bone abyss well of souls reveal",
    says: "Adds a hidden mod with a bone from the Abyss. At the Well of Souls you see three and keep one. An item can get this once.",
  },
  {
    name: "Reforging and Forgemarks",
    also: "reforge reforging bench forgemark",
    says: "A Forgemark marks a mod you pick. The Reforging Bench swaps it for a random one of the same side and locks it. An item can be reforged once. The plain Forgemarks (Crimson Iron, Scarlet Hide, Vermilion Gold) only work up to item level 64.",
  },
  {
    name: "Essence",
    says: "Puts one named mod on an item, every time. Plain ones turn a magic item rare. Perfect ones and a few special kinds swap a random mod on a rare one.",
  },
  {
    name: "Rune sockets",
    also: "rune socket artificer",
    says: "Weapons and armour can hold runes. An Artificer's Orb adds a socket. A new rune can go over an old one, but the old one is gone.",
  },
  {
    name: "Quality",
    says: "Raises a weapon's physical damage or an armour's defences, on top of its own mods. Do it before you compare two pieces.",
  },
  {
    name: "Catalyst",
    says: "Gives a ring or amulet quality that makes one kind of mod stronger, such as resistances or life. The Refined ones do that for jewels.",
  },
  {
    name: "Spirit",
    says: "Pays for skills that stay on, such as auras and companions. It comes from the campaign, amulets, body armour and a few other places.",
  },
  {
    name: "Energy shield",
    also: "es",
    says: "Takes damage before your life does. Chaos damage takes twice as much of it.",
  },
  {
    name: "Chaos resistance",
    also: "chaos res",
    says: "Starts at 0% and most gear lacks it, so buyers pay for it. Chaos damage takes twice as much energy shield, which makes it matter more on a shield build.",
  },
  {
    name: "Weapon set points",
    also: "weapon swap passive",
    says: "Passive points that count only for one weapon set. The tree changes with your weapons, so each set can be built for its own skill.",
  },
  {
    name: "DPS",
    also: "damage per second",
    says: "The average hit, crits counted in, times hits per second. With two weapons the hits take turns, so both count.",
  },
  {
    name: "Tribute",
    also: "ritual favour favor",
    says: "What you earn at Ritual Altars and spend on Favours in that map. Farm, Ritual works out which one gives the most for it.",
  },
];

const ORBS = [
  "Orb of Transmutation",
  "Orb of Augmentation",
  "Regal Orb",
  "Orb of Alchemy",
  "Exalted Orb",
  "Chaos Orb",
].flatMap((o) =>
  /Alchemy/.test(o) ? [o] : [o, `Greater ${o}`, `Perfect ${o}`],
);
const OTHER: Record<string, string> = {
  "Orb of Annulment":
    "Takes one random mod away. With an omen you choose the side, without one it can take your best mod.",
  "Divine Orb":
    "Rolls the numbers of every mod again, inside their tiers. Worth it only on items that sell for far more than the orb.",
  "Vaal Orb":
    "Corrupts the item: better, worse or nothing. No orb works on it after that, so it goes last.",
  "Artificer's Orb": "Adds a rune socket to a weapon or armour.",
  "Fracturing Orb":
    "Locks one random mod for good on a rare item with four or more mods. You can't pick which.",
};

/** What a crafting item does, in general, or "" */
export function whatDoes(name: string): string {
  if (OTHER[name]) return OTHER[name];
  if (/^Omen of (Sinistral|Dextral|Whittling)/.test(name)) {
    if (/Whittling/.test(name))
      return "The next Chaos Orb takes the mod with the lowest level, so your good high ones are safe.";
    const side = /Sinistral/.test(name) ? "prefix" : "suffix";
    const rest = side === "prefix" ? "suffixes" : "prefixes";
    if (/Exaltation/.test(name))
      return `The next Exalted Orb adds a ${side}, never a ${rest === "suffixes" ? "suffix" : "prefix"}.`;
    if (/Necromancy/.test(name))
      return `The next bone adds a ${side}, never a ${rest === "suffixes" ? "suffix" : "prefix"}.`;
    if (/Erasure/.test(name))
      return `The next Chaos Orb takes a ${side}, so your ${rest} are safe.`;
    if (/Crystallisation/.test(name))
      return `The next Perfect Essence takes a ${side}, so your ${rest} are safe.`;
    return "";
  }
  const lord = Object.entries(LORD_OMENS).find(([, omen]) => omen === name);
  if (lord)
    return `The next bone on a weapon, ring or amulet offers a mod of ${lord[0]} among the three you pick from. Only bones bring those.`;
  if (/^Omen/.test(name)) return saysOf(name);
  if (/Essence| Alloy$|(^| )(Rib|Jawbone|Collarbone)$/.test(name))
    return orbDoes(name);
  if (ORBS.includes(name)) return orbDoes(name);
  return saysOf(name);
}

/** crafting items worth finding even before prices have loaded */
export const CRAFT_ITEMS = [...ORBS, ...Object.keys(OTHER), ...CRAFT_OMENS];
export const TERMS: Term[] = [
  ...WORDS.map(([name, says]) => ({
    name,
    says,
    ...(name === "Resistance cap" && {
      also: "resistances res max maximum 75 cold fire lightning",
    }),
  })),
  ...MORE,
];
