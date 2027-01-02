// Where to farm, from Conquerors of Wraeclast (1.0) guides read on 29 December 2026,
// with the figures of Farm of Exile read again on 2 January 2027.
// Money figures belong to the people who published them. The order and the
// resistance limits are this app's own rule of thumb.
import type { ExchangeRow } from "@/web/background/Prices";
import { Element, ELEMENTS, GloamConfig } from "./config";
import { tierLevel, type XpLimit } from "./xp";

export interface Source {
  name: string;
  url: string;
  /** when the page says it was last updated */
  date: string;
}
export const SOURCES = {
  foeEssence: {
    name: "Farm of Exile, essences",
    url: "https://farmofexile.com/poe2/article/essence-farming-while-progressing-the-atlas",
    date: "2027-01-02",
  },
  foeAbyss: {
    name: "Farm of Exile, Amanamu Abyss",
    url: "https://farmofexile.com/poe2/article/amanamu-abyss-farming-for-omens-and-invitations",
    date: "2027-01-02",
  },
  foeBreach: {
    name: "Farm of Exile, Breach hives",
    url: "https://farmofexile.com/poe2/article/breach-hive-farm",
    date: "2027-01-02",
  },
  foeExpedition: {
    name: "Farm of Exile, Grand Expedition",
    url: "https://farmofexile.com/poe2/article/juiced-grand-expedition-farm",
    date: "2027-01-02",
  },
  foeList: {
    name: "Farm of Exile, all farms",
    url: "https://farmofexile.com/poe2",
    date: "2027-01-02",
  },
  foeCatalysts: {
    name: "Farm of Exile, Breach in cities",
    url: "https://farmofexile.com/poe2/article/breach-catalyst-city-farm",
    date: "2027-01-02",
  },
  foeCities: {
    name: "Farm of Exile, Ritual in cities",
    url: "https://farmofexile.com/poe2/article/ritual-farming-in-cities",
    date: "2027-01-02",
  },
  kami: {
    name: "Kami Labs, farm tier list",
    url: "https://kami-labs.fr/en/path-of-exile-2/meilleurs-farms-de-poe2-tier-list-1-0/",
    date: "2026-12-20",
  },
  ccStart: {
    name: "ConquestCapped, league start",
    url: "https://conquestcapped.com/guides/path-of-exile-2/league-start-farming/",
    date: "2026-12-27",
  },
  ccBreach: {
    name: "ConquestCapped, Breach",
    url: "https://conquestcapped.com/guides/path-of-exile-2/breach-farming/",
    date: "2026-12-27",
  },
  ccRitual: {
    name: "ConquestCapped, Ritual",
    url: "https://conquestcapped.com/guides/path-of-exile-2/ritual-farming/",
    date: "2026-12-27",
  },
  relay: {
    name: "RaidRelay, Grand Expedition",
    url: "https://raidrelay.com/poe-2-grand-expedition-farming",
    date: "2026-12-27",
  },
  factory: {
    name: "Guides Factory, Abyss",
    url: "https://guides-factory.com/guides/poe2-abyss-farming-guide",
    date: "2026-12-26",
  },
  vtomes: {
    name: "vTomes, farm tier list",
    url: "https://vtomes.com/poe2/guides/1-0-farming-tier-list/",
    date: "2026-12-25",
  },
  ninth: {
    name: "9SKY, tablets",
    url: "https://ninthskygames.com/en/poe2/guides/poe2-tablet-guide",
    date: "2026-12-25",
  },
  raiddex: {
    name: "Raiddex, waystones and tablets",
    url: "https://raiddex.com/en/path-of-exile-2/guides/waystones-tablets",
    date: "2026-12-26",
  },
  castles: {
    name: "PoE2Fun, castle farming",
    url: "https://poe2fun.com/guides/poe2-conquerors-castle-farming-guide",
    date: "2026-12-29",
  },
  ccCastles: {
    name: "ConquestCapped, castles",
    url: "https://conquestcapped.com/guides/path-of-exile-2/conquerors-farming/",
    date: "2026-12-29",
  },
} satisfies Record<string, Source>;
export type SourceId = keyof typeof SOURCES;

export type Cost = [amount: number, currency: "exalted" | "chaos" | "divine"];

