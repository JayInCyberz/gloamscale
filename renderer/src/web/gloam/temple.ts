// The Vaal Temple as a puzzle: which room raises which. The table is Output Lag's
// for 1.0.1; Raiddex names the same pairs for the rooms it covers.
import type { Source } from "./farms";

export interface TempleRoom {
  id: string;
  name: string;
  /** what the card says at tier 1 */
  first: string;
  /** rooms beside it that raise it a tier */
  from: string[];
  /** how many Generators have to reach it with a Path that points at it */
  power?: number;
  /** what else raises it, or is special about it */
  also?: string;
  pays: string;
}
export const ROOMS: TempleRoom[] = [
  {
    id: "smithy",
    name: "Smithy",
    first: "Bronzeworks",
    from: ["golem"],
    power: 1,
    also: "Tier 3 and 4 have a bench that adds quality past 20%. At tier 4 its boss drops more Infusers.",
    pays: "rarer items in chests, and Infusers to sell",
  },
  {
    id: "golem",
    name: "Golem Works",
    first: "Workshop",
    from: [],
    power: 2,
    pays: "the Smithy beside it, and nothing by itself",
  },
  {
    id: "generator",
    name: "Generator",
    first: "Dynamo",
    from: ["thaumaturge", "sacrifice"],
    also: "It joins on only where the exit of a Path points at it, and reaches further with each tier.",
    pays: "power for Smithies, Golem Works and Synthflesh Labs",
  },
  {
    id: "armoury",
    name: "Armoury",
    first: "Depot",
    from: ["smithy", "alchemy"],
    pays: "stronger human monsters, and a tier for Garrisons",
  },
  {
    id: "garrison",
    name: "Garrison",
    first: "Guardhouse",
    from: ["commander", "armoury"],
    also: "At tier 1 beside a Spymaster it turns into a Legion Barracks (rare monsters), beside a Synthflesh Lab into a Transcendent Barracks (magic ones).",
    pays: "more packs of monsters",
  },
  {
    id: "commander",
    name: "Commander",
    first: "Commander's Chamber",
    from: ["garrison"],
    also: "Up to three Garrisons count.",
    pays: "rare monsters that drop more",
  },
  {
    id: "spymaster",
    name: "Spymaster",
    first: "Spymaster's Study",
    from: [],
    also: "It rises when you beat other Spymasters, and is the only room with Juatalotli's Medallion.",
    pays: "Medallions that keep a room",
  },
  {
    id: "alchemy",
    name: "Alchemy Lab",
    first: "Chamber of Souls",
    from: ["thaumaturge"],
    also: "Up to two Thaumaturges count.",
    pays: "rarer items from monsters, and gold",
  },
  {
    id: "thaumaturge",
    name: "Thaumaturge",
    first: "Thaumaturge's Laboratory",
    from: ["sacrifice"],
    pays: "a tier for Alchemy Labs, Generators and Corruption Chambers",
  },
  {
    id: "sacrifice",
    name: "Sacrificial Chamber",
    first: "Altar of Sacrifice",
    from: [],
    also: "Only a Sacrifice Room card or Quipolatl's Medallion raises it. From tier 3 it is gone after you use its device.",
    pays: "rare chests, and a unique item",
  },
  {
    id: "corruption",
    name: "Corruption Chamber",
    first: "Crimson Hall",
    from: ["thaumaturge", "sacrifice"],
    also: "From tier 3 its device corrupts a corrupted item again, which can destroy it, and the room is gone after that.",
    pays: "more mods on rare monsters",
  },
  {
    id: "synthflesh",
    name: "Synthflesh Lab",
    first: "Prosthetic Research",
    from: ["surgeon"],
    power: 1,
    pays: "experience",
  },
  {
    id: "surgeon",
    name: "Flesh Surgeon",
    first: "Surgeon's Ward",
    from: ["synthflesh"],
    pays: "unique monsters that drop more",
  },
];
const roomOf = (id: string) => ROOMS.find((r) => r.id === id);

export interface Placing {
  room: TempleRoom;
  /** of the rooms you picked: these raise it */
  beside: string[];
  /** of the rooms you picked: these get a tier from it */
  raises: string[];
  /** cards to wait for */
  wants: string[];
  /** Generators it still lacks; it says how to join them either way */
  power: number;
  lacksPower: boolean;
}
/** Where each room goes, for the cards in front of you and what stands already.
 * The room with the most partners comes first. */
