<template>
  <div id="app" class="font-exo2 text-sm" :class="$style.page">
    <header :class="$style.header">
      <span class="font-poe-sc text-lg leading-none text-ember-400"
        >Gloamscale</span
      >
      <nav class="flex flex-1 flex-wrap gap-1" role="tablist">
        <button
          v-for="tab in tabs"
          :key="tab.id"
          role="tab"
          :aria-selected="shown === tab.id"
          :class="[$style.tab, { [$style.active]: shown === tab.id }]"
          @click="cfg.tab = tab.id"
        >
          {{ tab.name }}
        </button>
      </nav>
      <league-picker />
      <char-picker />
    </header>
    <p v-if="!connected" :class="$style.gone" role="status">
      Gloamscale isn't running. Start it again and this page comes back by
      itself.
    </p>
    <update-bar />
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
        <keep-alive>
          <component :is="current" />
        </keep-alive>
      </main>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, shallowRef, watch } from "vue";
import ItemSheet from "./ItemSheet.vue";
import { usePanel } from "./use-panel";
import "../app.css";
import { AppConfig, saveConfig } from "../Config";
import { Host } from "../background/IPC";
import { useLeagues } from "../background/Leagues";
import { usePoeninja } from "../background/Prices";
import { useClientLog } from "../client-log/client-log";
import PanelApp from "../panel/PanelApp.vue";
import { TABS } from "../gloam/tabs";
import LeaguePicker from "../gloam/LeaguePicker.vue";
import CharPicker from "../gloam/CharPicker.vue";
import AlertToast from "../gloam/AlertToast.vue";
import { useSheet } from "../gloam/use-sheet";
import { go } from "../gloam/nav";
import { syncLevel } from "../gloam/use-level";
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
const tabs = computed(() =>
  cfg.value.glance
    ? [{ id: "item", name: "Item" }, ...TABS]
    : wide.value
      ? TABS
      : [{ id: "check", name: "Price check" }, ...TABS],
);
cfg.value.tab =
  window.location.hash === "#health"
    ? "health"
    : wide.value
      ? "home"
      : cfg.value.glance
        ? "item"
        : "check";

// every check opens its sheet here, without a click
const { state, act } = usePanel();
watch(
  () => state.value?.at,
  (at, before) => {
    if (!at || !cfg.value.glance || !cfg.value.followChecks) return;
    // the item from before the page was opened is no reason to leave Home
    if (before === undefined && Date.now() - at > 60_000) return;
    // the check-up asks for these presses itself
    if (cfg.value.tab === "health") return;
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
  tabs.value.some((t) => t.id === cfg.value.tab)
    ? cfg.value.tab
    : tabs.value[0].id,
);
const current = computed(
  () => TABS.find((t) => t.id === shown.value)?.component,
);

syncLevel();

// a screenshot pasted anywhere on the page is one of the character panel
const { paste } = useSheet();
window.addEventListener("paste", (e) => {
  if (paste(e)) go({ tab: "character", view: "fix" });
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
  @apply bg-gray-800 text-gray-200;
}
.header {
  @apply flex flex-wrap items-center gap-x-4 border-b border-gray-700 bg-gray-900 px-4;
}
.tab {
  @apply whitespace-nowrap px-2 py-3 leading-none text-gray-500;
  border-bottom: 2px solid transparent;

  &:hover {
    @apply text-gray-200;
  }
  &.active {
    @apply border-ember-500 text-gray-100;
  }
}
.gone {
  @apply border-b border-gray-700 bg-gray-900 px-4 py-2 text-ember-400;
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
  @apply min-w-0 flex-1 overflow-y-auto p-4;
  > * {
    max-width: 64rem;
  }
}
</style>