export interface Farm {
  id: string;
  /** an item that stands for it: what opens or feeds it */
  art: string;
  name: string;
  /** lowest waystone tier worth doing it on; 0 needs no waystone */
  tier: number;
  tierIsGuess?: boolean;
  /** 1 easy to 5 hardest */
  danger: number;
  dangerIsGuess?: boolean;
  /** what you need in hand before the first run */
  start: Cost;
  startNote: string;
  /** what you need also drops, so a small budget does not rule it out */
  selfFound?: boolean;
  /** divines an hour the source reports, null when nobody tracked it */
  rate: number | null;
  rateNote: string;
  /** what has to be behind you, as a step of the endgame pages that you tick */
  after?: { step: string; need: string; tick: string };
  /** what it sells on the currency exchange, by name */
  goods?: RegExp;
  /** how much of its income those goods are, where the source says so; all of it if not */
  share?: number;
  tablets: string;
  steps: string[];
  /** where the sources disagree or are thin */
  doubt: string;
  sources: SourceId[];
}

export const FARMS: Farm[] = [
  {
    id: "essence",
    goods: /\bEssence of\b/,
    art: "Greater Essence of the Body",
    name: "Essences while you climb",
    tier: 1,
    danger: 2,
    start: [1, "chaos"],
    startNote: "two Vaal Orbs a map",
    share: 0.3,
    rate: 8.6,
    rateNote: "35 maps logged, run time estimated",
    tablets:
      "Any tablet with an additional Essence, plus an Overseer Tablet if you can kill the boss.",
    steps: [
      "Roll waystones to three mods, which fits two tablets.",
      "Use a Vaal Orb on essences you don't want. Free the rest.",
      "Turn three spare essences into one at the Forgemaster's Bench.",
      "Atlas: Overlord's Domain adds an essence when the map has a powerful boss.",
    ],
    doubt:
      "Two thirds of it is raw Divine Orbs, so it comes in lumps. Profit has more than halved since it was first logged.",
    sources: ["foeEssence", "kami"],
  },
  {
    id: "expedition-chests",
    art: "Expedition Logbook",
    name: "Grand Expedition, chests only",
    tier: 6,
    danger: 2,
    dangerIsGuess: true,
    start: [2, "chaos"],
    startNote:
      "one Logbook and an Orb of Alchemy, or nothing if a Logbook drops",
    selfFound: true,
    rate: 5.5,
    rateNote: "creators' own claims: 20 divine in 3 to 4 h, 23 in 5 h",
    tablets: "No tablets: their mods only help when you kill monsters.",
    steps: [
      "Make the waystone rare with an Orb of Alchemy and use a Logbook.",
      "Blow up the bright gold chest markers first, then the dim ones.",
      "Keep the blue star Remnants outside your blast circles.",
      "Set Double or Nothing to Nothing on the Expedition tree.",
      "Tier 15 pays best. If you keep dying, drop a tier.",
    ],
    doubt:
      "Both tier lists put it on top for cheap characters, but nobody logged the runs.",
    sources: ["relay", "kami", "ccStart"],
  },
  {
    id: "trial",
    art: "Inscribed Ultimatum",
    name: "Trial of Chaos, short runs",
    tier: 0,
    danger: 3,
    dangerIsGuess: true,
    start: [10, "exalted"],
    startNote: "one Inscribed Ultimatum",
    rate: null,
    rateNote: "only the full 30 rounds were tracked",
    tablets: "No tablets: it does not use a waystone.",
    steps: [
      "Buy one Inscribed Ultimatum at a time.",
      "Pick the modifier your build ignores and leave early if a round goes badly.",
      "Skip the 30 round version for now. It is rated 5 of 5 for danger.",
    ],
    doubt:
      "One list says it suits weak builds, another ranks it C. Test it with one key.",
    sources: ["kami", "foeList"],
  },
  {
    id: "abyss-depths",
    goods:
      /^Kulemak's Invitation$|^Omen of (Abyssal|Light|the (Sovereign|Liege|Blackblooded)|(Sin|Dex)\w+ Necromancy|Putrefaction)/,
    art: "Abyss Tablet",
    name: "Abyss, going into the Depths",
    tier: 11,
    tierIsGuess: true,
    danger: 3,
    start: [21, "chaos"],
    startNote: "three blank Abyss Tablets, good for ten maps",
    rate: 28.8,
    rateNote: "20 maps logged, about ten an hour",
    tablets:
      "Three Abyss Tablets, the cheapest you find. Their mods don't affect the Depths.",
    steps: [
      "Follow Amanamu on the Abyss tree.",
      "Close every Pit. Go down whenever a way into the Depths opens.",
      "Sell the Kulemak invitations and Omens.",
    ],
    doubt:
      "The author calls 20 maps an early result, and one Omen of Light was a third of it, so it may be luck.",
    sources: ["foeAbyss", "ccStart", "vtomes"],
  },
  {
    id: "abyss-chests",
    goods:
      /^Kulemak's Invitation$|^(Preserved|Ancient|Gnawed) (Rib|Cranium|Collarbone|Vertebrae|Jawbone)$/,
    art: "Kulemak's Invitation",
    name: "Abyss chests with Ulaman",
    tier: 15,
    danger: 4,
    start: [1, "divine"],
    startNote: "three tablets and rolled waystones",
    rate: 17.7,
    rateNote: "logged in city maps",
    tablets:
      "Two Abyss Tablets with Pits twice as likely to have Rewards, one with an extra Abyss.",
    steps: [
      "Follow Ulaman on the Abyss tree, with Vile Treasures.",
      "Run tier 15 with six mods and at least 40% item rarity.",
      "Open the Pit chests and move on. It pays for speed.",
    ],
    doubt:
      "The published setup dates from before 1.0. The income figure is current.",
    sources: ["foeList", "kami", "factory"],
  },
  {
    id: "breach",
    goods: /\bCatalyst$|^Breachlord Sac$/,
    share: 0.5,
    art: "Breach Tablet",
    name: "Breach on cheap tablets",
    tier: 15,
    danger: 4,
    start: [12, "chaos"],
    startNote: "three tablets at a few Chaos each",
    rate: 27.8,
    rateNote:
      "50 maps of the hive version logged; cheap tablets made about 2 divine a map",
    tablets:
      "Three Breach Tablets: one with 50% or more Hiveblood, two with Wombgifts.",
    steps: [
      "Run tier 15 with six mods so three tablets fit.",
      "Stay near the centre and kill the rares when a Breach stabilises.",
      "Take Moment of Risk first on the Breach tree, then Breeding Program.",
      "Spend Hiveblood on the Genesis Tree and sell the catalysts.",
    ],
    doubt: "It rewards clear speed. A slow build earns much less an hour.",
    sources: ["foeBreach", "ccBreach"],
  },
  {
    id: "breach-cities",
    goods: /\bCatalyst$/,
    share: 0.7,
    art: "Refined Necrotic Catalyst",
    name: "Breach in city maps, for catalysts",
    tier: 15,
    danger: 4,
    start: [9.5, "divine"],
    startNote: "tablets and waystones for the first batch",
    rate: 53.4,
    rateNote: "20 city maps logged, 4 divine a map",
    tablets:
      "City maps fit one tablet more. One with 50% or more Hiveblood, three with two additional rare monsters when a Breach stabilises, all with 40% or more Wombgifts.",
    steps: [
      "Put 15 points in the currency part of the Genesis Tree first.",
      "Roll tier 15 waystones to six mods, then use a Vaal Orb on them, many at once.",
      "Take the chance for Lavish Wombgifts on the Breach tree, and Jado as your atlas master.",
      "Turn the Hiveblood into Wombgifts, and those into catalysts on the Genesis Tree.",
    ],
    doubt:
      "Only 20 maps, by a fast build with both atlas trees done. Catalyst prices move a lot.",
    sources: ["foeCatalysts"],
  },
  {
    id: "ritual",
    // the ones Ritual sells; those for bones come from the Abyss
    goods:
      /^Omen of .*(Erasure|Annulment|Chance|Sanctification|Whittling|the Blessed|Crystallisation|Exaltation|Amelioration|Resurgence|Refreshment|the Ancients|Bartering|Gambling)$/,
    art: "Ritual Tablet",
    name: "Ritual for Omens",
    tier: 15,
    danger: 4,
    start: [2, "divine"],
    startNote: "Freedom of Faith and two omen tablets",
    rate: 17,
    rateNote: "ConquestCapped's range is 10 to 25",
    tablets:
      "Freedom of Faith plus two Ritual Tablets with 50% or more chance for Omens.",
    steps: [
      "Take Reborn in Shadow first on the Ritual tree.",
      "Reroll the Favours, buy Omens and defer the expensive ones.",
      "Judge it after 12 maps or more. The income comes in lumps.",
    ],
    doubt:
      "Its guide asks for capped resistances plus chaos resistance. Farm of Exile logged 46 an hour in city maps, but over 6 maps only. Kami Labs ranks it B.",
    sources: ["ccRitual", "kami", "foeCities"],
  },
  {
    id: "warlords",
    goods: /^Sevira's \w+ Signet$|^Bloodvial of (Komaki|Eldra|Rithva)$/,
    art: "Sevira's Third Signet",
    name: "Beckoned Warlords, for signets",
    tier: 15,
    danger: 3,
    dangerIsGuess: true,
    start: [0, "exalted"],
    after: {
      step: "ch-sevira",
      need: "the endgame story done, up to Sevira",
      tick: "I have beaten Sevira",
    },
    startNote: "an army, which costs gold, and about 7,000 Supplies a castle",
    rate: 9.7,
    rateNote: "ten castles logged, with the maps for Supplies counted in",
    tablets:
      "Three with waystone drop chance: it raises the Supplies a map brings.",
    steps: [
      "Win a crossed swords battle on a tier 15 waystone. Flames make the beacon likelier.",
      "Use Beckon Warlord beside the chests, then take the castle it brings back.",
      "Beckon all three, then beat only the one that pays most. Endgame paths shows which, and how to keep enemies weak.",
      "Don't die inside the castle: that can cost you the signet.",
    ],
    doubt:
      "Claims go from 10 to 34 divines an hour. Since 1.0.1 many players find no beacon after a battle, or one they can't press, and GGG has said nothing about it.",
    sources: ["castles", "ccCastles"],
  },
  {
    id: "expedition-full",
    art: "Expedition Tablet",
    name: "Grand Expedition, fully invested",
    tier: 15,
    danger: 4,
    start: [15, "divine"],
    startNote: "three good Irradiated Tablets",
    rate: 43.6,
    rateNote: "67 maps logged with 127% item rarity on gear",
    tablets: "Three Irradiated Tablets with an additional random Modifier.",
    steps: [
      "Tier 15 waystones with eight mods, for monster effectiveness and rarity.",
      "Costs about 1.9 divine a map, so a few deaths hurt.",
      "Read every Remnant before you chain it.",
    ],
    doubt: "High on every list, and the worst place to be fragile.",
    sources: ["foeExpedition", "kami"],
  },
];

