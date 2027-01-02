// The eight challenges of Conquerors of Wraeclast, as three guides list them alike.
// What the app knows already counts by itself; the rest is ticked by hand and kept
// with the steps of the endgame paths.
import type { Source } from "./farms";

export const CHALLENGE_SOURCES: Source[] = [
  {
    name: "Exilesbase, challenges",
    url: "https://exilesbase.com/blog/poe2-conquerors-of-wraeclast-challenges",
    date: "2026-12-28",
  },
  {
    name: "PoeStash, challenges",
    url: "https://www.poestash.com/poe2/challenges",
    date: "2026-12-23",
  },
  {
    name: "ExpCarry, challenges",
    url: "https://expcarry.com/poe-2-conquerors-challenges-guide",
    date: "2026-12-17",
  },
];

export interface Part {
  text: string;
  /** kept in the steps of the endgame paths */
  id?: string;
  /** campaign bonuses, which are ticked with those of the XP page */
  bonus?: string[];
  /** a reforging material, by its name on the market */
  material?: string;
  /** see bosses.ts */
  boss?: string;
}
export interface Challenge {
  id: string;
  name: string;
  what: string;
  /** how many of the parts it takes */
  need: number;
  parts: Part[];
  level?: number;
  tip?: string;
}

const bonus = (text: string, ...ids: string[]): Part => ({ text, bonus: ids });
const step = (id: string, text: string, boss?: string): Part => ({
  id,
  text,
  boss,
});
const MATERIALS = [
  "Sanguar Resin",
  "Crimson Iron",
  "Sanguine Iron",
  "Sovereign Iron",
  "Sanguar Thread",
  "Scarlet Hide",
  "Incurable Hide",
  "Undying Hide",
  "Sanguar Oil",
  "Vermilion Gold",
  "Auric Gold",
  "Eternal Gold",
  "Raw Bloodstone",
  "Bloodvial of Komaki",
  "Bloodvial of Eldra",
  "Bloodvial of Rithva",
  "Bloodvial of Sevira",
];

export const CHALLENGES: Challenge[] = [
  {
    id: "general",
    name: "The General",
    what: "Win Varric's battle in each act",
    need: 5,
    parts: [
      step("ch-ogham", "Ogham Prison, act 1"),
      step("ch-arid", "Arid Reservoir, act 2"),
      step("ch-azak", "Azak Village, act 3"),
      step("ch-raider", "Raider Village, act 4"),
      step("ch-heretical", "Heretical Temple, act 5"),
    ],
  },
  {
    id: "collector",
    name: "The Collector",
    what: "Take 14 permanent bonuses of the campaign",
    need: 14,
    tip: "These make your character stronger too, so they come first.",
    parts: [
      bonus("Beira of the Rotten Pack, Clearfell", "beira"),
      bonus("The King in the Mists, Freythorn", "mists"),
      bonus("Candlemass, Ogham Manor", "candle"),
      bonus("Medallion, Valley of the Titans", "relics"),
      bonus("Sisters of Garukhan, Spires of Deshar", "garukhan"),
      bonus("Ignagduk, the Azak Bog", "bog"),
      bonus("Venom Draught, Venom Crypts", "venom"),
      bonus("Blackjaw, Jiquani's Machinarium", "blackjaw"),
      bonus("Great White One, Whakapanu Island", "shark"),
      bonus("Goddess of Justice, Abandoned Prison", "justice"),
      bonus("Navali's Rest, Eye of Hinekora", "navali"),
      bonus(
        "Ancestral Tattoos, Halls of the Dead",
        "tasalio",
        "tawhoa",
        "ngamahu",
      ),
      bonus("Waterwheel, the Cisterns", "vial"),
      bonus("Source of the Blight, Blighted Crypt", "blight"),
    ],
  },
  {
    id: "ascendent",
    name: "The Ascendent",
    what: "Get all eight ascendancy points",
    need: 4,
    parts: [
      step("ch-asc-1", "First trial, Sekhemas in act 2"),
      step("ch-asc-2", "Second trial, Chaos in act 3"),
      step(
        "ch-asc-3",
        "Third trial: a Djinn Barya of three floors or an Inscribed Ultimatum of ten rooms",
      ),
      step(
        "ch-asc-4",
        "Final trial: a Djinn Barya of four floors, or ten rooms and the Trialmaster",
      ),
    ],
  },
  {
    id: "master",
    name: "The Master",
    what: "Reach level 90",
    need: 1,
    level: 90,
    parts: [],
  },
  {
    id: "commander",
    name: "The Commander",
    what: "Build every upgrade of your castle",
    need: 1,
    tip: "Changing your faction throws away what you built.",
    parts: [step("ch-castle", "Castle fully upgraded")],
  },
  {
    id: "forgemaster",
    name: "The Forgemaster",
    what: "Use 12 different reforging materials",
    need: 12,
    tip: "They have to be used, not only owned. A cheap item of the right kind will do, a new one each time: an item can be reforged only once.",
    parts: MATERIALS.map((m) => ({
      id: `ch-use-${m.toLowerCase().replaceAll(" ", "-")}`,
      text: m,
      material: m,
    })),
  },
  {
    id: "wayfarer",
    name: "The Wayfarer",
    what: "Finish three of six endgame goals",
    need: 3,
    parts: [
      step("exp-ocean", "A Grand Expedition"),
      step("breach-hive", "A Hive Fortress"),
      step("ch-depths", "The boss of an Abyssal Depths"),
      step("rit-rite", "Five maps in a Rite of the Nameless"),
      step("del-sim", "A Simulacrum"),
      step("temple-architect", "Xipocado, in Atziri's Temple"),
    ],
  },
  {
    id: "reaper",
    name: "The Reaper",
    what: "Kill the four bosses of the league",
    need: 4,
    tip: "Since 1.0.1 the three Warlords can only be beckoned in maps of tier 15 and up.",
    parts: [
      step("ch-eldra", "Eldra, Warlord of Rathmire"),
      step("ch-rithva", "Rithva, Warlord of Lazarin"),
      step("ch-laukoto", "Laukoto, Warlord of Morukoa"),
      step("ch-sevira", "Sevira, Sovereign of Silas", "sevira"),
    ],
  },
];

