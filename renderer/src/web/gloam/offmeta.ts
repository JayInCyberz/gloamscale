// Builds few people play that someone has shown to work. Each was played to
// endgame by the person named, and its code was opened and worked out in the
// app's own damage engine (`damage`, 2026-12-31). Written by hand; goes stale with a patch,
// so every entry carries its dates and the page says so.
import type { GloamConfig } from "./config";
import { deals, factsOf, type PlayStyle } from "./style";

/** Share of characters of level 90 and up in the trade league, in percent */
export const SHARES_FROM = {
  site: "mgn.gg",
  day: "2026-12-21",
  of: 124_060,
} as const;
export const SHARES: Record<string, number> = {
  "Master at Arms": 23.52,
  "Acolyte of Chayula": 14.13,
  "Infiltrator": 8.92,
  "Deadeye": 5.85,
  "Gemling Legionnaire": 5.77,
  "Infernalist": 5.64,
  "Titan": 4.55,
  "Assassin": 4.32,
  "Knight": 4.11,
  "Blood Mage": 3.01,
  "Ritualist": 2.39,
  "Spirit Walker": 2.3,
  "Stormweaver": 2,
  "Pathfinder": 1.94,
  "Lich": 1.82,
  "Shaman": 1.63,
  "Tactician": 1.61,
  "Smith of Kitava": 1.23,
  "Martial Artist": 1.08,
  "Chronomancer": 0.92,
  "Disciple of Varashta": 0.79,
  "Amazon": 0.53,
  "Oracle": 0.53,
  "Witchhunter": 0.45,
  "Warbringer": 0.44,
  "Invoker": 0.31,
  "Abyssal Lich": 0.18,
};

export interface OffMeta {
  id: string;
  name: string;
  className: string;
  ascendancy: string;
  /** the skill it is built on */
  main: string;
  /** whose picture to show, when that skill has none */
  art?: string;
  link: string;
  by: string;
  /** the level it was played to, and the day it was last seen */
  level: number;
  day: string;
  /** what the maker or the site said it cost, if anything */
  cost?: string;
  how: string[];
  needs: string;
  weak: string;
  /** the app's engine on the code as it is, against a pinnacle boss */
  damage: number;
  /** what that number leaves out or takes for granted */
  note?: string;
}

