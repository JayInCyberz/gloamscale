// What each page is drawn by; where it stands in the menu is in nav.ts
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

const TABS: Record<string, Component> = {
  home: TabHome,
  character: TabCharacter,
  tree: TabTree,
  xp: TabXp,
  farm: TabFarm,
  market: TabMarket,
  loot: TabLoot,
  regex: TabRegex,
  build: TabBuild,
  health: TabHealth,
  phone: TabPhone,
  setup: TabSetup,
};
export const isTab = (id: string) => id in TABS;
export const tabOf = (id: string): Component => TABS[id] ?? TabHome;
/** these show several pages of one group, and bring the row above them */
export const hasPanes = (id: string) =>
  ["character", "farm", "market"].includes(id);
