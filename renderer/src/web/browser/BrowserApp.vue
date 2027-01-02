<template>
  <div id="app" class="gs-glow font-exo2 text-sm" :class="$style.page">
    <header :class="$style.header" class="gs-bar">
      <wordmark class="text-lg" />
      <nav
        :class="$style.nav"
        class="flex flex-1 flex-wrap gap-1"
        role="tablist"
      >
        <button
          v-for="tab in menu"
          :key="tab.id"
          role="tab"
          :aria-selected="lit === tab.id"
          :class="[$style.tab, { [$style.active]: lit === tab.id }]"
          @click="openArea(tab.id)"
        >
          {{ tab.name
          }}<span v-if="tab.badge" class="tnum ml-1 text-ember-400">{{
            tab.badge
          }}</span>
        </button>
      </nav>
      <button
        class="btn flex items-center gap-2"
        aria-label="Search"
        data-test="find-open"
        @click="finding = true"
      >
        <i class="fas fa-search text-xs text-ember-500" />
        <span :class="$style.word">Search</span>
        <span class="text-gray-500" :class="$style.word">Ctrl + K</span>
      </button>
      <league-picker />
      <char-picker />
      <look-picker />
    </header>
    <p v-if="!connected" :class="$style.gone" role="status">
      Gloamscale isn't running. Start it again and this page comes back by
      itself.
    </p>
    <p v-if="odd" :class="$style.gone" role="status" data-test="odd-paste">
      That isn't an item. In the game hold the cursor on one, press Ctrl + C,
      and paste it here.
    </p>
    <div v-if="finding" :class="$style.find" @click.self="finding = false">
      <find-box @close="finding = false" @opened="finding = false" />
    </div>
    <update-bar />
    <rates-bar v-if="connected" />
    <searches-left v-if="connected" />
    <alert-toast />
    <div :class="$style.main">
      <main v-if="shown === 'item'" class="min-w-0 flex-1 overflow-y-auto">
        <item-sheet :state="state" @act="act" />
      </main>
      <panel-app
        v-if="!cfg.glance && (wide || shown === 'check')"
        in-page
        :class="wide ? $style.side : $style.full"
      />
      <main v-if="shown !== 'check' && shown !== 'item'" :class="$style.body">
        <area-nav v-if="!hasPanes(shown)" class="mb-4" />
        <keep-alive>
          <tab-guard :key="shown" :tab="tabOf(shown)" />
        </keep-alive>
      </main>
    </div>
  </div>
</template>

<script setup lang="ts">
import { followWeights } from "../gloam/use-auto-weights";
import { useMake } from "../gloam/use-make";
import { computed, provide, shallowRef, watch } from "vue";
import ItemSheet from "./ItemSheet.vue";
import { OPEN_ITEM } from "../gloam/open-item";
import { usePanel } from "./use-panel";
import "../app.css";
import { AppConfig, saveConfig } from "../Config";
import { Host } from "../background/IPC";
import { useLeagues } from "../background/Leagues";
import { usePoeninja } from "../background/Prices";
import { useClientLog } from "../client-log/client-log";
import PanelApp from "../panel/PanelApp.vue";
import AreaNav from "../gloam/AreaNav.vue";
import { hasPanes, isTab, tabOf } from "../gloam/tabs";
import { followAddress, useNav } from "../gloam/use-nav";
import Wordmark from "../ui/Wordmark.vue";
import FindBox from "../gloam/FindBox.vue";
import LookPicker from "../gloam/LookPicker.vue";
import LeaguePicker from "../gloam/LeaguePicker.vue";
import CharPicker from "../gloam/CharPicker.vue";
import AlertToast from "../gloam/AlertToast.vue";
import { useSheet } from "../gloam/use-sheet";
import { go, spotOf } from "../gloam/nav";
import { isItemText } from "../gloam/pob";
import { syncLevel } from "../gloam/use-level";
import { followFights } from "../gloam/use-fights";
import RatesBar from "../gloam/RatesBar.vue";
import SearchesLeft from "../gloam/SearchesLeft.vue";
import TabGuard from "../gloam/TabGuard.vue";
import UpdateBar from "../gloam/UpdateBar.vue";

const { queuePricesFetch } = usePoeninja();
useLeagues().load().then(queuePricesFetch);

const connected = Host.connected;
const cfg = computed(() => AppConfig().gloam);

// room for the prices beside the tabs, or a tab of their own
const query = window.matchMedia("(min-width: 1100px)");
const wide = shallowRef(query.matches);
query.addEventListener("change", () => {
  wide.value = query.matches;
});
const { areas, spot, openArea, badgeOf } = useNav();
const front = computed(() =>
  cfg.value.glance
    ? [{ id: "item", name: "Item", badge: 0 }]
    : wide.value
      ? []
      : [{ id: "check", name: "Price check", badge: 0 }],
);
const menu = computed(() => [
  ...front.value,
  { id: "home", name: "Home", badge: 0 },
  ...areas.map((a) => ({
    id: a.id,
    name: a.name,
    badge: badgeOf(a.groups.flatMap((g) => g.pages)),
  })),
]);
function firstTab() {
  const asked = decodeURIComponent(window.location.hash.slice(1));
  if (asked === "health") return asked;
  if (cfg.value.setup === "new") return "setup";
  // reloaded, or opened from a bookmark
  if (isPlace(asked)) return asked;
  if (wide.value) return "home";
  return cfg.value.glance ? "item" : "check";
}
/** the item sheet and the prices have no part in the menu's list */
const isPlace = (key: string) =>
  Boolean(spotOf(key)) ||
  key === "home" ||
  (key === "item" && cfg.value.glance) ||
  (key === "check" && !cfg.value.glance && !wide.value);
