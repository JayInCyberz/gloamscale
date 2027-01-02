// Boss cheat sheets, from guides read on 29 December 2026. An attack is listed
// only when two guides describe it and at least one was updated after 1.0 came
// out. Where they disagree on a detail, the detail is left out.
import { ageDays, type Source } from "./farms";
import { Element, GloamConfig } from "./config";
import { goalOf } from "./suggest";

export const LAUNCH = "2026-12-11";
const cc = (name: string, page: string, date = "2026-12-12"): Source => ({
  name: `ConquestCapped, ${name}`,
  url: `https://conquestcapped.com/guides/path-of-exile-2/${page}/`,
  date,
});
const mob = (name: string, page: string, date: string): Source => ({
  name: `Mobalytics, ${name}`,
  url: `https://mobalytics.gg/poe-2/guides/${page}`,
  date,
});
export const BOSS_SOURCES = {
  ccAsh: cc("Arbiter of Ash", "arbiter-of-ash"),
  ccXesht: cc("Xesht", "xesht"),
  ccBodach: cc("The Bodach", "the-bodach"),
  ccAberration: cc("The Aberration", "the-aberration"),
  ccOlroth: cc("Olroth", "olroth"),
  ccTangmazu: cc("Tangmazu", "tangmazu"),
  ccKulemak: cc("Vessel of Kulemak", "vessel-of-kulemak"),
  ccSevira: cc("Sevira", "sevira", "2026-12-28"),
  ccCitadels: cc("citadels", "citadels", "2026-12-13"),
  ccZarokh: cc("Zarokh", "zarokh"),
  ccTrials: cc("Trialmaster", "trial-bosses"),
  mobXesht: mob("Xesht", "xesht", "2025-01-27"),
  mobKing: mob("King in the Mists", "king-in-the-mists-pinnacle", "2025-01-27"),
  mobOlroth: mob("Olroth", "olroth", "2025-02-27"),
  mobZarokh: mob("Zarokh", "zarokh", "2025-02-27"),
  mobJamanra: mob("Jamanra", "jamanra-the-abomination", "2024-12-13"),
  mobDoryani: mob("Doryani", "doryani", "2025-01-26"),
  mobTrial: {
    name: "Mobalytics, Trialmaster",
    url: "https://mobalytics.gg/de/poe-2/guides/the-trialmaster",
    date: "2026-12-09",
  },
  raidArb: {
    name: "Raiddex, Arbiters",
    url: "https://raiddex.com/en/path-of-exile-2/guides/arbiters",
    date: "2026-12-26",
  },
  metaDiv: {
    name: "Metaroad, Arbiter of Divinity",
    url: "https://metaroad.gg/poe2/bosses/poe2-arbiter-of-divinity",
    date: "2026-12-26",
  },
  cfnDiv: {
    name: "CFN, Arbiter of Divinity",
    url: "https://cfnboost.com/blog/path-of-exile-2/guides/poe-2-arbiter-of-divinity-guide",
    date: "2026-12-28",
  },
  rankDiv: {
    name: "RankedBoost, Arbiter of Divinity",
    url: "https://rankedboost.com/path-of-exile-2/bosses/arbiter-of-divinity/",
    date: "2026-12-25",
  },
  rankRaven: {
    name: "RankedBoost, Raven Trickster",
    url: "https://rankedboost.com/path-of-exile-2/bosses/raven-trickster/",
    date: "2026-12-25",
  },
  guia: {
    name: "GuiaPoE2, boss list",
    url: "https://guiapoe2.com/en/jefes/",
    date: "2026-12-27",
  },
  expBodach: {
    name: "ExpCarry, The Bodach",
    url: "https://expcarry.com/poe-2-the-bodach-rite-of-the-nameless-pinnacle-boss-guide",
    date: "2026-08-13",
  },
  expRaven: {
    name: "ExpCarry, Tangmazu",
    url: "https://expcarry.com/poe-2-raven-trickster-tangmazu-mechanics-rewards-guide",
    date: "2026-08-13",
  },
  expAtziri: {
    name: "ExpCarry, Atziri",
    url: "https://expcarry.com/poe-2-atziri-temple-access-mechanics-rewards-guide",
    date: "2026-08-13",
  },
  timeAberration: {
    name: "TimeSaver, The Aberration",
    url: "https://timesaver.gg/blog/poe2-the-aberration-guide",
    date: "2026-10-15",
  },
  ninthKulemak: {
    name: "9SKY, Vessel of Kulemak",
    url: "https://ninthskygames.com/en/poe2/guides/poe2-vessel-of-kulemak-guide",
    date: "2026-12-15",
  },
  ninthAtziri: {
    name: "9SKY, Atziri",
    url: "https://ninthskygames.com/en/poe2/guides/poe2-atziri-guide",
    date: "2026-12-15",
  },
  foeKulemak: {
    name: "Farm of Exile, Vessel of Kulemak",
    url: "https://farmofexile.com/poe2/article/vessel-of-kulemak-empowered",
    date: "2026-10-27",
  },
  logSevira: {
    name: "OutputLag, Sevira",
    url: "https://outputlag.com/guides/path-of-exile-2-sevira-sovereign-of-silas-boss-guide/",
    date: "2026-12-16",
  },
  ggSevira: {
    name: "GAMES.GG, Sevira",
    url: "https://games.gg/path-of-exile-2/guides/path-of-exile-2-sevira-signets-fight-drops/",
    date: "2026-12-25",
  },
  dvCitadels: {
    name: "DVING, citadels",
    url: "https://dving.net/guides/poe-2-citadels-guide",
    date: "2026-12-16",
  },
  vtGeonor: {
    name: "vTomes, Count Geonor",
    url: "https://vtomes.com/poe2/guides/count-geonor/",
    date: "2026-11-24",
  },
} satisfies Record<string, Source>;
export type BossSourceId = keyof typeof BOSS_SOURCES;

