// The endgame paths of 1.0: the three Atlas Masters, the Fortress, each league
// path and the war for the castles. What each choice does, when it pays, and
// what can't be taken back. Read from guides on 31 December 2026; their dates
// are in PATH_SOURCES. What to focus on first is this app's own rule of thumb.
// No Vue here, so it can be tested alone.
import type { TreeId } from "./atlas";
import { ageDays, type Source } from "./farms";

export const PATH_SOURCES = {
  masters: {
    name: "ConquestCapped, Atlas Masters",
    url: "https://conquestcapped.com/guides/path-of-exile-2/atlas-masters/",
    date: "2026-12-27",
  },
  ranked: {
    name: "RankedBoost, Atlas Masters",
    url: "https://rankedboost.com/path-of-exile-2/atlas-masters/",
    date: "2026-12-30",
  },
  games: {
    name: "games.gg, Atlas Masters",
    url: "https://games.gg/path-of-exile-2/guides/path-of-exile-2-all-atlas-masters-passives/",
    date: "2026-12-24",
  },
  note: {
    name: "techi_yan, choosing a master",
    url: "https://note.com/techi_yan/n/nee529c23397d?hl=en",
    date: "2026-12-30",
  },
  neon: {
    name: "Neon Lights, Atlas Masters (before 1.0)",
    url: "https://www.neonlightsmedia.com/blog/poe2-atlas-masters-guide",
    date: "2026-06-13",
  },
  domistae: {
    name: "Domistae, endgame storylines",
    url: "https://domistae.github.io/poe2-leveling/poe2_endgame_guide.html",
    date: "2026-12-18",
  },
  factory: {
    name: "Guides Factory, endgame",
    url: "https://guides-factory.com/guides/poe2-endgame-guide",
    date: "2026-12-26",
  },
  outputlag: {
    name: "Output Lag, endgame",
    url: "https://outputlag.com/guides/path-of-exile-2-1-0-endgame-atlas-guide-waystones/",
    date: "2026-12-29",
  },
  dads: {
    name: "Dads of Exile, Fortress",
    url: "https://dadsofexile.com/precursor-fortress",
    date: "2026-12-24",
  },
  goals: {
    name: "POE2FUN, goals after maps",
    url: "https://poe2fun.com/guides/poe2-1-0-endgame-goals-after-maps",
    date: "2026-12-11",
  },
  points: {
    name: "PoExile, atlas points",
    url: "https://poexile.com/farming/atlas-points/",
    date: "2026-12-24",
  },
  tree: {
    name: "ConquestCapped, atlas tree",
    url: "https://conquestcapped.com/guides/path-of-exile-2/atlas-tree/",
    date: "2026-12-13",
  },
  start: {
    name: "ConquestCapped, league start",
    url: "https://conquestcapped.com/guides/path-of-exile-2/league-start-farming/",
    date: "2026-12-27",
  },
  breach: {
    name: "ConquestCapped, Breach farming",
    url: "https://conquestcapped.com/guides/path-of-exile-2/breach-farming/",
    date: "2026-12-29",
  },
  breachQuest: {
    name: "ConquestCapped, Breach quest",
    url: "https://conquestcapped.com/guides/path-of-exile-2/breach-league-guide/",
    date: "2026-12-12",
  },
  hives: {
    name: "ConquestCapped, Hives",
    url: "https://conquestcapped.com/guides/path-of-exile-2/breach-encounters/",
    date: "2026-12-12",
  },
  hiveFarm: {
    name: "Farm of Exile, Breach hives",
    url: "https://farmofexile.com/poe2/article/breach-hive-farm",
    date: "2026-12-31",
  },
  genesis: {
    name: "ConquestCapped, Genesis Tree",
    url: "https://conquestcapped.com/guides/path-of-exile-2/genesis-tree/",
    date: "2026-12-12",
  },
  abyss: {
    name: "RaidRelay, Abyss",
    url: "https://raidrelay.com/poe-2-abyss-guide",
    date: "2026-12-30",
  },
  liches: {
    name: "ConquestCapped, Abyss factions",
    url: "https://conquestcapped.com/guides/path-of-exile-2/abyss-encounters/",
    date: "2026-12-27",
  },
  martyr: {
    name: "Maxroll, the Martyr's passive point",
    url: "https://maxroll.gg/poe2/getting-started/how-to-get-the-martyr-passive-point",
    date: "2026-12-11",
  },
  boons: {
    name: "ConquestCapped, Expedition rewards",
    url: "https://conquestcapped.com/guides/path-of-exile-2/expedition-rewards/",
    date: "2026-12-12",
  },
  expedition: {
    name: "ConquestCapped, Expedition",
    url: "https://conquestcapped.com/guides/path-of-exile-2/expedition-league-guide/",
    date: "2026-12-12",
  },
  ritual: {
    name: "ConquestCapped, Ritual",
    url: "https://conquestcapped.com/guides/path-of-exile-2/ritual-farming/",
    date: "2026-12-29",
  },
  delirium: {
    name: "ConquestCapped, Delirium",
    url: "https://conquestcapped.com/guides/path-of-exile-2/delirium-league-guide/",
    date: "2026-12-12",
  },
  temple: {
    name: "Raiddex, Atziri's Temple",
    url: "https://raiddex.com/en/path-of-exile-2/guides/atziris-temple",
    date: "2026-12-26",
  },
  faction: {
    name: "ConquestCapped, best faction",
    url: "https://conquestcapped.com/guides/path-of-exile-2/best-faction/",
    date: "2026-12-13",
  },
  factions: {
    name: "TimeSaver, factions",
    url: "https://timesaver.gg/guides/poe-2/conquerors-of-wraeclast/factions",
    date: "2026-12-18",
  },
  factionCount: {
    name: "Gamerfuzion, factions in numbers",
    url: "https://www.gamerfuzion.com/path-of-exile-2-best-faction-ezomyte-maraketh-karui-troops-buildings-castle-war-compared/",
    date: "2026-12-14",
  },
  ggg: {
    name: "GGG's news, kept by poe2db",
    url: "https://poe2db.tw/us/news",
    date: "2026-12-27",
  },
} satisfies Record<string, Source>;
export type PathSource = keyof typeof PATH_SOURCES;
/** the newest page decides, as for the farms */
export const pathsStale = (now = Date.now()) =>
  Math.min(...Object.values(PATH_SOURCES).map((s) => ageDays(s.date, now))) >
  21;

