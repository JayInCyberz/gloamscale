// Which part of a tab is open. Each window has its own, and it isn't saved.
import { reactive } from "vue";
import { AppConfig } from "../Config";

export const views = reactive({
  character: "fix" as
    | "fix"
    | "ask"
    | "whatif"
    | "gems"
    | "patch"
    | "play"
    | "deaths"
    | "goal"
    | "craft"
    | "log"
    | "build"
    | "planner"
    | "ideas"
    | "why"
    | "rules"
    | "damage",
  farm: "where" as
    "where" | "paths" | "atlas" | "tablets" | "bosses" | "pace" | "ritual",
  market: "selling" as
    | "bargains"
    | "selling"
    | "sold"
    | "stash"
    | "flips"
    | "prices"
    | "movers"
    | "alerts"
    | "checked"
    | "buyers",
});
/** One page of the app; the same name stands in the menu, on Home and in the search */
export interface Page {
  /** "market/flips", or "tree" for a page that is a tab of its own; also what
   * the address of the browser page ends in */
  key: string;
  to: Place;
  name: string;
  hint: string;
  /** other words that should find it */
  also?: string;
  /** takes the whole width of the window */
  wide?: true;
}
/** Pages you use together. The first is the main one; on a wide window another
 * one stands beside it */
export interface Group {
  name: string;
  pages: Page[];
}
/** A button of the menu */
export interface Area {
  id: string;
  name: string;
  icon: string;
  groups: Group[];
}

export const keyOf = (to: Place): string =>
  "view" in to ? `${to.tab}/${to.view}` : to.tab;
const page = (to: Place, name: string, hint: string, also?: string): Page => ({
  key: keyOf(to),
  to,
  name,
  hint,
  ...(also && { also }),
});
const character = (view: (typeof views)["character"], ...a: Words) =>
  page({ tab: "character", view }, ...a);
const farm = (view: (typeof views)["farm"], ...a: Words) =>
  page({ tab: "farm", view }, ...a);
const market = (view: (typeof views)["market"], ...a: Words) =>
  page({ tab: "market", view }, ...a);
type Words = [name: string, hint: string, also?: string];

