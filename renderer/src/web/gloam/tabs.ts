import type { Component } from "vue";
import TabXp from "./TabXp.vue";
import TabMarket from "./TabMarket.vue";
import TabRegex from "./TabRegex.vue";
import TabBuild from "./TabBuild.vue";
import TabFarm from "./TabFarm.vue";
import TabCharacter from "./TabCharacter.vue";
import TabTree from "./TabTree.vue";
import TabLoot from "./TabLoot.vue";

export const TABS: Array<{
  id: string;
  name: string;
  icon: string;
  component: Component;
}> = [
  {
    id: "character",
    name: "Character",
    icon: "fa-user",
    component: TabCharacter,
  },
  { id: "tree", name: "Tree", icon: "fa-project-diagram", component: TabTree },
  { id: "xp", name: "XP", icon: "fa-chart-line", component: TabXp },
  { id: "farm", name: "Farm", icon: "fa-map", component: TabFarm },
  { id: "market", name: "Market", icon: "fa-coins", component: TabMarket },
  { id: "loot", name: "Loot", icon: "fa-gem", component: TabLoot },
  { id: "regex", name: "Regex", icon: "fa-filter", component: TabRegex },
  {
    id: "build",
    name: "Priorities",
    icon: "fa-sliders-h",
    component: TabBuild,
  },
];