export type Damage = Element | "physical";
export interface Attack {
  name: string;
  /** only when a guide states it for this attack */
  types?: Damage[];
  /** what to do, cue first */
  avoid: string;
  /** a guide singles it out as the one that kills */
  worst?: string;
  by: BossSourceId[];
}
/** a name, and how many when it takes more than one */
type Part = [name: string, n?: number];

export interface Boss {
  id: string;
  /** an item that stands for it: what opens or feeds it */
  art: string;
  name: string;
  /** league or place, and how you get in */
  where: string;
  /** what one try uses up, when the currency exchange trades it */
  wayIn?: Part[];
  /** what the way in is put together from, at the place itself */
  halves?: Part[];
  group: "Pinnacle" | "Citadels" | "Trials";
  types: Damage[];
  note?: string;
  attacks: Attack[];
}

/** opens much more than a boss, so it is no key to one */
export const LOGBOOK = "Expedition Logbook";
export const BOSSES: Boss[] = [
  {
    id: "ash",
    art: "Ancient Crisis Fragment",
    name: "Arbiter of Ash",
    where: "Burning Monolith, Crisis Fragments",
    wayIn: [
      ["Ancient Crisis Fragment"],
      ["Faded Crisis Fragment"],
      ["Weathered Crisis Fragment"],
    ],
    group: "Pinnacle",
    types: ["fire", "physical", "cold", "chaos"],
    note: "Cold and chaos come from the two orbs late in the fight. He calls out most attacks, so keep the sound on.",
    attacks: [
      {
        name: "Fire rings",
        types: ["fire"],
        worst: "Kills outside the ring",
        avoid:
          "Stand inside the ring until it explodes, then go to the next one.",
        by: ["raidArb", "ccAsh"],
      },
      {
        name: "Walls of fire",
        types: ["fire"],
        avoid: "Step into the clear lane and stop there. Don't roll.",
        by: ["raidArb", "ccAsh"],
      },
      {
        name: "Fire beam",
        types: ["fire"],
        avoid: "Get to his side or behind him, never in front.",
        by: ["raidArb", "ccAsh"],
      },
      {
        name: "Two coloured orbs",
        types: ["cold", "chaos"],
        avoid: "Touch both before he does, or they power up his sword.",
        by: ["raidArb", "ccAsh"],
      },
      {
        name: "Dive from the air",
        avoid: "He vanishes. Keep moving and roll only as he lands.",
        by: ["raidArb", "ccAsh"],
      },
    ],
  },
  {
    id: "divinity",
    art: "Origin Core",
    name: "Arbiter of Divinity",
    where: "Origin Tower, Origin Core",
    wayIn: [["Origin Core"]],
    halves: [["Origin Cradle"], ["Origin Spark"]],
    group: "Pinnacle",
    types: ["lightning", "physical"],
    note: "He heals to full for his second phase. Shock is common, so bring a charm or flask against it.",
    attacks: [
      {
        name: "Rain of lightning",
        types: ["lightning"],
        avoid: "Stand in a gap between the circles, away from the clones.",
        by: ["metaDiv", "raidArb", "rankDiv"],
      },
      {
        name: "Clones closing in",
        avoid:
          "Stand on the lit Divine Power pedestal for a few seconds of immunity, then touch the clones to destroy them.",
        by: ["raidArb", "rankDiv", "metaDiv"],
      },
      {
        name: "Ball lightning",
        types: ["lightning"],
        avoid: "Find the open space between the streams, or roll through one.",
        by: ["raidArb", "rankDiv", "metaDiv"],
      },
      {
        name: "Spear throw and lunges",
        avoid: "Roll when the spear pulls back. Throws can't be blocked.",
        by: ["metaDiv", "cfnDiv", "raidArb"],
      },
    ],
  },
  {
    id: "xesht",
    art: "Breachlord Sac",
    name: "Xesht",
    where: "Breach, Breachlord Sac",
    wayIn: [["Breachlord Sac"]],
    group: "Pinnacle",
    types: ["physical", "chaos", "cold", "lightning", "fire"],
    attacks: [
      {
        name: "Hand Slam",
        worst: "His hardest hit",
        avoid:
          "A shadow follows you. When its outline flashes, roll sideways, away from the fingertips.",
        by: ["ccXesht", "mobXesht"],
      },
      {
        name: "Icicle hand (Tul)",
        types: ["cold"],
        worst: "Freeze gets you killed",
        avoid:
          "Get behind the pale hand. When the blue hand is out too, deal with this one first.",
        by: ["ccXesht", "mobXesht"],
      },
      {
        name: "Lightning hand (Esh)",
        types: ["lightning"],
        avoid: "Stay outside the circle, or roll through the ring.",
        by: ["ccXesht", "mobXesht"],
      },
      {
        name: "Finger Gun",
        types: ["physical"],
        avoid: "Circle behind him while he aims, or roll sideways.",
        by: ["ccXesht", "mobXesht"],
      },
      {
        name: "Falling arms",
        avoid: "Second phase. They can stun, so roll sideways as they fall.",
        by: ["ccXesht", "mobXesht"],
      },
      {
        name: "Sun orb (Xoph)",
        types: ["fire"],
        avoid: "Step out of its path and off the burning ground.",
        by: ["ccXesht", "mobXesht"],
      },
    ],
  },
  {
    id: "king",
    art: "An Audience with the King",
    name: "King in the Mists",
    where: "Ritual, An Audience with the King",
    wayIn: [["An Audience with the King"]],
    group: "Pinnacle",
    types: ["chaos", "physical"],
    note: "Nearly all chaos and physical. His basic attack stacks Wither, which makes chaos hit harder.",
    attacks: [
      {
        name: "Vine Slam",
        avoid:
          "Staff raised high while you are close: run out early or stay at range. Rolling doesn't save you.",
        by: ["ccBodach", "mobKing"],
      },
      {
        name: "Thorngrip",
        types: ["chaos"],
        avoid: "He says the name. Step sideways out of the cone.",
        by: ["ccBodach", "mobKing"],
      },
      {
        name: "Rat Tornado",
        avoid: "Chases you all phase. Lead it away from the King.",
        by: ["ccBodach", "mobKing"],
      },
      {
        name: "Explosive Spore",
        types: ["chaos"],
        avoid: "Bait the orb to one spot and don't walk on the patches.",
        by: ["ccBodach", "mobKing"],
      },
      {
        name: "Red or purple curse",
        avoid:
          "Red: stand still for the last two seconds. Purple: keep moving.",
        by: ["ccBodach", "mobKing"],
      },
      {
        name: "Blood Pools",
        types: ["physical"],
        avoid: "Don't fight inside one.",
        by: ["ccBodach", "mobKing"],
      },
    ],
  },
  {
    id: "bodach",
    art: "Call of the Shadows",
    name: "The Bodach",
    where: "Ritual, five Call of the Shadows",
    wayIn: [["Call of the Shadows", 5]],
    group: "Pinnacle",
    types: ["physical"],
    note: "A guide from before 1.0 also reports chaos ground where his head crashes down. No current guide confirms it.",
    attacks: [
      {
        name: "Darkness",
        types: ["physical"],
        avoid:
          "Never step into it. In the run between phases, stay on the lit ground.",
        by: ["ccBodach", "expBodach", "guia"],
      },
      {
        name: "Vacuum, then slam",
        types: ["physical"],
        avoid: "Leave the red area and keep a roll for the slam.",
        by: ["ccBodach", "expBodach"],
      },
      {
        name: "Slam at the green orb's tree",
        worst: "Can't be rolled or blocked",
        avoid: "Last phase. Get away from the tree when he winds up.",
        by: ["ccBodach", "expBodach"],
      },
      {
        name: "Teleport combo",
        avoid:
          "Leave each marked circle, and don't stop until the last slam is done.",
        by: ["ccBodach", "expBodach"],
      },
      {
        name: "Hand Slam",
        types: ["physical"],
        avoid: "Leave the marked ground before it lands.",
        by: ["ccBodach", "expBodach"],
      },
    ],
  },
  {
    id: "olroth",
    art: "Expedition Logbook",
    name: "Olroth",
    // poe2db.tw/us/Olroths_Saga: the next Logbook then surely has him
    wayIn: [["Olroth's Saga"], [LOGBOOK]],
    where: "Expedition, before The Aberration",
    group: "Pinnacle",
    types: ["cold", "physical"],
    note: "Lots of chill and freeze, so cap cold resistance first.",
    attacks: [
      {
        name: "Starfall Boomerang",
        types: ["cold"],
        avoid:
          "Step out of the sword's line and stay away from him when it comes back, because he explodes.",
        by: ["ccOlroth", "mobOlroth"],
      },
      {
        name: "Chilling Slam",
        types: ["cold"],
        avoid: "Move as the sword rises, then stay off that ground.",
        by: ["ccOlroth", "mobOlroth"],
      },
      {
        name: "Starfire Beam",
        types: ["cold"],
        avoid: "Splits the arena. Leave the centre line and don't cross it.",
        by: ["ccOlroth", "mobOlroth"],
      },
      {
        name: "Starfall Carousel",
        types: ["cold"],
        avoid: "Get through a gap before the light rings tighten.",
        by: ["ccOlroth", "mobOlroth"],
      },
      {
        name: "Impale",
        avoid: "Sidestep the charge and stay out of the sweeps after it.",
        by: ["ccOlroth", "mobOlroth"],
      },
    ],
  },
  {
    id: "aberration",
    art: "The Triskelion Reforged",
    name: "The Aberration",
    where: "Expedition, Triskelion Reforged",
    wayIn: [["The Triskelion Reforged"]],
    group: "Pinnacle",
    types: ["physical", "cold"],
    attacks: [
      {
        name: "Stomps, then a big slam",
        types: ["physical"],
        avoid: "Only used up close. Walk away while it stomps.",
        by: ["ccAberration", "timeAberration"],
      },
      {
        name: "Eye beam",
        types: ["cold", "physical"],
        avoid: "It tracks you. Keep moving sideways, or roll out of its path.",
        by: ["ccAberration", "timeAberration", "guia"],
      },
      {
        name: "Falling meteors",
        avoid: "Watch the markers and never stand still.",
        by: ["ccAberration", "timeAberration", "guia"],
      },
      {
        name: "Wide cleave",
        avoid: "Very long reach. Don't stand in front of its face.",
        by: ["ccAberration", "timeAberration", "guia"],
      },
      {
        name: "Web phase",
        avoid:
          "Run the outer ring and stay off the webs, which spawn a spinning blade.",
        by: ["ccAberration", "timeAberration"],
      },
    ],
  },
  {
    id: "tangmazu",
    art: "Raven's Reflection",
    name: "Tangmazu, the Raven Trickster",
    where: "Delirium, Raven's Reflection",
    wayIn: [["Raven's Reflection"]],
    group: "Pinnacle",
    types: ["physical", "fire", "cold", "lightning", "chaos"],
    attacks: [
      {
        name: "Blast while he heals",
        avoid: "He teleports to the centre. Run for the edge of the arena.",
        by: ["rankRaven", "expRaven"],
      },
      {
        name: "Mirror beams",
        avoid: "They fire one after another. Sidestep each in turn.",
        by: ["ccTangmazu", "rankRaven", "guia"],
      },
      {
        name: "Falling pillars",
        types: ["physical", "fire"],
        avoid: "Get out from under them, then off the burning ground.",
        by: ["ccTangmazu", "rankRaven", "expRaven"],
      },
      {
        name: "Storm Call",
        types: ["lightning"],
        avoid: "Marks your position. Keep running in one direction.",
        by: ["ccTangmazu", "expRaven", "rankRaven"],
      },
      {
        name: "Fireballs",
        types: ["fire"],
        avoid: "Keep moving sideways, because some turn or bounce back.",
        by: ["ccTangmazu", "rankRaven", "expRaven"],
      },
    ],
  },
  {
    id: "kulemak",
    art: "Kulemak's Invitation",
    name: "Vessel of Kulemak",
    where: "Abyss, Kulemak's Invitation",
    wayIn: [["Kulemak's Invitation"]],
    group: "Pinnacle",
    types: ["cold", "lightning", "fire", "physical"],
    attacks: [
      {
        name: "Arena-wide cleave",
        types: ["cold"],
        avoid:
          "Leave the windy rectangle completely. It sweeps back a second time.",
        by: ["ccKulemak", "ninthKulemak", "foeKulemak"],
      },
      {
        name: "Eyebeam",
        types: ["lightning"],
        avoid:
          "The neck opens and he speaks. Move sideways. At full power there are three beams.",
        by: ["ccKulemak", "ninthKulemak", "foeKulemak"],
      },
      {
        name: "Kulemak's Inferno",
        types: ["fire"],
        avoid: "Everything outside the ring burns. Stay inside it.",
        by: ["ccKulemak", "ninthKulemak", "foeKulemak"],
      },
      {
        name: "Engulfing Darkness",
        avoid: "Run to the one clear circle. You deal no damage in the dark.",
        by: ["ccKulemak", "ninthKulemak", "foeKulemak"],
      },
      {
        name: "Falling green orbs",
        types: ["physical"],
        avoid: "Last phase. Keep moving and never fight in the pools.",
        by: ["ccKulemak", "ninthKulemak", "foeKulemak"],
      },
      {
        name: "Teleport Slam",
        worst: "Can't be avoided",
        avoid: "Last phase. Have your life and energy shield full.",
        by: ["ccKulemak", "ninthKulemak"],
      },
    ],
  },
  {
    id: "atziri",
    art: "Temple Tablet",
    name: "Atziri, the Red Queen",
    where: "Vaal Temple, Royal Access Chamber",
    group: "Pinnacle",
    types: ["fire", "lightning", "physical"],
    attacks: [
      {
        name: "Flesh Bubble",
        types: ["physical"],
        worst: "Kills when it goes off",
        avoid:
          "Starts at 20% life. She still takes damage, so bring her to 5% before it finishes.",
        by: ["ninthAtziri", "expAtziri", "guia"],
      },
      {
        name: "Vaal Storm Call",
        types: ["lightning"],
        avoid:
          "Second form. Get into the narrow strip down the middle and stay.",
        by: ["ninthAtziri", "expAtziri"],
      },
      {
        name: "Flameblast",
        types: ["fire"],
        avoid: "Leave the marked circles before they go off.",
        by: ["ninthAtziri", "expAtziri", "guia"],
      },
      {
        name: "Ring of fire",
        types: ["fire"],
        avoid:
          "Pick a side before it closes. In her second form, be inside it.",
        by: ["ninthAtziri", "expAtziri"],
      },
      {
        name: "Blood Spear",
        types: ["physical"],
        avoid: "Get away from where it lands. It adds Corrupted Blood.",
        by: ["ninthAtziri", "expAtziri", "guia"],
      },
    ],
  },
  {
    id: "sevira",
    art: "Sevira's First Signet",
    name: "Sevira, Sovereign of Silas",
    where: "Sanguar Sanctuary, three signets",
    wayIn: [
      ["Sevira's First Signet"],
      ["Sevira's Second Signet"],
      ["Sevira's Third Signet"],
    ],
    group: "Pinnacle",
    types: ["physical"],
    note: "Resistances do nothing here. Armour, evasion and a big life or energy shield pool help. Since 1.0.1 some of her skills also leave Corrupted Blood on you, and you can come back as often as you die. In 185 logged kills her drops brought less than the three signets cost (prices of 28 December), so selling the signets is the safer money.",
    attacks: [
      {
        name: "Bite",
        types: ["physical"],
        worst: "Her hardest hit",
        avoid: "Walk out of the marked spot. It can't be blocked or parried.",
        by: ["ccSevira", "logSevira", "ggSevira"],
      },
      {
        name: "Blood beam",
        types: ["physical"],
        worst: "The third stage kills",
        avoid: "Break away during the first stage.",
        by: ["ccSevira", "logSevira", "ggSevira"],
      },
      {
        name: "Bat swarms",
        types: ["physical"],
        avoid: "They cross from both sides. Keep backing up.",
        by: ["ccSevira", "logSevira", "ggSevira"],
      },
      {
        name: "Red pools",
        types: ["physical"],
        avoid: "Step out at once.",
        by: ["ccSevira", "logSevira", "ggSevira"],
      },
      {
        name: "Bats on the cross",
        types: ["physical"],
        avoid:
          "Second phase. Bats flying sideways: go up or down. Bats flying up or down: go sideways.",
        by: ["ccSevira", "logSevira"],
      },
      {
        name: "Chain of dashes",
        types: ["physical"],
        avoid: "Second phase. Keep a roll for the big last hit.",
        by: ["ccSevira", "logSevira", "ggSevira"],
      },
    ],
  },
  {
    id: "geonor",
    art: "Ancient Crisis Fragment",
    name: "Count Geonor",
    where: "Iron Citadel",
    group: "Citadels",
    types: ["physical", "cold"],
    attacks: [
      {
        name: "Freezing Thrust",
        types: ["cold"],
        avoid: "Red flash, then a straight line. Step off it, don't block.",
        by: ["ccCitadels", "dvCitadels", "vtGeonor"],
      },
      {
        name: "Two ice walls and a slam",
        avoid: "Get out of the V before he slams the middle.",
        by: ["ccCitadels", "vtGeonor"],
      },
      {
        name: "Slam on a red circle",
        avoid: "He vanishes. Leave the circle before he lands.",
        by: ["ccCitadels", "vtGeonor"],
      },
      {
        name: "Dashes from the fog",
        avoid: "Roll at the end of every line he speaks.",
        by: ["ccCitadels", "dvCitadels", "vtGeonor"],
      },
      {
        name: "Blood moon",
        avoid:
          "Below 25% life. Never stand still, and save a flask for the Corrupted Blood.",
        by: ["ccCitadels", "dvCitadels", "vtGeonor"],
      },
    ],
  },
  {
    id: "jamanra",
    art: "Faded Crisis Fragment",
    name: "Jamanra, the Abomination",
    where: "Copper Citadel",
    group: "Citadels",
    types: ["lightning", "physical", "fire"],
    attacks: [
      {
        name: "Sandstorm",
        avoid: "Stand right behind Asala's shield until it ends.",
        by: ["ccCitadels", "dvCitadels", "mobJamanra"],
      },
      {
        name: "Sword slam",
        types: ["fire"],
        avoid: "Roll sideways as the sword goes up.",
        by: ["ccCitadels", "mobJamanra"],
      },
      {
        name: "Lightning wall",
        types: ["lightning"],
        avoid:
          "Two beacons chase you. Keep moving and never stand between them.",
        by: ["ccCitadels", "mobJamanra"],
      },
      {
        name: "Planted shards",
        types: ["lightning"],
        avoid: "They call lightning. Stay well clear of each one.",
        by: ["ccCitadels", "dvCitadels"],
      },
      {
        name: "Obsidian Turbine",
        avoid: "Below 25% life. Stay in the widest open part.",
        by: ["ccCitadels", "dvCitadels", "mobJamanra"],
      },
    ],
  },
  {
    id: "doryani",
    art: "Weathered Crisis Fragment",
    name: "Doryani",
    where: "Stone Citadel",
    group: "Citadels",
    types: ["fire", "lightning", "cold"],
    attacks: [
      {
        name: "Doryani's Fist",
        worst: "Most deaths happen here",
        avoid:
          "While the machine flies: run the outer edge, and roll or blink as the fist slows down.",
        by: ["ccCitadels", "dvCitadels"],
      },
      {
        name: "Power of the Vaal",
        types: ["lightning"],
        avoid: "Leave the cone of crystals in front of him.",
        by: ["ccCitadels", "mobDoryani"],
      },
      {
        name: "Flameblast and orbs",
        types: ["fire"],
        avoid: "Get away from his feet and every burning orb.",
        by: ["ccCitadels", "dvCitadels", "mobDoryani"],
      },
      {
        name: "Machine arm slam",
        avoid: "Back off when both arms rise.",
        by: ["ccCitadels", "mobDoryani"],
      },
      {
        name: "Static Blast",
        types: ["lightning"],
        avoid: "Stand inside the circle, where it does nothing.",
        by: ["ccCitadels", "dvCitadels"],
      },
      {
        name: "Turning altar beams",
        types: ["lightning"],
        avoid: "Stay ahead of the way they turn.",
        by: ["ccCitadels", "mobDoryani", "dvCitadels"],
      },
    ],
  },
  {
    id: "trialmaster",
    art: "Victorious Fate",
    name: "The Trialmaster",
    where: "Trial of Chaos, three Fates",
    wayIn: [["Cowardly Fate"], ["Deadly Fate"], ["Victorious Fate"]],
    group: "Trials",
    types: ["physical", "fire", "cold", "lightning"],
    attacks: [
      {
        name: "Blood eruption",
        worst: "His hardest hit",
        avoid:
          "He plants his weapon. Leave the marked area before he pulls it out.",
        by: ["ccTrials", "mobTrial"],
      },
      {
        name: "Time stop",
        avoid:
          "Note the three spots while frozen, then roll to clear ground when time restarts.",
        by: ["ccTrials", "mobTrial"],
      },
      {
        name: "Heart",
        types: ["physical"],
        avoid: "Never enter its circle. Leaving again hurts and stuns you.",
        by: ["ccTrials", "mobTrial"],
      },
      {
        name: "Overhead slam",
        avoid: "Get beside or behind him. Lines branch out in front.",
        by: ["ccTrials", "mobTrial"],
      },
      {
        name: "Three orbs",
        types: ["fire", "cold", "lightning"],
        avoid: "Move sideways. Capped resistances make a stray hit harmless.",
        by: ["ccTrials", "mobTrial"],
      },
    ],
  },
  {
    id: "zarokh",
    art: "Djinn Barya",
    name: "Zarokh, the Temporal",
    where: "Trial of the Sekhemas, four floors",
    group: "Trials",
    types: ["physical"],
    note: "His damage is physical. Losing your Honour is the bigger risk.",
    attacks: [
      {
        name: "Hourglasses",
        worst: "Miss one and you lose",
        avoid:
          "The centre lights up. Run through all six before the clock goes round.",
        by: ["ccZarokh", "mobZarokh"],
      },
      {
        name: "Rewind",
        avoid:
          "A clock puts you back at your first mirage, and that spot explodes. Move at once.",
        by: ["ccZarokh", "mobZarokh"],
      },
      {
        name: "Beams from the centre",
        avoid: "Stay fairly close and roll through the cone, clear of traps.",
        by: ["ccZarokh", "mobZarokh"],
      },
      {
        name: "Floor traps",
        avoid: "Stepping on one freezes you. Walk around them.",
        by: ["ccZarokh", "mobZarokh"],
      },
      {
        name: "Moving pillars",
        types: ["physical"],
        avoid: "Watch their path and stay between them.",
        by: ["ccZarokh", "mobZarokh"],
      },
    ],
  },
];