/** Whether a choice can be taken back */
export type Undo = "free" | "never" | "later";
export const UNDO: Record<Undo, string> = {
  free: "Switch any time, free",
  later: "Hard to switch",
  never: "Can't be undone",
};

export interface PathStep {
  id: string;
  text: string;
  /** lowest waystone tier the game or the guide asks for */
  tier?: number;
  /** 1 easy to 5 hardest, this app's guess */
  danger: number;
  /** resistances the fight wants, in percent */
  res?: Partial<Record<"fire" | "cold" | "lightning" | "chaos", number>>;
  /** one death ends it */
  once?: true;
  /** its sheet in bosses.ts */
  boss?: string;
}

// ------------------------------------------------------------------ masters
export type MasterId = "doryani" | "hilda" | "jado";
export interface Option {
  row: 1 | 2 | 3 | 4;
  does: string;
}
export interface Master {
  id: MasterId;
  name: string;
  art: string;
  /** what the board is about */
  gives: string;
  when: string;
  where: string;
  /** each is worth one point, and each point opens the next row */
  steps: PathStep[];
  doubt: string;
  options: Record<string, Option>;
  sources: PathSource[];
}

export const MASTERS: Master[] = [
  {
    id: "doryani",
    name: "Doryani",
    art: "Waystone (Tier 15)",
    gives: "An extra revive, stronger waystones, and ways to open the atlas.",
    when: "First while you still die in maps. Later for waystones with six mods.",
    where:
      "A Corrupted Nexus: a map inside a red, corrupted patch of the atlas.",
    steps: [
      {
        id: "doryani-1",
        text: "Cleanse your first Corrupted Nexus, then report back",
        tier: 6,
        danger: 2,
      },
      {
        id: "doryani-2",
        text: "Cleanse the second Nexus",
        tier: 11,
        danger: 3,
      },
      { id: "doryani-3", text: "Cleanse the third Nexus", tier: 14, danger: 4 },
      {
        id: "doryani-4",
        text: "Kill the Immured Fury",
        tier: 15,
        danger: 5,
      },
    ],
    doubt:
      "The tiers come from guides written before 1.0. One guide says the first Nexus wants a waystone with exactly four mods, which one Orb of Alchemy gives.",
    options: {
      "Stitch the Flesh": {
        row: 1,
        does: "one more revive in maps, up to six",
      },
      "Archaic Corruption": {
        row: 1,
        does: "13% chance to corrupt an Essence a second time, and its monsters come out corrupted",
      },
      "Evolutionary Pressure": {
        row: 1,
        does: "per mod on the map: 1% more rarity, 2% stronger monsters, 3% more rare monster mods",
      },
      "Improved Calibration": {
        row: 2,
        does: "25% stronger prefixes or suffixes on your waystones",
      },
      "Disengaged Safeties": {
        row: 2,
        does: "every map is irradiated: one level higher",
      },
      "Careful Procurement": {
        row: 2,
        does: "35% chance for magic packs to have one more mod",
      },
      "Volatile Connection": {
        row: 3,
        does: "15% chance for a map to be cleansed or corrupted",
      },
      "Mechanical Guardians": {
        row: 3,
        does: "Strongboxes are guarded by a Construct and hold 2% more items per mod",
      },
      "Hidden Patterns": {
        row: 3,
        does: "10% chance that a finished map opens others nearby",
      },
      "Dam the River": {
        row: 4,
        does: "Azmeri Spirits only possess at full strength and can influence rares",
      },
      "Remnants of Greatness": {
        row: 4,
        does: "20% chance for a Terraformer at the boss, which changes the biome of nearby maps",
      },
      "Head of the Snake": {
        row: 4,
        does: "25% chance for one more unique from pinnacle bosses and 5% to find a Citadel, but no revives in pinnacle fights",
      },
    },
    sources: ["masters", "ranked", "note", "neon"],
  },
  {
    id: "hilda",
    name: "Hilda",
    art: "Overseer Tablet",
    gives: "More and stronger bosses and rare monsters, so more waystones.",
    when: "Once you rarely die. Best for climbing waystone tiers.",
    where: "Hilda's Campsite, just south-west of where the atlas starts.",
    steps: [
      {
        id: "hilda-1",
        text: "Visit her camp and kill the first Great Beast",
        danger: 2,
      },
      { id: "hilda-2", text: "Second Great Beast", tier: 5, danger: 2 },
      { id: "hilda-3", text: "Third Great Beast", tier: 10, danger: 3 },
      { id: "hilda-4", text: "Fourth Great Beast", tier: 15, danger: 4 },
    ],
    doubt:
      "Two current guides give tiers 5, 10 and 15 for the later beasts. One adds that the way to a beast sometimes doesn't connect.",
    options: {
      "Breeding Season": {
        row: 1,
        does: "15% more rare monsters, with 25% more chance of mods",
      },
      "Mighty Prey": {
        row: 1,
        does: "25% chance that a map boss becomes a powerful one",
      },
      "Contagious Carrion": {
        row: 1,
        does: "25% chance that an Essence jumps to a unique monster",
      },
      "Dangerous Game": {
        row: 2,
        does: "20% chance for Rogue Exiles to flee to the next map and gear up",
      },
      "Soul Eaters": {
        row: 2,
        does: "the map boss gets stronger the more you kill before it",
      },
      "Will of the Draíocht": {
        row: 2,
        does: "Azmeri Spirits skip rares and go for unique monsters",
      },
      "Call of the Spirits": {
        row: 3,
        does: "possessed unique monsters can release their Spirits",
      },
      "Ancient Inscriptions": {
        row: 3,
        does: "8% stronger tablets for each kind of tablet on the map",
      },
      "Lethal Adaptation": {
        row: 3,
        does: "unique monsters with mods are 40% stronger",
      },
      "Patient Battue": {
        row: 4,
        does: "25% chance that a rare is replaced by a map boss",
      },
      "Gutting and Skinning": {
        row: 4,
        does: "5% chance for one more unique from pinnacle bosses",
      },
      "Claimed Territories": {
        row: 4,
        does: "45% chance that Overlord's Influence and Overlord's Domain add twice as much",
      },
    },
    sources: ["masters", "ranked", "note", "domistae"],
  },
  {
    id: "jado",
    name: "Jado",
    art: "Overseer Tablet",
    gives: "Stronger tablets, more uniques and Exceptional items.",
    when: "Last. The four maps that unlock Jado are the hardest of the three quests.",
    where: "An Anomaly map near where the atlas starts.",
    steps: [
      { id: "jado-1", text: "Sealed Vault", tier: 6, danger: 4, once: true },
      { id: "jado-2", text: "The Jade Isles", tier: 6, danger: 4, once: true },
      {
        id: "jado-3",
        text: "Sacred Reservoir",
        tier: 6,
        danger: 4,
        once: true,
      },
      {
        id: "jado-4",
        text: "Derelict Mansion",
        tier: 6,
        danger: 4,
        once: true,
      },
    ],
    doubt:
      "One death fails each of these maps, and one guide says a failed one stays locked for good. Go in only when you beat map bosses without dying.",
    options: {
      "Trove Seekers": {
        row: 1,
        does: "twice the rare chests, and Strongboxes are unique twice as often",
      },
      "In The Wrong Hands": {
        row: 1,
        does: "powerful map bosses drop one more unique",
      },
      "Unexpected Missions": {
        row: 1,
        does: "corrupted waystones open a random map with one more mod",
      },
      "Unforeseen Threats": {
        row: 2,
        does: "5% chance that a finished map shows an Anomaly map",
      },
      "Mysterious Gifts": {
        row: 2,
        does: "Strongbox rares have a 5% chance to drop a Cryptic Key",
      },
      "Secrets of the Azmeri": {
        row: 2,
        does: "a Spirit possesses you for a moment after a possessed kill",
      },
      "Partial Translations": {
        row: 3,
        does: "tablets are 0 to 40% stronger, rolled anew each map",
      },
      "Stolen Relics": {
        row: 3,
        does: "unique Strongboxes can hold a Twilight Reliquary Key",
      },
      "Long Days": { row: 3, does: "20% more chance of random extra content" },
      "Keen Appraisal": { row: 4, does: "50% more Exceptional items" },
      "Untold Histories": {
        row: 4,
        does: "35% more Lineage Supports. Guides disagree on whether pinnacle bosses then take less damage",
      },
      "Ancient Activations": {
        row: 4,
        does: "5% chance for powerful bosses to give a nearby map an Ancient Modifier",
      },
    },
    sources: ["masters", "ranked", "note", "games"],
  },
];
export const masterOf = (id: MasterId) => MASTERS.find((m) => m.id === id)!;