/** What each number of finished challenges brings; all of it is looks only */
const REWARDS: Record<number, string> = {
  1: "a totem for your hideout",
  2: "the Lordsworn Boots",
  4: "the Lordsworn Gloves",
  6: "the Lordsworn Body Armour",
  8: "the Lordsworn Helmet",
};

/** What the app knows of you */
export interface Known {
  steps: string[];
  bonuses: string[];
  level: number;
}
export const partDone = (p: Part, k: Known) =>
  p.bonus
    ? p.bonus.every((b) => k.bonuses.includes(b))
    : k.steps.includes(p.id!);
export function countOf(c: Challenge, k: Known): number {
  if (c.level) return k.level >= c.level ? 1 : 0;
  return Math.min(c.need, c.parts.filter((p) => partDone(p, k)).length);
}

/** "2 of 8 done. Two more bring the Lordsworn Gloves." */
export function sayChallenges(k: Known): string {
  const done = CHALLENGES.filter((c) => countOf(c, k) >= c.need).length;
  const at = Object.keys(REWARDS)
    .map(Number)
    .find((n) => n > done);
  const head = `${done} of ${CHALLENGES.length} done.`;
  if (!at) return `${head} You have every reward.`;
  const left = at - done;
  return `${head} ${left === 1 ? "One more brings" : "Two more bring"} ${REWARDS[at]}.`;
}

/** The cheapest materials that are still missing, null when prices don't reach */
export function cheapestUse(
  k: Known,
  priceOf: (name: string) => number | null | undefined,
): { names: string[]; ex: number } | null {
  const c = CHALLENGES.find((x) => x.id === "forgemaster")!;
  const left = c.need - countOf(c, k);
  const open = c.parts
    .filter((p) => !partDone(p, k))
    .flatMap((p) => {
      const ex = priceOf(p.material!);
      return ex ? [{ name: p.material!, ex }] : [];
    })
    .sort((a, b) => a.ex - b.ex)
    .slice(0, left);
  if (!left || open.length < left) return null;
  return {
    names: open.map((o) => o.name),
    ex: open.reduce((sum, o) => sum + o.ex, 0),
  };
}