export const OFF_META: OffMeta[] = [
  {
    id: "bonestorm-totem",
    name: "Bonestorm totems",
    className: "Shadow",
    ascendancy: "Assassin",
    main: "Bonestorm",
    link: "https://pob.codes/b/jrGveZs5PBn",
    by: "Salty_Warrior",
    level: 93,
    day: "2026-12-27",
    cost: "about 4 exalted",
    damage: 22_900,
    note: "That leaves out what the impales add, so it plays stronger than it reads. It has beaten Xesht.",
    how: [
      "Spell Totem casts Bonestorm for you, so you never stand still to channel it.",
      "Bonestorm's shrapnel impales, which stores damage in the enemy, and an attack of yours pulls it out.",
    ],
    needs:
      "Power or endurance charges: every totem costs three of them. Without a source there are no totems.",
    weak: "Totems have to be placed again in every new pack, so it is slower in open maps than a build that runs.",
  },
  {
    id: "bone-cage-totem",
    name: "Bone Cage totems",
    className: "Druid",
    ascendancy: "Oracle",
    main: "Bone Cage",
    link: "https://maxroll.gg/poe2/pob/r07jhq0e",
    by: "Patrik3791",
    level: 94,
    day: "2026-12-30",
    cost: "about 1.8 divine",
    damage: 121_800,
    how: [
      "Bone Cage raises its spikes around whoever casts it. Cast by a totem in the middle of a pack, the spikes are where the enemies are and not where you are.",
      "The spikes pin what touches them, so the pack stands still while the totem goes on.",
    ],
    needs:
      "Power or endurance charges for the totems. The one that was played wears a Mageblood, which the cost may not include.",
    weak: "It has no evasion and little armour. One physical hit of about 2,900 kills it, so let the totems stand closer than you.",
  },
  {
    id: "father-frost",
    name: "Whispering Ice comets",
    className: "Druid",
    ascendancy: "Oracle",
    main: "Comet",
    link: "https://pobb.in/nJX-XFnQRsIO",
    by: "Kelvynn PoE",
    level: 96,
    day: "2026-12-28",
    cost: "about 2 divine",
    damage: 3_245_800,
    note: "It counts on steady crits to keep the energy coming.",
    how: [
      "The Whispering Ice is a staff that gives 2% spell damage for every 10 intelligence, so attributes on gear and tree turn into damage.",
      "Its Icestorm hits many times, each crit gives energy, and Cast on Critical turns that into comets.",
      "The staff also lowers elemental resistances by 50 to 60% on hit, a little less on bosses.",
    ],
    needs:
      "The Whispering Ice, and as much intelligence as you can get. This one also wears a Mageblood, which the cost may not include.",
    weak: "It lives on energy shield with 1 life. Until the comets have energy, nothing much happens.",
  },
  {
    id: "screamcatcher",
    name: "Screamcatcher bone cages",
    className: "Sorceress",
    ascendancy: "Disciple of Varashta",
    main: "Bone Cage",
    link: "https://pobb.in/crwFNKQmTo1l",
    by: "SoloHood",
    level: 93,
    day: "2026-12-25",
    damage: 274_400,
    note: "The screams come on top, about as much again while the target stays pinned.",
    how: [
      "Screamcatcher lets off Eternal Screams whenever you pin something, and Bone Cage pins everything it touches.",
      "Sine Aequo halves what it takes to pin, so the staff goes off on enemies that would otherwise shrug it off.",
      "Pinned enemies are pacified by the staff, which makes this safer than it looks.",
    ],
    needs: "Screamcatcher. Sine Aequo makes it comfortable.",
    weak: "The staff rules out elemental damage. What can't be pinned doesn't scream.",
  },
  {
    id: "ice-nova",
    name: "Ice Nova",
    className: "Sorceress",
    ascendancy: "Chronomancer",
    main: "Ice Nova",
    link: "https://pobb.in/G2oElSvtq9_J",
    by: "bLut",
    level: 95,
    day: "2026-12-30",
    cost: "about 39 exalted",
    damage: 132_300,
    note: "That is its Comet, which it uses on bosses. Ice Nova itself does 52,000 and clears the packs.",
    how: [
      "Ice Nova bursts around you, and it freezes whole packs, which is a defence as much as an attack.",
      "Frost Bomb leaves cold infusions, and the next Ice Nova that picks one up gets stronger.",
      "Orb of Storms does the same for Frost Wall with lightning.",
    ],
    needs:
      "A big energy shield, since you are often close. This one has 10,000 with chaos resistance on top.",
    weak: "Many buttons, and slow on the hardest bosses. It is safe rather than strong.",
  },
  {
    id: "shield-wall",
    name: "Shield Wall and warcries",
    className: "Warrior",
    ascendancy: "Smith of Kitava",
    main: "Shield Wall",
    link: "https://pobb.in/mcWmWLYxz6D7",
    by: "BitJoker",
    level: 96,
    day: "2026-12-25",
    damage: 119_400,
    how: [
      "Shield Wall puts a row of earth in the ground. Any warcry or slam of yours shatters all of it at once.",
      "The more armour the shield has, the harder it hits, so what keeps you alive is also what you hit with.",
    ],
    needs: "A shield with a lot of armour, and warcries that are ready often.",
    weak: "Two steps for every pack: wall, then shout. It is the sturdiest one here, not the fastest.",
  },
  {
    id: "infernal-step",
    name: "Oro's Sacrifice Infernal Step",
    className: "Warrior",
    ascendancy: "Smith of Kitava",
    main: "Infernal Step",
    link: "https://pobb.in/XglcSB22iANl",
    by: "Trypan",
    level: 89,
    day: "2026-12-14",
    cost: "about 0.07 divine for the sword",
    damage: 83_600,
    note: "More flames mean more damage, and more taken.",
    how: [
      "Oro's Sacrifice carries the skill. Each use teleports you into an enemy and marks you with a flame.",
      "Every flame raises the damage you do, the strikes you make and the damage you take. You ride it as high as your defences let you.",
    ],
    needs:
      "Oro's Sacrifice, from level 54, and fire resistance to stand your own fire.",
    weak: "It hurts you by design. Not one for hardcore.",
  },
  {
    id: "falling-thunder",
    name: "Redflare Falling Thunder",
    className: "Monk",
    ascendancy: "Martial Artist",
    main: "Falling Thunder",
    link: "https://pobb.in/o4P5PTiMUMga",
    by: "TovaDough",
    level: 95,
    day: "2026-12-18",
    cost: "about 1.5 divine",
    damage: 4_026_800,
    note: "Only for slams with power charges behind them.",
    how: [
      "Falling Thunder spends power charges to send lightning out of the slam.",
      "Redflare Conduit gives charges on hit and room for three more, so the next slam is loaded by the last one.",
    ],
    needs: "Redflare Conduit.",
    weak: "The body armour empties the charges when they are full and shocks you, so spend them before that. Elemental resistances were under the cap when it was read, so fix those.",
  },
  {
    id: "rapid-shot",
    name: "Rapid Shot",
    className: "Mercenary",
    ascendancy: "Gemling Legionnaire",
    main: "Rapid Shot",
    link: "https://pobb.in/nfiXNmDkzA8B",
    by: "Tanjar",
    level: 92,
    day: "2026-12-30",
    cost: "about 114 exalted",
    damage: 4_172_100,
    how: [
      "A crossbow with a big clip of heated bolts: hold the button and sweep.",
      "Every bolt is a hit from the weapon, so flat damage on gear counts many times a second.",
    ],
    needs: "A fast crossbow with a lot of damage.",
    weak: "It was played with chaos resistance at -30%. Fix that first.",
  },
  {
    id: "silverfist",
    name: "Mighty Silverfist companion",
    className: "Huntress",
    ascendancy: "Spirit Walker",
    main: "Companion: Mighty Silverfist",
    art: "Tame Beast",
    link: "https://pobb.in/f3GLc1f0S-id",
    by: "Jrad",
    level: 90,
    day: "2026-12-29",
    cost: "self-found, on ordinary rares",
    damage: 99_700,
    note: "That is one beast. The ghostly protector beside it does nearly as much again.",
    how: [
      "A tamed boss does the fighting. Your points go into the companion and into staying alive.",
      "It was played in hardcore without trading, so it doesn't depend on any one item.",
    ],
    needs: "Taming the beast yourself, which is a small hunt.",
    weak: "The companion decides whom it hits. You steer it, you don't aim it.",
  },
];