/** What you are doing, who to have active for it, and which options */
export interface Job {
  id: string;
  name: string;
  master: MasterId;
  picks: string[];
  why: string;
  sources: PathSource[];
}
export const JOBS: Job[] = [
  {
    id: "survive",
    name: "You die too often",
    master: "doryani",
    picks: ["Stitch the Flesh", "Hidden Patterns", "Remnants of Greatness"],
    why: "One more revive saves the map, its waystone and its tablets. The other two help you travel and don't make monsters stronger. Row two only makes maps harder, so leave it empty for now.",
    sources: ["note", "ranked"],
  },
  {
    id: "climb",
    name: "Climbing waystone tiers",
    master: "hilda",
    picks: [
      "Mighty Prey",
      "Breeding Season",
      "Ancient Inscriptions",
      "Patient Battue",
    ],
    why: "Powerful bosses often drop a higher waystone, so more of them means you run out less often. More rares also means more drops, and more ways to die.",
    sources: ["masters", "ranked", "games"],
  },
  {
    id: "juice",
    name: "Waystones with six mods",
    master: "doryani",
    picks: [
      "Stitch the Flesh",
      "Evolutionary Pressure",
      "Improved Calibration",
      "Disengaged Safeties",
    ],
    why: "Three of these grow with what is on the waystone, so they pay on six mods and do little on two. The revive makes up for the danger.",
    sources: ["ranked", "games"],
  },
  {
    id: "tablets",
    name: "One mechanic with its own tablets",
    master: "jado",
    picks: [
      "Partial Translations",
      "In The Wrong Hands",
      "Long Days",
      "Keen Appraisal",
    ],
    why: "Partial Translations makes tablets about 20% stronger on average. Hilda's version gives 8% for each kind, so it only wins when you use three different kinds.",
    sources: ["ranked", "breach"],
  },
  {
    id: "hives",
    name: "Breach Strongholds",
    master: "doryani",
    picks: ["Volatile Connection", "Stitch the Flesh"],
    why: "The logged hive farm runs Volatile Connection for the cleansed maps, and the revive when a Hive goes wrong.",
    sources: ["hiveFarm"],
  },
  {
    id: "essence",
    name: "Essences",
    master: "doryani",
    picks: ["Archaic Corruption", "Stitch the Flesh"],
    why: "You corrupt every Essence anyway, and this can do it twice.",
    sources: ["ranked", "neon"],
  },
  {
    id: "boss",
    name: "Pinnacle bosses",
    master: "doryani",
    picks: ["Stitch the Flesh"],
    why: "Take Head of the Snake out first: it removes every revive in these fights. Put it back when you no longer die to that boss.",
    sources: ["masters", "ranked"],
  },
  {
    id: "safe",
    name: "Hardcore, or no risk at all",
    master: "jado",
    picks: [
      "Trove Seekers",
      "Unforeseen Threats",
      "Long Days",
      "Keen Appraisal",
    ],
    why: "None of these makes a monster stronger, and an extra revive is no help in hardcore. The maps that unlock Jado are dangerous, so play without a master until they are easy.",
    sources: ["ranked"],
  },
];

// -------------------------------------------------------------------- paths
export interface Choice {
  ask: string;
  options: Array<{ n: string; why: string }>;
  /** what to do, in one line */
  pick: string;
  undo: Undo;
  /** about selling, so of no use to a self-found character */
  trade?: true;
}
export interface Path {
  id: string;
  name: string;
  art: string;
  tree: TreeId | null;
  /** the farm in farms.ts whose points it uses */
  farm?: string;
  /** where on the atlas */
  where: string;
  pays: string;
  /** why it stands where it does in the order */
  why: string;
  wait: string;
  points: string;
  steps: PathStep[];
  choices: Choice[];
  doubt?: string;
  sources: PathSource[];
}

