// Which part of a tab is open. Each window has its own, and it isn't saved.
import { reactive } from "vue";
import { AppConfig } from "../Config";

export const views = reactive({
  character: "fix" as "fix" | "craft" | "build",
  farm: "where" as "where" | "atlas" | "tablets" | "bosses" | "pace" | "ritual",
  market: "flips" as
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
export type Place =
  | { tab: "farm"; view: (typeof views)["farm"] }
  | { tab: "market"; view: (typeof views)["market"] }
  | { tab: "character"; view: (typeof views)["character"] }
  | {
      tab:
        | "home"
        | "tree"
        | "xp"
        | "loot"
        | "regex"
        | "build"
        | "health"
        | "setup";
    };

export function go(to: Place) {
  if (to.tab === "character") views.character = to.view;
  if (to.tab === "farm") views.farm = to.view;
  if (to.tab === "market") views.market = to.view;
  AppConfig().gloam.tab = to.tab;
}
