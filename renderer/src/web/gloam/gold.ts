// What the Currency Exchange takes in gold for each one you ask for. The fee
// is paid when you place the order and lost when you cancel it yourself.
// Read by hand on 31 December 2026 from three guides that agree on these:
// timesaver.gg/blog/poe2-currency-exchange-gold-cost (24 Dec),
// conquestcapped.com/guides/path-of-exile-2/currency-flipping (13 Dec) and
// dving.net/guides/poe-2-currency-flipping-guide (16 Dec). They disagree on
// the Orb of Augmentation, so it is left out. Look again after each patch.
export const GOLD: Record<string, number> = {
  "Scroll of Wisdom": 1,
  "Orb of Transmutation": 50,
  "Exalted Orb": 120,
  "Regal Orb": 120,
  "Chaos Orb": 160,
  "Vaal Orb": 160,
  "Orb of Alchemy": 200,
  "Armourer's Scrap": 250,
  "Greater Exalted Orb": 360,
  "Greater Chaos Orb": 500,
  "Blacksmith's Whetstone": 500,
  "Arcanist's Etcher": 500,
  "Greater Jeweller's Orb": 600,
  "Glassblower's Bauble": 750,
  "Divine Orb": 800,
  "Omen of Whittling": 800,
  "Orb of Annulment": 1000,
  "Orb of Chance": 1000,
  "Artificer's Orb": 1000,
  "Gemcutter's Prism": 1000,
  "Fracturing Orb": 1000,
  "Perfect Exalted Orb": 1000,
  "Perfect Jeweller's Orb": 1000,
  "Perfect Chaos Orb": 1500,
  "Hinekora's Lock": 6000,
  "Mirror of Kalandra": 25000,
  // these only from the first of the three
  "Crimson Iron": 180,
  "Scarlet Hide": 180,
  "Vermilion Gold": 180,
  "Sanguine Iron": 540,
  "Incurable Hide": 540,
  "Auric Gold": 540,
  "Sovereign Iron": 1500,
  "Undying Hide": 1500,
  "Eternal Gold": 1500,
  "Perfect Flux": 5000,
  "Uncut Skill Gem (Level 19)": 4010,
  "Uncut Spirit Gem (Level 19)": 4010,
  "Uncut Skill Gem (Level 20)": 16107,
  "Uncut Spirit Gem (Level 20)": 16107,
};
export const COIN_GOLD = {
  exalted: GOLD["Exalted Orb"],
  chaos: GOLD["Chaos Orb"],
  divine: GOLD["Divine Orb"],
};