export const PATHS: Path[] = [
  {
    id: "fortress",
    name: "The Fortress",
    art: "Origin Spark",
    tree: "main",
    where: "It rises when you finish your first Precursor Tower.",
    pays: "The 75 points of the main atlas tree, which make every other map better.",
    why: "Main tree points come only from here. More waystones and more loot per map help whatever you farm later, so this comes before any farm.",
    wait: "Never skip it, but pause before a step above your tier. Gear at tier 11 first if you die.",
    points:
      "1 for each map with an icon, 2 for each Precursor Tower in the walls, more from the quest. There are more than you need, so skip maps with mods that kill you. Guides disagree on whether Arbiter kills still give any.",
    steps: [
      {
        id: "fort-tower",
        text: "Finish a Precursor Tower and light its Beacon",
        danger: 2,
      },
      {
        id: "fort-ancient",
        text: "Ancient Gateway: pull the levers",
        danger: 2,
      },
      {
        id: "fort-gates",
        text: "Western and Eastern Gateway, in any order",
        tier: 5,
        danger: 2,
      },
      {
        id: "fort-enigma",
        text: "Both Enigma Chambers: Geonor and Doryani, one Crisis Fragment each",
        tier: 10,
        danger: 3,
        boss: "geonor",
      },
      {
        id: "fort-ash",
        text: "Arbiter of Ash at the Burning Monolith. In the quest you can try as often as you like",
        danger: 4,
        res: { fire: 75 },
        boss: "ash",
      },
      {
        id: "fort-martyr",
        text: "Site of the Chosen, right behind the Origin Tower: a free passive point",
        danger: 1,
        once: true,
      },
      {
        id: "fort-halls",
        text: "Patriarch and Matriarch Halls, for the Origin Spark and Cradle",
        tier: 15,
        danger: 5,
        once: true,
      },
      {
        id: "fort-divinity",
        text: "Arbiter of Divinity in the Origin Tower. Don't sell your first Spark or Cradle",
        danger: 5,
        res: { lightning: 75 },
        boss: "divinity",
      },
    ],
    choices: [
      {
        ask: "Clear the whole Fortress at once, or go for the bosses?",
        options: [
          {
            n: "The shortest way to each quest step",
            why: "New steps open better parts of the tree, such as the biome masteries after the Burning Monolith.",
          },
          {
            n: "Every icon map",
            why: "Points come sooner, but the maps get harder and you meet mods you can't handle.",
          },
        ],
        pick: "Quest first, icon maps on the way, the rest at the end.",
        undo: "free",
      },
    ],
    doubt:
      "One guide asks for tier 11 in the Enigma Chambers instead of 10. In the Halls one death ends the map. Guides disagree on whether you get another try.",
    sources: [
      "dads",
      "goals",
      "outputlag",
      "domistae",
      "points",
      "tree",
      "factory",
      "martyr",
    ],
  },
  {
    id: "breach",
    name: "Breach and the Hives",
    art: "Breach Tablet",
    tree: "breach",
    farm: "breach",
    where: "Monastery of the Keepers, south of the start.",
    pays: "Rare monsters, Hiveblood and Wombgifts, which the Genesis Tree turns into catalysts, currency and jewellery.",
    why: "It pays by the monster, so it is the best path for a character that kills fast. The first steps are cheap and useful to anyone.",
    wait: "Wait with Strongholds until cold and lightning are at 75%. Tul and Esh hit with both, and freeze is what kills there.",
    points:
      "1 for each marked Breach map around the Monastery and in Strongholds, 3 for each Xesht kill. 32 fill the tree.",
    steps: [
      {
        id: "breach-first",
        text: "Finish an Unstable Breach on any map, then follow Ailith to the Monastery",
        danger: 2,
      },
      {
        id: "breach-womb",
        text: "Hatch your first Wombgift at the Genesis Tree",
        danger: 1,
      },
      {
        id: "breach-five",
        text: "Finish five Breaches, then get a Breachstone from Ailith",
        danger: 2,
      },
      {
        id: "breach-hive",
        text: "Reveal a Stronghold with the Breachstone, then clear a Hive and a Hive Fortress for Genesis Tree points",
        danger: 3,
      },
      {
        id: "breach-colony",
        text: "Hive Colony: Tul and Esh. They always drop a Breachlord Sac",
        danger: 4,
        res: { cold: 75, lightning: 75 },
      },
      {
        id: "breach-xesht",
        text: "Bring the Sac to the Dreamer and kill Xesht",
        danger: 5,
        res: { cold: 75, lightning: 75, chaos: 30 },
        boss: "xesht",
      },
    ],
    choices: [
      {
        ask: "Open Breaches or Hives?",
        options: [
          {
            n: "Open Breaches",
            why: "They are on normal maps and quick to do, and your tablets and points work on them.",
          },
          {
            n: "Hives",
            why: "You guard Ailith through waves of monsters. More Hiveblood at once, but slow, and it fails if Ailith dies.",
          },
        ],
        pick: "Open Breaches for income. Hives for the quest and the Genesis Tree points.",
        undo: "free",
      },
      {
        ask: "Hive Fortress or Hive Colony?",
        options: [
          {
            n: "Hive Fortress",
            why: "A longer defence, over 20 waves, with Wombgifts at the end. The first one gives a point for each womb. Leave quickly when the core starts to pulse.",
          },
          {
            n: "Hive Colony",
            why: "Tul and Esh, with a Breachlord Sac every time. The Sac was about 45% of the value of the logged hive farm.",
          },
        ],
        pick: "The Fortress once. After that the Colony, as soon as your cold and lightning are capped.",
        undo: "free",
      },
      {
        ask: "Which womb of the Genesis Tree first?",
        options: [
          {
            n: "Currency (Lavish)",
            why: "Low Wombgifts work too, and what comes out always sells. It also gets 5 more points from the Breach tree.",
          },
          {
            n: "Rings and amulets (Signet, Ornate)",
            why: "For your own gear, or to sell from Wombgift level 79 up.",
          },
          { n: "Belts (Banded)", why: "Only for minion belts." },
        ],
        pick: "Currency. Unlock points with your cheapest Wombgifts, and spend Hiveblood before it reaches 100,000, because more is lost.",
        undo: "free",
      },
      {
        ask: "Use the Breachlord Sac or sell it?",
        options: [
          {
            n: "Use it",
            why: "It opens Xesht, worth 3 points for the Breach tree. The first time you can try without limit.",
          },
          {
            n: "Sell it",
            why: "It brings several Divine Orbs. Today's price stands under Bosses and Ritual.",
          },
        ],
        pick: "Use the first for the quest. Sell the next ones until you beat Xesht safely.",
        undo: "never",
        trade: true,
      },
    ],
    sources: ["breachQuest", "breach", "hives", "hiveFarm", "genesis"],
  },
  {
    id: "abyss",
    name: "Abyss and the liches",
    art: "Abyss Tablet",
    tree: "abyss",
    farm: "abyss-depths",
    where: "Well of Souls, east of the start.",
    pays: "Omens, bones for desecrating, currency chests and Kulemak's Invitations.",
    why: "Guides call it one of the easiest to start and good for plain currency early on. You close Pits one by one, so you choose the pace.",
    wait: "Leave the Abyssal Depths alone on a bad day: one death locks you out, with the best chest at the end.",
    points:
      "1 for each map near the Well, 2 for a Lightless Book of Knowledge, 3 for each Vessel of Kulemak. 35 fill the tree.",
    steps: [
      {
        id: "abyss-first",
        text: "Close an Abyss on any map, then follow the Lurking Creature to the Well of Souls",
        danger: 2,
      },
      {
        id: "abyss-north",
        text: "Close the Northern Wounds and kill Vandroth. Opens five points of the atlas",
        danger: 3,
        once: true,
      },
      {
        id: "abyss-south",
        text: "Close the Southern Wounds. Opens two more",
        danger: 3,
      },
      {
        id: "abyss-east",
        text: "Close the Eastern Wounds and kill Tasgul, for the first Invitation",
        danger: 4,
        once: true,
      },
      {
        id: "abyss-vessel",
        text: "Vessel of Kulemak. Take the Finger the first time",
        danger: 5,
        res: { chaos: 30 },
        boss: "kulemak",
      },
    ],
    choices: [
      {
        ask: "Which lich to follow (Balance of Power)?",
        options: [
          {
            n: "Amanamu",
            why: "For Kulemak's Invitations and Omens. Stand outside the cloud around the rare, then kill it there.",
          },
          {
            n: "Ulaman",
            why: "For currency chests and Omens. Kill every copy the rares make. The hounds are quick.",
          },
          {
            n: "Kurgal",
            why: "No farming bonus of its own. Its rares come back once, and the blisters burst when you kill them up close.",
          },
        ],
        pick: "Amanamu when you go into the Depths, Ulaman when you run past for chests.",
        undo: "free",
      },
      {
        ask: "At the Vessel: take the Finger or steal power?",
        options: [
          {
            n: "Take the Finger",
            why: "Ends the fight with your loot and 3 points.",
          },
          {
            n: "Steal a Lich's Power",
            why: "Adds a mod to Grip of Kulemak, and the Vessel comes back stronger each time.",
          },
        ],
        pick: "The Finger until the first form is easy.",
        undo: "never",
      },
    ],
    sources: ["abyss", "liches", "outputlag", "domistae"],
  },
  {
    id: "expedition",
    name: "Expedition",
    art: "Expedition Logbook",
    tree: "expedition",
    farm: "expedition-chests",
    where: "Ruins of Kingsmarch, south-east of the start.",
    pays: "Currency chests you can open without fighting much.",
    why: "You see what a Remnant does before you set it off, and chests need no strong character. That makes it the best earner while your gear is weak.",
    wait: "Leave the Remnants alone until you are sturdy. They are where the danger is.",
    points:
      "From the ocean bosses, and 6 for each Aberration kill. 24 fill the tree.",
    steps: [
      {
        id: "exp-first",
        text: "Find an Expedition on a map, then talk to everyone at the Ruins of Kingsmarch",
        danger: 2,
      },
      {
        id: "exp-ocean",
        text: "Use a Logbook on the waters near Kingsmarch and run a Grand Expedition for its chests",
        tier: 6,
        danger: 2,
      },
      {
        id: "exp-bosses",
        text: "Follow the quest Logbooks: Makoru, Vorana, Uhtred",
        tier: 6,
        danger: 4,
      },
      {
        id: "exp-olroth",
        text: "Olroth, for the Shattered Triskelion",
        danger: 5,
        res: { chaos: 30 },
        boss: "olroth",
      },
      {
        id: "exp-aberration",
        text: "Reforge the Triskelion and kill the Aberration",
        danger: 5,
        boss: "aberration",
      },
    ],
    choices: [
      {
        ask: "Chests only, or Remnants too?",
        options: [
          {
            n: "Chests only",
            why: "Take more Explosives, and set Double or Nothing to Nothing so mods don't pile up.",
          },
          {
            n: "Remnants",
            why: "Take one more Remnant and Double. The mods stack, and so do the loot and the danger.",
          },
        ],
        pick: "Chests until your resistances are capped, then try Remnants one at a time. A rare one with ten runes can offer a Boon: a permanent bonus that can't be bought. Take it, unless Aldur's Legacy is on offer too: that one sells for hundreds of divines.",
        undo: "free",
      },
    ],
    sources: ["expedition", "boons", "start", "domistae", "points"],
  },
  {
    id: "ritual",
    name: "Ritual and the King",
    art: "Ritual Tablet",
    tree: "ritual",
    farm: "ritual",
    where: "Caer Tarth, west of the start.",
    pays: "Omens and the uniques you can only buy with Tribute.",
    why: "It pays well with its tree filled and poorly without, so it is a path to commit to.",
    wait: "You can't leave the circle. Wait until resistances are capped, with some chaos on top.",
    points:
      "1 for each map around Caer Tarth, some from the quest, 3 for each Bodach kill. 36 fill the tree.",
    steps: [
      {
        id: "rit-first",
        text: "Finish a Ritual on a map, then go to Caer Tarth",
        danger: 3,
      },
      {
        id: "rit-maps",
        text: "Run the maps around Caer Tarth for points",
        danger: 4,
      },
      {
        id: "rit-king",
        text: "Offer Tribute until you get An Audience with the King, and kill the King in the Mists",
        danger: 4,
        res: { chaos: 30 },
        boss: "king",
      },
      {
        id: "rit-rite",
        text: "The Rite of the Nameless: five maps in a row, and each keeps the bosses of the last",
        danger: 5,
      },
      {
        id: "rit-bodach",
        text: "Kill the Bodach",
        danger: 5,
        boss: "bodach",
      },
    ],
    choices: [
      {
        ask: "Which way for Invigorated Sacrifices?",
        options: [
          {
            n: "Repetition",
            why: "More Tribute from monsters you kill again, and nothing hits harder.",
          },
          {
            n: "Contrition",
            why: "10% more Favours to pick from, but the altars hit 50% harder.",
          },
          {
            n: "Attrition",
            why: "Monsters get tougher each time they come back. For strong builds.",
          },
        ],
        pick: "Repetition until altars no longer kill you.",
        undo: "free",
      },
    ],
    sources: ["ritual", "domistae", "tree"],
  },
  {
    id: "delirium",
    name: "Delirium",
    art: "Simulacrum",
    tree: "delirium",
    where: "The Withered Willow, south-west of the start.",
    pays: "Liquid Emotions, which put a passive point on your amulet.",
    why: "The first five bosses are worth it early for the amulet point alone. The rest is the hardest of the league paths.",
    wait: "Stop after the five bosses until maps feel easy. Fog makes everything tougher the longer you stay.",
    points:
      "1 for each map boss killed in the fog near the Willow, 3 for each Raven Trickster kill. 31 fill the tree.",
    steps: [
      {
        id: "del-first",
        text: "Touch a Mirror of Delirium, then free Elder Madox and go to the Withered Willow",
        danger: 3,
      },
      {
        id: "del-five",
        text: "Kill five map bosses in the fog. That opens the Decanter, which puts a notable passive on your amulet",
        danger: 3,
      },
      {
        id: "del-grand",
        text: "The Grand Mirror map and its two bosses",
        danger: 4,
      },
      {
        id: "del-sim",
        text: "Push the fog to 100% and clear the Simulacrum, seven waves",
        danger: 5,
      },
      {
        id: "del-raven",
        text: "Place the Raven's Reflection and kill the Raven Trickster",
        danger: 5,
        boss: "tangmazu",
      },
    ],
    choices: [
      {
        ask: "How long to stay in the fog?",
        options: [
          {
            n: "Leave early",
            why: "About five seconds outside the fog end it, before it gets too hard.",
          },
          {
            n: "Stay to the boss",
            why: "You need it for the points, and rewards grow with every shard.",
          },
        ],
        pick: "Stay on a low tier for the five bosses. Leave early on your best maps.",
        undo: "free",
      },
    ],
    sources: ["delirium", "tree", "start"],
  },
  {
    id: "temple",
    name: "The Vaal Temple",
    art: "Vaal Orb",
    tree: "temple",
    where: "Vaal Ruins, north-east of the start.",
    pays: "Loot rooms, Vaal currency and Atziri's uniques.",
    why: "Slow to build up and little use until it is large, so most guides put it off.",
    wait: "Leave it until another path is finished, unless you enjoy building it.",
    points:
      "From maps near the Vaal Ruins and each win against Atziri, 3 by two guides. 36 fill the tree.",
    steps: [
      {
        id: "temple-beacons",
        text: "Light Vaal Beacons on maps. Six crystals pay for one run, with six room cards to place",
        danger: 2,
      },
      {
        id: "temple-architect",
        text: "Build a way to the Architect and win, in a temple of level 75 or more",
        tier: 11,
        danger: 4,
      },
      {
        id: "temple-atziri",
        text: "Build up to the vault and kill Atziri",
        danger: 5,
        boss: "atziri",
      },
    ],
    choices: [
      {
        ask: "Loot rooms or the bosses?",
        options: [
          {
            n: "Loot rooms",
            why: "They pay without Atziri. Put cheap rooms at the ends, because those fall away first.",
          },
          {
            n: "Architect and Atziri",
            why: "For points and uniques, but a win tears down a large part of the temple.",
          },
        ],
        pick: "Loot rooms first, bosses once the temple is full.",
        undo: "never",
      },
    ],
    sources: ["temple", "domistae", "points"],
  },
  {
    id: "war",
    name: "The war for the castles",
    art: "Gold",
    tree: null,
    where: "Varric's stronghold, after the campaign.",
    pays: "Commanders who run your spare waystones, and castles with an item rarity bonus. Since 27 December there is also a corruption zone where Weylin Acropolis stood: 100% monster effectiveness, so harder monsters, better loot and more experience.",
    why: "It runs beside your maps, so it costs little time. The faction gives your character no stats.",
    wait: "Nothing to wait for. Send commanders with waystones you don't need.",
    points: "None for the atlas tree.",
    steps: [
      { id: "war-join", text: "Join Varric and choose a faction", danger: 1 },
      {
        id: "war-send",
        text: "Send a commander with a spare waystone",
        danger: 1,
      },
      {
        id: "war-castle",
        text: "Take a castle, once the endgame story is done",
        danger: 1,
      },
    ],
    choices: [
      {
        ask: "Which faction?",
        options: [
          {
            n: "Ezomyte",
            why: "The cheapest: about 24,000 fewer Supplies for all buildings, and the first ones are cheap too.",
          },
          {
            n: "Maraketh",
            why: "Trading Posts give up to 70% more troops, so commanders are ready again sooner.",
          },
          {
            n: "Karui",
            why: "The toughest front line and the dearest buildings. Upgrades need Jade.",
          },
        ],
        pick: "Ezomyte on a small budget, Maraketh if you use commanders all day.",
        undo: "later",
      },
    ],
    doubt:
      "Since 1.0.1 hotfix 10 (2 January) enemy veterans and elites have only 5% and 10% more damage and life in battle. The game still shows 50% and 100%, so a fight that looks close is easier than it was. You choose once for all your characters in the league. You can betray the faction after the endgame story, reportedly with a wait of about 8 hours, and then build your troops again. Every castle a faction holds makes its next one harder to take, so the side with the fewest castles has it easiest.",
    farm: "warlords",
    sources: ["faction", "factions", "factionCount", "ggg"],
  },
];
export const pathNamed = (id: string) => PATHS.find((p) => p.id === id);