/** Every page there is, by where it stands in the menu */
export const AREAS: Area[] = [
  {
    id: "character",
    name: "Character",
    icon: "fa-user",
    groups: [
      {
        name: "Upgrades",
        pages: [
          character(
            "fix",
            "What to fix",
            "gear and skills, what to change first",
            "what to buy spend money shopping list upgrade best",
          ),
          character(
            "ask",
            "What's wrong?",
            "type what goes wrong, and see what to change",
            "ask help problem lacking short of mana dying slow missing fix advice question",
          ),
          character(
            "goal",
            "Upgrade goals",
            "what to save for, and how long it takes",
          ),
          character(
            "whatif",
            "Gear what-if",
            "swap several pieces on a copy and see what changes",
          ),
          character(
            "damage",
            "Your damage",
            "every skill, your minions, and which mod adds most",
            "dps",
          ),
        ],
      },
      {
        name: "Build",
        pages: [
          {
            ...character(
              "planner",
              "Build planner",
              "make or paste a build, see it as in the game, and how to get each piece",
              "bis best in slot craft path paper doll inventory pob export create own build",
            ),
            wide: true,
          },
          character(
            "ideas",
            "Builds to try",
            "builds few people play that still work, and other skills for your gear",
            "off meta offmeta unusual fun reroll new class league starter ideas",
          ),
          character(
            "build",
            "Build checklist",
            "you beside the build you follow",
          ),
          character(
            "gems",
            "Gems and jewels",
            "gems, runes, jewels, coins and the point on your amulet, best first",
            "support rune soul core idol socket anoint instil emotions amulet notable catalyst ring quality gemcutter's prism prospero coin",
          ),
          character(
            "patch",
            "After a patch",
            "what a game update changed for you",
            "patch notes update nerf buff hotfix version",
          ),
        ],
      },
      {
        name: "Passive tree",
        pages: [
          page({ tab: "tree" }, "Passive tree", "your points beside a build"),
        ],
      },
      {
        name: "Craft",
        pages: [
          character(
            "craft",
            "Craft a piece",
            "from a bare base, next to the price of buying one",
          ),
          character(
            "log",
            "Crafting log",
            "what you spent and what it sold for",
          ),
        ],
      },
      {
        name: "Play",
        pages: [
          character(
            "play",
            "How to play",
            "skill order in maps and on bosses, weapon swaps",
          ),
          character(
            "why",
            "Why it works",
            "what each skill, support, passive and item of a build is there for",
            "explain logic reason synergy understand learn",
          ),
          character(
            "rules",
            "How the game works",
            "the rules of damage, ailments and defence, with examples",
            "mechanics learn guide increased more crit armour evasion freeze shock",
          ),
          character(
            "deaths",
            "Deaths",
            "what keeps killing you, and the cheapest fix",
          ),
        ],
      },
      {
        name: "Priorities",
        pages: [
          page(
            { tab: "build" },
            "Priorities",
            "your main skill, resistances, budget, and what counts in a price check",
          ),
        ],
      },
    ],
  },
  {
    id: "farm",
    name: "Farm",
    icon: "fa-map",
    groups: [
      {
        name: "Where to farm",
        pages: [
          farm("where", "Where to farm", "for your tier and budget"),
          farm("tablets", "Tablets", "which lines to keep"),
        ],
      },
      {
        name: "Endgame paths",
        pages: [
          farm(
            "paths",
            "Endgame paths",
            "what to focus on, Doryani or Hilda, the hives and the rest, and why",
            "jado atlas masters hive progression order focus choose league mechanic",
          ),
        ],
      },
      {
        name: "Atlas tree",
        pages: [farm("atlas", "Atlas tree", "next points for your farm")],
      },
      {
        name: "Bosses and Ritual",
        pages: [
          farm("bosses", "Bosses", "deadly attacks and how to avoid them"),
          farm("ritual", "Ritual", "which favour to take or defer"),
        ],
      },
      {
        name: "Profit per hour",
        pages: [
          farm(
            "pace",
            "Profit per hour",
            "time a session, then save its recap",
          ),
        ],
      },
      {
        name: "XP and campaign",
        pages: [
          page(
            { tab: "xp" },
            "XP and campaign",
            "which tier to run, and free bonuses you may have missed",
          ),
        ],
      },
    ],
  },
  {
    id: "market",
    name: "Market",
    icon: "fa-coins",
    groups: [
      {
        name: "Sell",
        pages: [
          market(
            "selling",
            "Selling",
            "your listings, and what to reprice",
            "checked listed filter by type sold history mark",
          ),
          market(
            "sold",
            "Sold",
            "search what you sold, or add a sale",
            "sales history items type in enter",
          ),
          market("checked", "Checked", "the items you price checked"),
          market(
            "buyers",
            "Buyers",
            "whispers over the game, answered with one press",
          ),
        ],
      },
      {
        name: "Prices",
        pages: [
          market("prices", "Prices", "currency, runes and more"),
          market("movers", "Trends", "sell now or hold, with a chart"),
          market("alerts", "Alerts", "tell me when a price gets there"),
        ],
      },
      {
        name: "Deals",
        pages: [
          market("flips", "Flips", "currency trades sized to your money"),
          market("bargains", "Bargains", "underpriced items to flip or wear"),
        ],
      },
      {
        name: "Stash",
        pages: [
          market("stash", "Stash value", "count a tab, one press per stack"),
        ],
      },
    ],
  },
  {
    id: "loot",
    name: "Loot",
    icon: "fa-gem",
    groups: [
      {
        name: "Loot filter",
        pages: [page({ tab: "loot" }, "Loot filter", "from live prices")],
      },
      {
        name: "Regex",
        pages: [
          page(
            { tab: "regex" },
            "Regex",
            "search text for stash, vendor and maps",
          ),
        ],
      },
    ],
  },
  {
    id: "setup",
    name: "Setup",
    icon: "fa-wrench",
    groups: [
      {
        name: "Check-up",
        pages: [
          page(
            { tab: "health" },
            "Check-up",
            "test every part, report a problem, save a backup",
          ),
        ],
      },
      {
        name: "First steps",
        pages: [
          page(
            { tab: "setup" },
            "First steps",
            "league, character, keys and filter, one by one",
            "setup",
          ),
        ],
      },
      {
        name: "Phone",
        pages: [
          page(
            { tab: "phone" },
            "Phone",
            "the item sheet and your listings, on your phone at home",
          ),
        ],
      },
    ],
  },
];

const EVERY = AREAS.flatMap((area) =>
  area.groups.flatMap((group) =>
    group.pages.map((page) => ({ area, group, page })),
  ),
);
/** Where a page stands in the menu; undefined for Home and the item sheet */
export const spotOf = (key: string) => EVERY.find((e) => e.page.key === key);

/** "Market, Deals, Flips", as the menu has it */
export function pathOf(key: string): string {
  const at = spotOf(key);
  return at
    ? [...new Set([at.area.name, at.group.name, at.page.name])].join(", ")
    : "";
}