export const LOSING =
  "Losing money right now: Arbiter of Divinity. The Raven Trickster went from a loss of 52 divines an hour to a gain of 29 within ten days, so look at its prices first. Delirium fog is for finished characters.";

/** Highest danger your resistances can take. Unknown ones are left out. */
export function comfort(res: GloamConfig["res"]): {
  limit: number;
  need: Array<{ el: Element; to: number }>;
} {
  // a point or two short is no reason to stay away from a farm
  const below = (n: number) =>
    ELEMENTS.filter((e) => e !== "chaos" && res[e] != null && res[e]! < n - 2);
  const chaos = res.chaos;
  const step = (el: number, ch: number) => [
    ...below(el).map((e) => ({ el: e, to: el })),
    ...(chaos != null && chaos < ch
      ? [{ el: "chaos" as Element, to: ch }]
      : []),
  ];
  const steps = [step(50, -30), step(75, 0), step(75, 30)];
  const at = steps.findIndex((s) => s.length);
  return at < 0 ? { limit: 5, need: [] } : { limit: at + 2, need: steps[at] };
}

/** How far up the tiers your resistances carry you, by the same steps as the farms */
export function xpLimit(res: GloamConfig["res"]): XpLimit | null {
  // chaos alone rarely kills you on the way up
  const { limit, need: short } = comfort({ ...res, chaos: null });
  if (limit > 3 || !short.length) return null;
  const els = short
    .map((n) => n.el)
    .join(", ")
    .replace(/, ([^,]*)$/, " and $1");
  return {
    tier: limit < 3 ? 5 : 10,
    until: `until ${els} ${short.length > 1 ? "are" : "is"} at ${short[0].to}%`,
  };
}

