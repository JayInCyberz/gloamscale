// Permanent campaign bonuses in 1.0. res marks a resistance bonus.
export interface CampaignBonus {
  id: string;
  act: number;
  where: string;
  what: string;
  gives: string;
  res: boolean;
  /** what the passive tree lists it under; the weapon set points have none */
  node?: number;
}

export const CAMPAIGN: CampaignBonus[] = [
  {
    id: "beira",
    act: 1,
    where: "Clearfell",
    what: "Kill Beira of the Rotten Pack",
    gives: "+10% cold resistance",
    res: true,
    node: 34570,
  },
  {
    id: "crowbell",
    act: 1,
    where: "Hunting Grounds",
    what: "Kill The Crowbell",
    gives: "2 weapon set points",
    res: false,
  },
  {
    id: "mists",
    act: 1,
    where: "Freythorn",
    what: "Kill The King in the Mists, use the Gembloom Skull",
    gives: "+30 Spirit",
    res: false,
    node: 46213,
  },
  {
    id: "una",
    act: 1,
    where: "Ogham Farmlands",
    what: "Return Una's Lute",
    gives: "2 weapon set points",
    res: false,
  },
  {
    id: "candle",
    act: 1,
    where: "Ogham Manor",
    what: "Kill Candlemass",
    gives: "+20 maximum life",
    res: false,
    node: 17386,
  },
  {
    id: "kabala",
    act: 2,
    where: "Keth",
    what: "Kill Kabala, Constrictor Queen",
    gives: "2 weapon set points",
    res: false,
  },
  {
    id: "relics",
    act: 2,
    where: "Valley of the Titans",
    what: "Place both relics in the altar",
    gives: "Charm slot, plus a charm bonus you pick",
    res: false,
    node: 22820,
  },
  {
    id: "letter",
    act: 2,
    where: "Deshar",
    what: "Bring the Final Letter to Shambrin",
    gives: "2 weapon set points",
    res: false,
  },
  {
    id: "garukhan",
    act: 2,
    where: "The Spires of Deshar",
    what: "Use the Sisters of Garukhan shrine",
    gives: "+10% lightning resistance",
    res: true,
    node: 49308,
  },
  {
    id: "silverfist",
    act: 3,
    where: "Jungle Ruins",
    what: "Kill Mighty Silverfist",
    gives: "2 weapon set points",
    res: false,
  },
  {
    id: "venom",
    act: 3,
    where: "The Venom Crypts",
    what: "Bring Corpse-snake Venom to Servi",
    gives: "Pick stun threshold, ailment threshold or mana regeneration",
    res: false,
    node: 52660,
  },
  {
    id: "blackjaw",
    act: 3,
    where: "Jiquani's Machinarium",
    what: "Kill Blackjaw, use the Flame Core",
    gives: "+10% fire resistance",
    res: true,
    node: 49123,
  },
  {
    id: "bog",
    act: 3,
    where: "The Azak Bog",
    what: "Kill Ignagduk, use the Gemrot Skull",
    gives: "+30 Spirit",
    res: false,
    node: 14354,
  },
  {
    id: "heart",
    act: 3,
    where: "Aggorat",
    what: "Sacrifice a heart at the altar",
    gives: "2 weapon set points",
    res: false,
  },
  {
    id: "journey",
    act: 4,
    where: "Journey's End",
    what: "Finish Dark Mists (Omniphobia)",
    gives: "2 weapon set points",
    res: false,
  },
  {
    id: "hinekora",
    act: 4,
    where: "Halls of the Dead",
    what: "Finish the trial for Navali",
    gives: "2 weapon set points",
    res: false,
  },
  {
    id: "tasalio",
    act: 4,
    where: "Halls of the Dead",
    what: "Tasalio's Test: pick the tattoo",
    gives: "+5% cold resistance (or +5 Intelligence)",
    res: true,
    node: 61559,
  },
  {
    id: "tawhoa",
    act: 4,
    where: "Halls of the Dead",
    what: "Tawhoa's Test: pick the tattoo",
    gives: "+5% lightning resistance (or +5 Dexterity)",
    res: true,
    node: 30762,
  },
  {
    id: "ngamahu",
    act: 4,
    where: "Halls of the Dead",
    what: "Ngamahu's Test: pick the tattoo",
    gives: "+5% fire resistance (or +5 Strength)",
    res: true,
    node: 7855,
  },
  {
    id: "navali",
    act: 4,
    where: "Eye of Hinekora",
    what: "Pay respects at Navali's Rest",
    gives: "5% increased maximum mana",
    res: false,
    node: 9654,
  },
  {
    id: "shark",
    act: 4,
    where: "Whakapanu Island",
    what: "Kill the Great White One, see Kaimana",
    gives: "Pick one of two defence bonuses",
    res: false,
    node: 61963,
  },
  {
    id: "justice",
    act: 4,
    where: "Abandoned Prison",
    what: "Use the Goddess of Justice statue",
    gives: "30% more from life or mana flasks",
    res: false,
    node: 64768,
  },
  {
    id: "vial",
    act: 5,
    where: "The Cisterns",
    what: "Destroy the Roach Nests, drink the Mysterious Vial",
    gives: "5% increased maximum life",
    res: false,
    node: 48343,
  },
  {
    id: "thrax",
    act: 5,
    where: "The Grand Arena",
    what: "Kill Thrax and bring Veronica back",
    gives: "2 weapon set points",
    res: false,
  },
  {
    id: "blight",
    act: 5,
    where: "Blighted Crypt",
    what: "Use the Gemcrust Skull",
    gives: "+40 Spirit",
    res: false,
    node: 55625,
  },
  {
    id: "armando",
    act: 5,
    where: "Den of Pleasure",
    what: "Kill Armando",
    gives: "2 weapon set points",
    res: false,
  },
  {
    id: "oriana",
    act: 6,
    where: "Oriana's Dream",
    what: "Kill Oriana the Fractured",
    gives: "2 weapon set points",
    res: false,
  },
  {
    id: "doryani",
    act: 6,
    where: "The Ziggurat Refuge",
    what: "Talk to Doryani after the campaign",
    gives: "2 weapon set points",
    res: false,
  },
];