/** The picture beside each page on Home: an item that belongs to what it does */
export const PAGE_ART: Record<string, string> = {
  "character/fix": "Assassin Garb",
  "character/ask": "Uncut Spirit Gem",
  "character/goal": "Mirror of Kalandra",
  "character/whatif": "Sapphire Ring",
  "character/damage": "Glass Shank",
  "character/planner": "Hexed Blade",
  "character/build": "Hinekora's Lock",
  "character/gems": "Uncut Skill Gem",
  "character/patch": "Arcanist's Etcher",
  "tree": "Diamond",
  "character/craft": "Orb of Alchemy",
  "character/log": "Blacksmith's Whetstone",
  "character/ideas": "Orb of Chance",
  "character/why": "Uncut Support Gem",
  "character/rules": "Scroll of Wisdom",
  "character/play": "Thawing Charm",
  "character/deaths": "Lesser Life Flask",
  "build": "Orb of Augmentation",
  "farm/where": "Waystone (Tier 15)",
  "farm/paths": "Breachstone",
  "farm/atlas": "Overseer Tablet",
  "farm/bosses": "Origin Core",
  "farm/ritual": "An Audience with the King",
  "farm/pace": "Exalted Orb",
  "xp": "Waystone (Tier 1)",
  "market/selling": "Divine Orb",
  "market/sold": "Regal Orb",
  "market/buyers": "Chaos Orb",
  "market/prices": "Orb of Transmutation",
  "market/alerts": "Orb of Chance",
  "market/flips": "Gemcutter's Prism",
  "market/bargains": "Fracturing Orb",
  "farm/tablets": "Breach Tablet",
  "market/checked": "Scroll of Wisdom",
  "market/movers": "Omen of Light",
  "market/stash": "Glassblower's Bauble",
  "loot": "Perfect Jeweller's Orb",
  "regex": "Ritual Tablet",
  "health": "Scroll of Wisdom",
  "setup": "Artificer's Orb",
  "phone": "Vaal Orb",
};

/** The pages offered on Home: pinned ones, then those you used last, and a few
 * to begin with while there are none */
const STARTERS = [
  "character/fix",
  "market/selling",
  "farm/where",
  "loot",
  "tree",
  "character/craft",
];
export function quickPages(pins: string[], recent: string[], most = 6): Page[] {
  const pinned = [...new Set(pins)].filter(spotOf);
  const rest = [...recent, ...STARTERS].filter(
    (k) => spotOf(k) && !pinned.includes(k),
  );
  return [
    ...pinned,
    ...[...new Set(rest)].slice(0, Math.max(0, most - pinned.length)),
  ].map((k) => spotOf(k)!.page);
}

/** What a page should open with: a name to look for, a boss or a farm */
export const wanted = reactive({
  /** the slot to open Craft a piece on, once */
  craft: "",
  price: "",
  boss: "",
  farm: "",
  path: "",
  /** the atlas tree to show, a TreeId */
  tree: "",
  sold: "",
  rule: "",
  /** a passive point to find on the tree */
  passive: "",
  /** a unique to try on */
  tryOn: "",
  /** what you typed on What's wrong? */
  ask: "",
  asked: 0,
});
export type Place =
  | { tab: "farm"; view: (typeof views)["farm"] }
  | { tab: "market"; view: (typeof views)["market"] }
  | {
      tab: "character";
      view: (typeof views)["character"];
    }
  | {
      tab:
        | "home"
        | "tree"
        | "xp"
        | "loot"
        | "regex"
        | "build"
        | "health"
        | "phone"
        | "setup";
    };

export function go(to: Place) {
  if (to.tab === "character") {
    views.character = to.view;
  }
  if (to.tab === "farm") views.farm = to.view;
  if (to.tab === "market") views.market = to.view;
  AppConfig().gloam.tab = to.tab;
}

/** Goes there with one thing already open */
export function show(to: Place, what?: string) {
  if (what && to.tab === "tree") {
    wanted.passive = what;
    wanted.asked += 1;
  }
  if (what && "view" in to) {
    if (to.view === "prices") wanted.price = what;
    if (to.view === "bosses") wanted.boss = what;
    if (to.view === "where") wanted.farm = what;
    if (to.view === "paths") wanted.path = what;
    if (to.view === "sold") wanted.sold = what;
    if (to.view === "rules") wanted.rule = what;
    if (to.view === "ask") wanted.ask = what;
    if (to.view === "craft") wanted.craft = what;
    if (to.view === "whatif") wanted.tryOn = what;
    wanted.asked += 1;
  }
  go(to);
}
