// Which part of a tab is open. Each window has its own, and it isn't saved.
import { reactive } from "vue";
import { AppConfig } from "../Config";

export const views = reactive({
  character: "fix" as
    "fix" | "whatif" | "gems" | "play" | "deaths" | "goal" | "craft" | "build",
  craft: "plan" as "plan" | "log",
  farm: "where" as "where" | "atlas" | "tablets" | "bosses" | "pace" | "ritual",
  market: "flips" as
    | "bargains"
    | "selling"
    | "stash"
    | "flips"
    | "prices"
    | "movers"
    | "watch"
    | "alerts"
    | "checked"
    | "buyers",
});
/** What a page should open with: a name to look for, a boss or a farm */
export const wanted = reactive({ price: "", boss: "", farm: "" });
export type Place =
  | { tab: "farm"; view: (typeof views)["farm"] }
  | { tab: "market"; view: (typeof views)["market"] }
  | {
      tab: "character";
      view: (typeof views)["character"];
      part?: (typeof views)["craft"];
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
    if (to.view === "craft" && to.part) views.craft = to.part;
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
  }
  go(to);
}