followAddress(firstTab(), isPlace);

// every check opens its sheet here, without a click
const { state, act } = usePanel();
// a piece you wear, opened like one you checked
provide(OPEN_ITEM, (text: string) => {
  act({ do: "paste", text });
  cfg.value.tab = "item";
});
watch(
  () => state.value?.at,
  (at, before) => {
    if (!at || !cfg.value.glance || !cfg.value.followChecks) return;
    // the item from before the page was opened is no reason to leave Home
    if (before === undefined && Date.now() - at > 60_000) return;
    // these two ask for the presses themselves
    if (["health", "setup", "phone"].includes(cfg.value.tab)) return;
    // nor do the pieces you read in one after the other
    if (state.value?.readIn) return;
    cfg.value.tab = "item";
  },
);
// readable in the row of browser tabs too
watch([state, () => cfg.value.glance], ([s, glance]) => {
  document.title =
    glance && s?.item
      ? `${[s.label, s.price].filter(Boolean).join(", ") || "Check"}: ${s.item.name}`
      : "Gloamscale";
});
const shown = computed(() =>
  isTab(cfg.value.tab) || front.value.some((f) => f.id === cfg.value.tab)
    ? cfg.value.tab
    : (front.value[0]?.id ?? "home"),
);
/** the button of the menu that is lit */
const lit = computed(() => spot.value?.area.id ?? shown.value);

// search everything
const finding = shallowRef(false);
window.addEventListener("keydown", (e) => {
  if (e.code === "KeyK" && (e.ctrlKey || e.metaKey) && !e.altKey) {
    e.preventDefault();
    finding.value = !finding.value;
  }
});

syncLevel();
followFights();
followWeights();
// a character made from your gear keeps up with your level and panel
useMake();

// a screenshot pasted anywhere on the page is one of the character panel, and
// the text of an item gets its price check here
const { paste } = useSheet();
const typing = (e: ClipboardEvent) =>
  e.target instanceof Element &&
  e.target.closest("input, textarea, [contenteditable]") != null;
/** something else was pasted on the Item page */
const odd = shallowRef(false);
let oddTimer: ReturnType<typeof setTimeout>;
window.addEventListener("paste", (e) => {
  odd.value = false;
  const text = e.clipboardData?.getData("text/plain") ?? "";
  if (!typing(e) && isItemText(text)) {
    e.preventDefault();
    act({ do: "paste", text });
    if (cfg.value.glance) cfg.value.tab = "item";
    return;
  }
  if (paste(e) && cfg.value.tab !== "setup") {
    go({ tab: "character", view: "fix" });
  } else if (!typing(e) && text.trim() && shown.value === "item") {
    odd.value = true;
    clearTimeout(oddTimer);
    oddTimer = setTimeout(() => (odd.value = false), 8000);
  }
});

// your changes here reach the overlay, and the other way round
let timer: ReturnType<typeof setTimeout>;
watch(
  [cfg, () => AppConfig().readClientLog],
  () => {
    clearTimeout(timer);
    timer = setTimeout(saveConfig, 400);
  },
  { deep: true },
);

// maps and levels so far today, then the new lines
const { handleLine } = useClientLog();
let early: string[] | null = [];
Host.onEvent("MAIN->CLIENT::game-log", (e) => {
  if (early) early.push(...e.lines);
  else e.lines.forEach(handleLine);
});
fetch("/status/log")
  .then(async (r) => (await r.json()) as string[])
  .catch(() => [])
  .then((before) => {
    const known = new Set(before);
    [...before, ...early!.filter((l) => !known.has(l))].forEach(handleLine);
    early = null;
  });
</script>

<style lang="postcss" module>
.page {
  @apply text-gray-200;
}
.header {
  @apply flex flex-wrap items-center gap-x-3 px-4;
  @media (max-width: 40rem) {
    @apply gap-x-2;
    select {
      max-width: 9.5rem;
    }
  }
}
/* a narrow window: the tabs get a row of their own */
.nav {
  @media (max-width: 1480px) {
    @apply order-last w-full flex-none;
  }
  @media (max-width: 40rem) {
    @apply flex-nowrap overflow-x-auto;
    scrollbar-width: none;
  }
}
.tab {
  @apply whitespace-nowrap px-1.5 py-3 leading-none text-gray-500;
  flex-shrink: 0;
  border-bottom: 2px solid transparent;

  &:hover {
    @apply text-gray-200;
  }
  &.active {
    @apply border-ember-500 text-gray-100;
    background: linear-gradient(transparent, rgb(var(--e-500) / 0.14));
  }
}
.word {
  @media (max-width: 40rem) {
    display: none;
  }
}
.gone {
  @apply border-b border-gray-700 bg-gray-900 px-4 py-2 text-ember-400;
}
.find {
  position: fixed;
  inset: 0;
  z-index: 40;
  display: flex;
  align-items: flex-start;
  justify-content: center;
  padding: 12vh 1rem 1rem;
  background: rgb(var(--g-900) / 0.7);
}
.main {
  @apply flex min-h-0 flex-1;
}
.side {
  width: 26rem;
  flex-shrink: 0;
  @apply border-r border-gray-700;
}
.full {
  flex: 1;
  min-width: 0;
}
.body {
  container: page / inline-size;
  @apply min-w-0 flex-1 overflow-y-auto p-4;
  > * {
    max-width: 120rem;
  }
}
</style>