/** What a Boon is for, by its name on a Remnant: each once per character */
const boon = (
  name: string,
  gives: string,
  res: boolean,
  node?: number,
): LaterBonus => ({
  id: `boon-${name.toLowerCase()}`,
  where: "Expedition, a rare Remnant with ten runes",
  what: `${name}'s Boon`,
  gives,
  res,
  node,
});

export type LaterBonus = Omit<CampaignBonus, "act">;

/** Permanent bonuses that only the endgame has */
export const AFTER: LaterBonus[] = [
  {
    id: "martyr",
    where: "Site of the Chosen, behind the Origin Tower",
    what: "Claim the Martyr's blessing, once the Arbiter of Ash is beaten",
    gives: "1 passive point",
    res: false,
  },
  boon("Olroth", "1 weapon set point", false),
  boon("Vorana", "+5% to fire, cold and lightning resistance", true, 44745),
  boon("Uhtred", "+10 Spirit", false, 7753),
  boon("Medved", "5% increased maximum life and mana", false, 57906),
];

/** The bonus a Remnant's reward is, if it is one */
export const boonNamed = (name: string) =>
  AFTER.find((b) => b.id.startsWith("boon-") && b.what === name) ?? null;

/** Which of them a passive tree says you took; none when it lists no such thing,
 * because then it only doesn't know */
export const takenIn = (nodes: Iterable<number>): string[] => {
  const own = new Set(nodes);
  return [...CAMPAIGN, ...AFTER]
    .filter((c) => c.node && own.has(c.node))
    .map((c) => c.id);
};
