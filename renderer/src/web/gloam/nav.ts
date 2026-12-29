// Which part of a tab is open. Each window has its own, and it isn't saved.
import { reactive } from "vue";
import { AppConfig } from "../Config";

export const views = reactive({
  farm: "where" as "where" | "tablets" | "bosses" | "pace",
  market: "flips" as
    "selling" | "flips" | "prices" | "movers" | "watch" | "alerts" | "checked",
});
export type Place =
  | { tab: "farm"; view: (typeof views)["farm"] }
  | { tab: "market"; view: (typeof views)["market"] }
  | { tab: "character" | "tree" | "xp" | "loot" | "regex" | "build" };

export function go(to: Place) {
  if (to.tab === "farm") views.farm = to.view;
  if (to.tab === "market") views.market = to.view;
  AppConfig().gloam.tab = to.tab;
}