/** your own class first, then the rarest */
export const ordered = (list: OffMeta[], className: string) =>
  [...list].sort(
    (a, b) =>
      Number(b.className === className) - Number(a.className === className) ||
      (SHARES[a.ascendancy] ?? 0) - (SHARES[b.ascendancy] ?? 0),
  );

/**
 * Skills your weapons can carry in place of your main one: they do damage by
 * themselves, are used the same way and fit what you hold.
 */
export function othersFor(
  cfg: GloamConfig,
  s: PlayStyle,
  gems: string[],
): string[] {
  if (!s.main || s.way === "minion") return [];
  const own = new Set((cfg.character?.skills ?? []).map((x) => x.name));
  const kind = s.way === "spell" ? "Spell" : "Attack";
  return gems.filter((name) => {
    const f = factsOf(name);
    if (!f || own.has(name) || !deals(f) || !f.kinds.has(kind)) return false;
    if (kind === "Spell" && f.kinds.has("Attack")) return false;
    // a finisher can't be the skill you use all the time
    if (/\bGlory\b/.test(f.text)) return false;
    if (
      [
        "Persistent",
        "Warcry",
        "Buff",
        "EmpowersOtherSkill",
        "CreatesMinion",
        "Meta",
        "Herald",
        "Travel",
      ].some((k) => f.kinds.has(k))
    )
      return false;
    return (
      !f.weapons.length ||
      (s.held.length > 0
        ? f.weapons.some((w) => s.held.includes(w))
        : f.weapons.some((w) => s.weapons.includes(w)))
    );
  });
}