/** everything still missing before a farm of this danger is sensible */
function resNeeds(res: GloamConfig["res"], danger: number) {
  const out: Partial<Record<Element, number>> = {};
  const now = { ...res };
  for (;;) {
    const { limit, need } = comfort(now);
    if (limit >= danger || !need.length) return out;
    for (const n of need) {
      out[n.el] = n.to;
      now[n.el] = n.to;
    }
  }
}

export interface FarmPick {
  farm: Farm;
  /** empty means you can start now */
  blockers: string[];
  startEx: number | null;
  /** divines an hour by today's prices of what it sells */
  rate: number | null;
  /** how far those prices moved since the income was logged */
  moved: number | null;
}

/** prices move more than this in a day, so a budget isn't a hard line */
const NEAR = 1.25;
export function rankFarms(s: {
  tier: number;
  res: GloamConfig["res"];
  budgetEx: number;
  toEx: (amount: number, currency: string) => number | null;
  /** today's exchange prices, when they are there */
  rows?: GoodsRow[];
  /** the steps you ticked on the endgame pages */
  done?: string[];
}): FarmPick[] {
  return FARMS.map((farm) => {
    const blockers: string[] = [];
    if (farm.tier > s.tier) blockers.push(`tier ${farm.tier} waystones`);
    // no waystone at all yet: still in the campaign
    else if (!s.tier) blockers.push("the campaign done");
    if (farm.after && !s.done?.includes(farm.after.step))
      blockers.push(farm.after.need);
    const needs = resNeeds(s.res, farm.danger);
    for (const el of ELEMENTS) {
      if (needs[el] != null) blockers.push(`${needs[el]}% ${el} res`);
    }
    const startEx = s.toEx(...farm.start);
    if (!farm.selfFound && startEx != null && startEx > s.budgetEx * NEAR) {
      blockers.push("a bigger budget");
    }
    const moved = goodsMoved(farm, s.rows ?? []);
    const rate =
      farm.rate &&
      Math.round(farm.rate * (1 + (moved ?? 0) * (farm.share ?? 1)) * 10) / 10;
    return { farm, blockers, startEx, rate, moved };
  }).sort(
    (a, b) =>
      +!!a.blockers.length - +!!b.blockers.length ||
      a.blockers.length - b.blockers.length ||
      (b.rate ?? 0) - (a.rate ?? 0),
  );
}