/** What is lost or fixed for good, in one place */
export const FOR_GOOD: string[] = [
  "Atlas points, in all seven trees. The game has no way to take one back. Points with a choice can change that choice any time.",
  "The four maps for Jado and the two Halls: one death ends them. Guides disagree on whether you get another try.",
  "Dying in the Abyssal Depths locks you out of it.",
  "Selling your first Origin Spark, Origin Cradle or Breachlord Sac. The quests need them.",
];

// -------------------------------------------------------------------- focus
export interface Standing {
  /** highest danger your resistances can take, see comfort() */
  limit: number;
  /** what the next step up asks for, from comfort() too */
  need: Array<{ el: string; to: number }>;
  /** highest waystone tier you run */
  tier: number;
  /** hardcore: a revive is no use */
  hard?: boolean;
  /** ids of the steps you ticked off */
  done: string[];
  res: Partial<Record<string, number | null>>;
  /** the farm you picked yourself */
  farm?: string | null;
  /** the path you picked yourself */
  own?: string | null;
}
export const isFrail = (s: Pick<Standing, "limit">) => s.limit < 4;

/** what is missing for a step, empty when you can go */
export function missing(step: PathStep, s: Standing): string[] {
  const out: string[] = [];
  if (step.tier && step.tier > s.tier) out.push(`tier ${step.tier} waystones`);
  for (const [el, to] of Object.entries(step.res ?? {})) {
    const now = s.res[el];
    if (now != null && now < to!) out.push(`${to}% ${el} res`);
  }
  if (!out.length && step.danger > s.limit)
    out.push(...s.need.map((n) => `${n.to}% ${n.el} res`));
  return out;
}
export interface Next {
  step: PathStep;
  missing: string[];
}
export function nextStep(steps: PathStep[], s: Standing): Next | null {
  const step = steps.find((x) => !s.done.includes(x.id));
  return step ? { step, missing: missing(step, s) } : null;
}