export const GROUPS = ["Pinnacle", "Citadels", "Trials"] as const;

/** every guide a sheet rests on, newest first */
export function sourcesOf(boss: Boss): Source[] {
  const ids = [...new Set(boss.attacks.flatMap((a) => a.by))];
  return ids
    .map((id): Source => BOSS_SOURCES[id])
    .sort((a, b) => b.date.localeCompare(a.date));
}

/** the boss's elements your character is short on, worst first */
export function gaps(
  boss: Boss,
  res: GloamConfig["res"],
): Array<{ el: Element; have: number; want: number }> {
  return boss.types
    .filter((t): t is Element => t !== "physical")
    .flatMap((el) => {
      const have = res[el];
      const want = goalOf(el);
      return have != null && have < want ? [{ el, have, want }] : [];
    })
    .sort((a, b) => b.want - b.have - (a.want - a.have));
}

/** counted from the day the guides were read */
export const READ = "2026-12-29";
export const bossesStale = (now = Date.now()) => ageDays(READ, now) > 21;

export interface WayIn {
  parts: Array<{ name: string; n: number; ex: number }>;
  total: number;
  /** the whole thing costs this, the parts above cost less */
  whole?: { name: string; ex: number };
}
/** What one try costs in exalted. null when a part of it has no price. */
export function wayIn(
  boss: Boss,
  priceOf: (name: string) => number | null,
): WayIn | null {
  const add = (list: Part[] = []) => {
    const parts = list.map(([name, n = 1]) => {
      const each = priceOf(name);
      return { name, n, ex: each == null ? NaN : each * n };
    });
    const total = parts.reduce((a, p) => a + p.ex, 0);
    return total > 0 ? { parts, total } : null;
  };
  const whole = add(boss.wayIn);
  const halves = add(boss.halves);
  if (whole && halves && halves.total < whole.total * 0.95) {
    return {
      ...halves,
      whole: { name: whole.parts[0].name, ex: whole.total },
    };
  }
  return whole;
}

/** the boss this lets you in to */
export const bossBehind = (name: string): Boss | undefined =>
  BOSSES.find((b) =>
    [...(b.wayIn ?? []), ...(b.halves ?? [])].some(
      ([part]) => part === name && part !== LOGBOOK,
    ),
  );