export function placings(picked: string[]): Placing[] {
  const has = new Set(picked);
  const names = (ids: string[]) => ids.map((id) => roomOf(id)!.name);
  return picked
    .flatMap((id) => roomOf(id) ?? [])
    .map((room) => ({
      room,
      beside: names(room.from.filter((id) => has.has(id))),
      raises: names(
        ROOMS.filter((r) => r.from.includes(room.id) && has.has(r.id)).map(
          (r) => r.id,
        ),
      ),
      wants: names(room.from.filter((id) => !has.has(id))),
      power: room.power ?? 0,
      lacksPower: Boolean(room.power) && !has.has("generator"),
    }))
    .sort(
      (a, b) =>
        b.beside.length + b.raises.length - a.beside.length - a.raises.length,
    );
}

export const LAYOUTS: Array<{ name: string; how: string; pays: string }> = [
  {
    name: "On the side",
    how: "Three Temple Tablets on maps you run anyway, and the temple whenever you have 60 crystals, which is ten runs.",
    pays: "The best choice for most players.",
  },
  {
    name: "Architect, then Atziri",
    how: "A straight line of Paths from the entrance, rooms on its sides and far ends. Kill the Architect in one run and Atziri in the next, never both in one. After an Architect kill place the currency vault first.",
    pays: "Ready in half an hour, about 1 divine for each Atziri kill.",
  },
  {
    name: "Smithies",
    how: "Rows of Smithies with Golem Works between them, an Armoury and a Generator, all up to tier 4. Keep the rows away from the way to the bosses, and never kill Atziri.",
    pays: "3 to 4 hours to build, then 3 to 4 divines a run by one guide.",
  },
];

/** What the temple drops to sell */
export const TEMPLE_GOODS: Array<{ name: string; does: string }> = [
  {
    name: "Vaal Catalysing Infuser",
    does: "quality on a ring or amulet past the cap",
  },
  {
    name: "Architect's Orb",
    does: "changes corrupted gear again, or destroys it",
  },
  {
    name: "Vaal Blacksmith's Infuser",
    does: "quality on a weapon past the cap",
  },
  {
    name: "Vaal Armourer's Infuser",
    does: "quality on armour past the cap",
  },
  {
    name: "Vaal Arcanist's Infuser",
    does: "quality on a wand, staff or sceptre past the cap",
  },
  {
    name: "Vaal Cultivation Orb",
    does: "swaps up to two mods of a corrupted Vaal unique",
  },
  { name: "Core Destabiliser", does: "changes a soul core, or destroys it" },
  {
    name: "Crystallised Corruption",
    does: "changes a corrupted skill gem again, or destroys it",
  },
];
export const templePays = (priceOf: (name: string) => number | null) =>
  TEMPLE_GOODS.map((g) => ({ ...g, ex: priceOf(g.name) })).sort(
    (a, b) => (b.ex ?? 0) - (a.ex ?? 0),
  );

export const MEDALLIONS: Array<[name: string, does: string]> = [
  ["Quipolatl's", "a room gets one tier. Two on one room do no more."],
  ["Juatalotli's", "a room stays the next time rooms fall away."],
  ["Uromoti's", "adds the room it names to your cards."],
  ["Puhuarte's", "draws the cards you have left anew."],
  ["Hayoxi's", "draws a Restricted Room anew."],
  ["Estazunti's", "one more Restricted Room after the Architect."],
  ["Zantipi's", "a random waystone mod on the whole temple."],
];

export const TEMPLE_TIPS: string[] = [
  "A Path joins another Path only if an exit on the card you place points at it. Cards can't be turned.",
  "Rooms fall away after each run, from the loose ends. Put rooms you don't need at the ends, behind the ones you want to keep.",
  "For tier 3 a room usually needs one partner of each kind. Two of the same don't count twice, unless it says so here.",
  "Tier 4 needs Transcendent Progress on the temple's atlas tree.",
  "The Architect's door opens after about half of the rooms. In a temple of level 75 or more, beating him opens Medallions, Restricted Rooms and the way to Atziri.",
  "Restricted Rooms join onto anything beside them and are gone after the run, whether you went in or not. So place them only where you will get to them.",
  "Pick up Atziri's Medallion before you leave, or her vault stays shut.",
];

export const TEMPLE_SOURCES: Source[] = [
  {
    name: "Output Lag, room upgrades",
    url: "https://outputlag.com/guides/path-of-exile-2-temple-of-atziri/",
    date: "2026-12-29",
  },
  {
    name: "ConquestCapped, temple farming",
    url: "https://conquestcapped.com/guides/path-of-exile-2/temple-farming/",
    date: "2026-12-29",
  },
  {
    name: "Guides Factory, temple",
    url: "https://guides-factory.com/guides/poe2-temple-guide",
    date: "2026-12-26",
  },
  {
    name: "Raiddex, Atziri's Temple",
    url: "https://raiddex.com/en/path-of-exile-2/guides/atziris-temple",
    date: "2026-12-26",
  },
];