/** While you are fragile: what guides call easy to start, with the cheap first
 * steps of Breach in between, since they open the Genesis Tree. Breach in
 * earnest asks for speed and resistances, so it leads once you have them */
const FRAIL = ["expedition", "breach", "abyss", "delirium", "ritual", "temple"];
const STURDY = [
  "breach",
  "abyss",
  "ritual",
  "expedition",
  "delirium",
  "temple",
];

export interface Focus {
  path: Path;
  next: Next | null;
  why: string;
}
/** The one league path to work on. You can go on with it now, unless you chose
 * it yourself or nothing is open. */
export function focusOn(s: Standing): Focus {
  const own = s.own ? pathNamed(s.own) : undefined;
  if (own?.tree && own.tree !== "main")
    return { path: own, next: nextStep(own.steps, s), why: own.why };
  const order = (isFrail(s) ? FRAIL : STURDY).map((id) => pathNamed(id)!);
  // a farm you picked says what you like to play
  const liked = order.find((p) => s.farm && farmsOf(p).includes(s.farm));
  const list = liked ? [liked, ...order.filter((p) => p !== liked)] : order;
  const open = list.find((p) => {
    const n = nextStep(p.steps, s);
    return n && !n.missing.length;
  });
  const path = open ?? list.find((p) => nextStep(p.steps, s)) ?? list[0];
  return { path, next: nextStep(path.steps, s), why: path.why };
}
const farmsOf = (p: Path) =>
  p.id === "abyss"
    ? ["abyss-depths", "abyss-chests"]
    : p.id === "expedition"
      ? ["expedition-chests", "expedition-full"]
      : p.id === "breach"
        ? ["breach", "breach-cities"]
        : p.farm
          ? [p.farm]
          : [];
