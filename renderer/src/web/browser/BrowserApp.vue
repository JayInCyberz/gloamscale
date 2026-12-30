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
      <button
        class="btn flex items-center gap-2"
        data-test="find-open"
        @click="finding = true"
      >
        <i class="fas fa-search text-xs text-ember-500" />Search
        <span class="text-gray-500">Ctrl + K</span>
      </button>
      <league-picker />
      <char-picker />
      <look-picker />
    </header>
    <p v-if="!connected" :class="$style.gone" role="status">
      Gloamscale isn't running. Start it again and this page comes back by
      itself.
    </p>
    <div v-if="finding" :class="$style.find" @click.self="finding = false">
      <find-box @close="finding = false" @opened="finding = false" />
    </div>
    <update-bar />
    <rates-bar v-if="connected" />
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
          <tab-guard :key="shown" :tab="current!" />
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
import { tabsWith } from "../gloam/tabs";
import Wordmark from "../ui/Wordmark.vue";
import FindBox from "../gloam/FindBox.vue";
import LookPicker from "../gloam/LookPicker.vue";
import LeaguePicker from "../gloam/LeaguePicker.vue";
import CharPicker from "../gloam/CharPicker.vue";
import AlertToast from "../gloam/AlertToast.vue";
import { useSheet } from "../gloam/use-sheet";
import { go } from "../gloam/nav";
import { syncLevel } from "../gloam/use-level";
import RatesBar from "../gloam/RatesBar.vue";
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
const tabs = computed(() => {
  const all = tabsWith(cfg.value.tab);
  return cfg.value.glance
    ? [{ id: "item", name: "Item" }, ...all]
    : wide.value
      ? all
      : [{ id: "check", name: "Price check" }, ...all];
});
function firstTab() {
  if (window.location.hash === "#health") return "health";
  if (cfg.value.setup === "new") return "setup";
  if (wide.value) return "home";
  return cfg.value.glance ? "item" : "check";
}
cfg.value.tab = firstTab();

// every check opens its sheet here, without a click
const { state, act } = usePanel();
watch(
  () => state.value?.at,
  (at, before) => {
    if (!at || !cfg.value.glance || !cfg.value.followChecks) return;
    // the item from before the page was opened is no reason to leave Home
    if (before === undefined && Date.now() - at > 60_000) return;
    // these two ask for the presses themselves
    if (["health", "setup", "phone"].includes(cfg.value.tab)) return;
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
  () => tabsWith(shown.value).find((t) => t.id === shown.value)?.component,
);

// search everything
const finding = shallowRef(false);
window.addEventListener("keydown", (e) => {
  if (e.code === "KeyK" && (e.ctrlKey || e.metaKey) && !e.altKey) {
    e.preventDefault();
    finding.value = !finding.value;
  }
});

syncLevel();

// a screenshot pasted anywhere on the page is one of the character panel
const { paste } = useSheet();
window.addEventListener("paste", (e) => {
  if (paste(e) && cfg.value.tab !== "setup") {
    go({ tab: "character", view: "fix" });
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
}
/* a narrow window: the tabs get a row of their own */
.nav {
  @media (max-width: 1480px) {
    @apply order-last w-full flex-none;
  }
}
.tab {
  @apply whitespace-nowrap px-1.5 py-3 leading-none text-gray-500;
  border-bottom: 2px solid transparent;

  &:hover {
    @apply text-gray-200;
  }
  &.active {
    @apply border-ember-500 text-gray-100;
    background: linear-gradient(transparent, rgb(var(--e-500) / 0.14));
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
