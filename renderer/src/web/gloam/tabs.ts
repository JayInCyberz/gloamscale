import type { Component } from "vue";
import TabHome from "./TabHome.vue";
import TabXp from "./TabXp.vue";
import TabMarket from "./TabMarket.vue";
import TabRegex from "./TabRegex.vue";
import TabBuild from "./TabBuild.vue";
import TabFarm from "./TabFarm.vue";
import TabCharacter from "./TabCharacter.vue";
import TabTree from "./TabTree.vue";
import TabLoot from "./TabLoot.vue";
import TabHealth from "./TabHealth.vue";
import TabPhone from "./TabPhone.vue";
import TabSetup from "./TabSetup.vue";

export interface Tab {
  id: string;
  name: string;
  icon: string;
  component: Component;
  /** only its icon in the menu bar */
  small?: boolean;
}
export const TABS: Tab[] = [
  { id: "home", name: "Home", icon: "fa-home", component: TabHome },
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
  { id: "loot", name: "Loot", icon: "fa-gem", component: TabLoot, small: true },
  {
    id: "regex",
    name: "Regex",
    icon: "fa-filter",
    component: TabRegex,
    small: true,
  },
  {
    id: "build",
    name: "Priorities",
    icon: "fa-sliders-h",
    component: TabBuild,
    small: true,
  },
  {
    id: "health",
    name: "Check-up",
    icon: "fa-stethoscope",
    component: TabHealth,
    small: true,
  },
];

const SETUP: Tab = {
  id: "setup",
  name: "Setup",
  icon: "fa-magic",
  component: TabSetup,
};
const PHONE: Tab = {
  id: "phone",
  name: "Phone",
  icon: "fa-mobile-alt",
  component: TabPhone,
};
/** Setup and Phone have a place in the row only while they are open */
export const tabsWith = (open: string) =>
  open === SETUP.id
    ? [SETUP, ...TABS]
    : open === PHONE.id
      ? [...TABS, PHONE]
      : TABS;