/** What comes after it: the next ones whose next step is open to you */
export function thenOn(s: Standing, now: string, most = 2): Focus[] {
  return (isFrail(s) ? FRAIL : STURDY)
    .filter((id) => id !== now)
    .map((id) => pathNamed(id)!)
    .map((path) => ({ path, next: nextStep(path.steps, s), why: path.why }))
    .filter((f) => f.next && !f.next.missing.length)
    .slice(0, most);
}

/** The job your maps look like, so which master to have active */
export function jobFor(s: Standing): Job {
  const id = s.hard
    ? "safe"
    : isFrail(s)
      ? "survive"
      : s.farm === "essence"
        ? "essence"
        : s.tier < 15
          ? "climb"
          : s.own === "breach" || /^(breach|abyss|ritual)/.test(s.farm ?? "")
            ? "tablets"
            : "juice";
  return JOBS.find((j) => j.id === id)!;
}
/** points you have with a master: one a step, in order */
export const pointsWith = (m: Master, done: string[]) =>
  m.steps.filter((x) => done.includes(x.id)).length;
/** The options of a job you can take with the points you have. A point opens
 * the next row, and you can take several of one row. */
export function openPicks(job: Job, done: string[]): string[] {
  const m = masterOf(job.master);
  const n = pointsWith(m, done);
  return job.picks.filter((p) => m.options[p].row <= n).slice(0, n);
}

/** Whose quest to do next */
export function nextMaster(s: Standing): { master: Master; next: Next } | null {
  // the first revive before anything else when you die; the rest in the order
  // of the guides: Hilda is the quickest, Jado the hardest
  const order: MasterId[] = ["hilda", "doryani", "jado"];
  const first =
    isFrail(s) && !s.hard && !s.done.includes("doryani-1")
      ? (["doryani", "hilda", "jado"] as MasterId[])
      : order;
  const all = first.flatMap((id) => {
    const master = masterOf(id);
    const next = nextStep(master.steps, s);
    return next ? [{ master, next }] : [];
  });
  return all.find((x) => !x.next.missing.length) ?? all[0] ?? null;
}

// ------------------------------------------------- why a point is worth it
/** The reason behind the points the guides name. The effects are the game's
 * own text; the reasons follow from them. */
