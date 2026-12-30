// Which part of a tab is open. Each window has its own, and it isn't saved.
import { reactive } from "vue";
import { AppConfig } from "../Config";

export const views = reactive({
  character: "fix" as
    | "fix"
    | "whatif"
    | "gems"
    | "patch"
    | "play"
    | "deaths"
    | "goal"
    | "craft"
    | "log"
    | "build"
    | "damage",
  farm: "where" as "where" | "atlas" | "tablets" | "bosses" | "pace" | "ritual",
  market: "flips" as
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
export interface PaneGroup {
  name: string;
  /** the first is the main one; on a wide window the others stand beside it */
  panes: Array<{ id: string; name: string; badge?: number }>;
}
/** The pages of the big tabs, those you use together in one place */
export const PAGES = {
  character: [
    {
      name: "Upgrades",
      panes: [
        { id: "fix", name: "What to fix" },
        { id: "goal", name: "Upgrade goals" },
        { id: "whatif", name: "Gear what-if" },
        { id: "damage", name: "Your damage" },
      ],
    },
    {
      name: "Build",
      panes: [
        { id: "build", name: "Build checklist" },
        { id: "gems", name: "Gems and jewels" },
        { id: "patch", name: "After a patch" },
      ],
    },
    {
      name: "Craft",
      panes: [
        { id: "craft", name: "Craft a piece" },
        { id: "log", name: "Crafting log" },
      ],
    },
    {
      name: "Play",
      panes: [
        { id: "play", name: "How to play" },
        { id: "deaths", name: "Deaths" },
      ],
    },
  ],
  farm: [
    {
      name: "Where to farm",
      panes: [
        { id: "where", name: "Farms" },
        { id: "tablets", name: "Tablets" },
      ],
    },
    { name: "Atlas tree", panes: [{ id: "atlas", name: "Atlas tree" }] },
    {
      name: "Bosses and Ritual",
      panes: [
        { id: "bosses", name: "Bosses" },
        { id: "ritual", name: "Ritual" },
      ],
    },
    {
      name: "Profit per hour",
      panes: [{ id: "pace", name: "Profit per hour" }],
    },
  ],
  market: [
    {
      name: "Sell",
      panes: [
        { id: "selling", name: "Selling" },
        { id: "sold", name: "Sold" },
        { id: "checked", name: "Checked" },
        { id: "buyers", name: "Buyers" },
      ],
    },
    {
      name: "Prices",
      panes: [
        { id: "prices", name: "Prices" },
        { id: "movers", name: "Trends" },
        { id: "alerts", name: "Alerts" },
      ],
    },
    {
      name: "Deals",
      panes: [
        { id: "flips", name: "Flips" },
        { id: "bargains", name: "Bargains" },
      ],
    },
    { name: "Stash", panes: [{ id: "stash", name: "Stash" }] },
  ],
} satisfies Record<string, PaneGroup[]>;
/** what a page was or is called on its own button, for the search */
export const labelOf = (to: Place): string =>
  "view" in to
    ? (PAGES[to.tab]
        .flatMap((g) => g.panes.map((p) => ({ ...p, group: g.name })))
        .filter((p) => p.id === to.view)
        .map((p) => `${p.group} ${p.name}`)[0] ?? "")
    : "";

/** What a page should open with: a name to look for, a boss or a farm */
export const wanted = reactive({
  price: "",
  boss: "",
  farm: "",
  sold: "",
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
  if (what && "view" in to) {
    if (to.view === "prices") wanted.price = what;
    if (to.view === "bosses") wanted.boss = what;
    if (to.view === "where") wanted.farm = what;
    if (to.view === "sold") wanted.sold = what;
    wanted.asked += 1;
  }
  go(to);
}