/** the tier you set, or a guess from your level; 0 means no maps yet */
export const bestTier = (cfg: Pick<GloamConfig, "farmTier" | "level">) =>
  cfg.farmTier ?? Math.max(0, Math.min(15, cfg.level + 1 - tierLevel(1)));

export function rollAdvice(tier: number) {
  if (tier < 6)
    return "Orb of Transmutation and Augmentation are enough up to tier 5.";
  if (tier < 14) return "Use an Orb of Alchemy on every waystone.";
  return "Orb of Alchemy, then Exalted Orbs up to five mods.";
}

export const ageDays = (date: string, now = Date.now()) =>
  Math.max(0, Math.floor((now - Date.parse(date)) / 864e5));
export const ageText = (date: string, now = Date.now()) => {
  const d = ageDays(date, now);
  return d === 0 ? "today" : d === 1 ? "1 day old" : `${d} days old`;
};
/** the newest page decides: past three weeks the whole list needs a fresh look */
export const isStale = (now = Date.now()) =>
  Math.min(...Object.values(SOURCES).map((s) => ageDays(s.date, now))) > 21;

/**
 * What of its goods pays now, the dearest first, and how many kinds bring next to
 * nothing. In divines, like the rows. What is hardly traded next to the rest is left
 * out of the first: its price hangs on a few odd sales.
 */
export function sellsNow(
  farm: Farm,
  rows: Array<Pick<ExchangeRow, "name" | "value" | "volume">>,
  /** a divine in exalted */
  divine: number,
  most = 8,
) {
  const own = rows
    .filter((r) => farm.goods?.test(r.name) && r.value > 0)
    .sort((a, b) => b.value - a.value);
  const busy = Math.max(...own.map((r) => r.volume)) * 0.003;
  const scraps = own.filter((r) => r.value * divine < SCRAP);
  return {
    best: own
      .filter((r) => r.value * divine >= SCRAP && r.volume >= busy)
      .slice(0, most),
    scraps: scraps.length,
  };
}
/** in exalted: one of these is not worth a listing of its own */
export const SCRAP = 2;

/** measured on real trades: smaller moves come and go from day to day */
const NOTABLE = 0.1;
type GoodsRow = Pick<ExchangeRow, "name" | "points" | "volume">;
/**
 * How far the prices of what a farm sells moved since its income was logged, in
 * divines as the income is: -0.2 = 20% less. What more of is traded counts for
 * more. null when nothing much moved or it isn't known.
 */
export function goodsMoved(
  farm: Farm,
  rows: GoodsRow[],
  now = Date.now(),
): number | null {
  if (!farm.goods || farm.rate == null) return null;
  const days = ageDays(SOURCES[farm.sources[0]].date, now);
  let [sum, all] = [0, 0];
  for (const r of rows) {
    const last = r.points.at(-1);
    // the history goes back a week, an older log is held against its first day
    const then = r.points[Math.max(0, r.points.length - 1 - days)];
    if (!farm.goods.test(r.name) || last == null || then == null) continue;
    if (last <= -100 || then <= -100) continue;
    sum += r.volume * Math.log((100 + last) / (100 + then));
    all += r.volume;
  }
  const moved = all ? Math.exp(sum / all) - 1 : 0;
  return days > 0 && Math.abs(moved) >= NOTABLE ? moved : null;
}