export const POINT_WHY: Record<string, string> = {
  // main tree
  "Eons of Contamination":
    "Magic monsters are the bulk of a map, so more than twice as many is the biggest jump in drops for one point. Waystones too.",
  "Eons of Domination":
    "Map bosses drop more waystones, so you run out less often. Overseer Tablets can drop too.",
  "Eons of Escalation":
    "Rare monsters carry the best loot, and this gives 75% more of them.",
  "Adaptive Biology":
    "Each mod on a rare monster at least doubles its drop rarity, so more mods mean better loot from every rare.",
  "Mutating Monsters":
    "The same bonus as Adaptive Biology, and the two add up.",
  "Healing the Land":
    "Cleansed maps can drop Fracturing Orbs, which are rare and sell well.",
  "Environment of the Exceptional":
    "The largest waystone bonus of the tree, and rare tablets carry more mods.",
  "Matriarch's Power":
    "Each tablet makes the others stronger, so it pays once you use three.",
  "Divine Power":
    "Tablets sometimes cost no use, and they can hold one more mod.",
  "The Journey Ahead":
    "One bonus for every map you run. You can change it any time.",
  "Nemesis Rising":
    "Works on every rare monster, wherever you farm. You can change it any time.",
  "Evolving Throngs": "Bigger magic packs add up with Eons of Contamination.",
  "Overlord's Domain":
    "Adds something to every map with a powerful boss, so it gets better the more of them you find.",
  "Edict's Aftermath": "Four times as many Essences, from the first point on.",
  "The Chosen Path": "Four times the chance of the one thing you farm.",
  "Grass Mastery": "A bonus on every grass map. You can change it any time.",
  "Water Mastery": "Chests hold the loot in a chest run, and this fills them.",
  "Civil Turmoil": "City maps get more pairs of rare monsters.",
  // breach
  "Moment of Risk":
    "Two more rares each time a Breach stabilises. The number of rares is what a Breach pays by.",
  "Shape the Chains":
    "Changes what the monsters in a Breach are like: stronger rares or more bodies.",
  "Breeding Program":
    "Twice the Wombgifts of the kind you want, so the Genesis Tree makes what you sell.",
  "Tear Open the Rift":
    "Strongholds get mods on every map, for one more Breachstone.",
  "Diverse Control": "Two more points in every womb of the Genesis Tree.",
  "Growing Wealth":
    "Five more points in the currency womb, the one to fill first.",
  "Reactive Hiveseeding":
    "Adds Hives to nearby maps. Hives are slow, so many farmers leave it for last.",
  "Reality Wound": "Ten more seconds to kill and loot before a Breach closes.",
  // abyss
  "From Below":
    "One more Pit in every Abyss, and Pits are where the loot comes out.",
  "Dark Depths": "A good chance for two or more extra Pits.",
  "Balance of Power":
    "Picks the lich, and with it the kind of loot. You can change it any time.",
  "Vile Treasures": "Half again as many Omens, the part of Abyss that sells.",
  "Lord of the Pit":
    "Agitation makes monsters stronger with each closed Pit, and stronger monsters drop more.",
  "Sprawling Rupture": "A quarter more monsters from every Abyss.",
  "Unholy Influence":
    "Twice the chance of the special mods that carry Omens. They also kill you quicker.",
  "Strange Aversions":
    "Only Ulaman then has currency chests, so take it with Ulaman.",
  // expedition
  "Steady Development": "One more Explosive reaches one more group of chests.",
  "Expanding Territory": "More Expeditions, or more Remnants.",
  "Double or Nothing":
    "On Nothing the mods don't pile up, which keeps a chest run safe.",
  "Strategic Advantage":
    "Explosions wait for fewer kills, so a run is shorter.",
  "The Quest Continues":
    "Grand Expeditions get up to three mods and one more level.",
  // ritual
  "Reborn in Shadow":
    "Monsters come back as magic or rare more often, and those give more Tribute.",
  "Royal Tithe": "You meet the King sooner.",
  "Tempting Offers":
    "One more reroll at every altar, so more chances at an Omen.",
  "Bring Forth the Unseen":
    "Sometimes an extra boss at the altar, so more to kill and loot.",
  "Invigorated Sacrifices":
    "Sets how hard altars hit. You can change it any time.",
  // delirium and temple
  "The mirrors... the mirrors!":
    "Half again as many mirrors, which are the monsters and the loot of the fog.",
  "I know your childhood fears...":
    "A quarter more Liquid Emotions, the part that sells.",
  "Stolen Authority":
    "Medallions let you steer the temple, and this finds a third more.",
};
/** Points that make monsters stronger or more numerous, for good */
export const HARDER = new Set([
  "Eons of Escalation",
  "Adaptive Biology",
  "Mutating Monsters",
  "Civil Turmoil",
  "Moment of Risk",
  "Sprawling Rupture",
  "Unholy Influence",
  "Dark Depths",
  "Reborn in Shadow",
  "Bring Forth the Unseen",
  "The Quest Continues",
]);

/** why a point is worth it, with a word of warning; "" when nobody says */
export const whyOf = (name: string) =>
  POINT_WHY[name]
    ? POINT_WHY[name] +
      (HARDER.has(name)
        ? " Maps get harder with it, for good. If you die a lot, run one tier lower."
        : "")
    : "";

// ------------------------------------------------------- where you stand now
/** What to know in a place that belongs to a path, by the game's own area ids */
export const PLACES: Record<string, { path: string; say: string }> = {
  chayulaleague_tower: {
    path: "breach",
    say: "Keep monsters off Ailith: if Ailith falls, it fails. You can hold six flames. When the core pulses after the last wave, get out, or you lose the loot.",
  },
  chayulaleague_towerboss: {
    path: "breach",
    say: "Tul freezes and Esh hits with lightning, so cap both. From 40% life they fight together.",
  },
  abyss_depths1: { path: "abyss", say: "One death here locks you out." },
  abyss_depths2: { path: "abyss", say: "One death here locks you out." },
  abyss_depths3: { path: "abyss", say: "One death here locks you out." },
  mapvaalvault: { path: "jado", say: "One death ends this map." },
  mapuberboss_jadecitadel: { path: "jado", say: "One death ends this map." },
  mapcaverncity: { path: "jado", say: "One death ends this map." },
  mapderelictmansion: { path: "jado", say: "One death ends this map." },
  mapmothersoul_male: { path: "fortress", say: "One death ends this map." },
  mapmothersoul_male_quest: {
    path: "fortress",
    say: "One death ends this map.",
  },
  mapmothersoul_female: { path: "fortress", say: "One death ends this map." },
  mapmothersoul_female_quest: {
    path: "fortress",
    say: "One death ends this map.",
  },
};
export const placeAt = (zone: string) => PLACES[zone.toLowerCase()] ?? null;
