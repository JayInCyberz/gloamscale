<template>
  <Widget
    :config="config"
    :removable="false"
    :inline-edit="false"
    readonly
    :actions="false"
    move-handles="corners"
  >
    <div ref="box" :class="$style.hub" class="gs-frame" data-test="hub">
      <header
        :class="$style.header"
        class="gs-bar"
        title="Drag to move. Double-click here to put it back."
        @pointerdown="grab"
        @dblclick.self="putBack"
      >
        <wordmark class="text-lg" />
        <nav class="order-last flex w-full gap-1" role="tablist">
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
        <league-picker class="ml-auto" />
        <char-picker />
        <look-picker />
        <label
          @pointerdown.stop
          :class="$style.look"
          title="Transparency of the overlay"
        >
          <i class="fas fa-adjust" />
          <input
            v-model.number="cfg.opacity"
            type="range"
            min="0.3"
            max="1"
            step="0.05"
            aria-label="Transparency of the overlay"
          />
        </label>
        <button
          :class="$style.out"
          title="Search everything"
          data-test="hub-find"
          @click="find"
        >
          <i class="fas fa-search" />
        </button>
        <button
          :class="$style.out"
          title="Open in browser"
          @click="openBrowser"
        >
          <i class="fas fa-globe" />
        </button>
        <button
          :class="$style.out"
          title="Show prices in their own window"
          @click="openPanel"
        >
          <i class="fas fa-external-link-alt" />
        </button>
        <button :class="$style.close" title="Close" @click="close">
          <i class="fas fa-times" />
        </button>
      </header>
      <update-bar />
      <rates-bar
        v-if="shownNow && (cfg.tab === 'home' || cfg.tab === 'market')"
      />
      <div :class="$style.body">
        <area-nav v-if="!hasPanes(shown)" class="mb-4" />
        <keep-alive>
          <tab-guard :key="shown" :tab="tabOf(shown)" />
        </keep-alive>
      </div>
    </div>
  </Widget>
</template>

<script lang="ts">
import type { WidgetSpec } from "../overlay/interfaces";
import type { Anchor, Widget as IWidget } from "../overlay/widgets";

export interface HubWidget extends IWidget {
  anchor: Anchor;
}

let started = false;

export default {
  widget: {
    type: "gloam-hub",
    instances: "single",
    initInstance: (): HubWidget => ({
      wmId: 0,
      wmType: "gloam-hub",
      wmTitle: "Gloamscale",
      wmWants: "show",
      wmZorder: 5,
      wmFlags: ["invisible-on-blur", "menu::skip"],
      anchor: { pos: "tc", x: 50, y: 15 },
    }),
  } satisfies WidgetSpec,
};
</script>

<script setup lang="ts">
import { computed, inject, shallowRef, watch } from "vue";
import Widget from "../overlay/Widget.vue";
import type { WidgetManager } from "../overlay/interfaces";
import { AppConfig, saveConfig } from "../Config";
import { syncLevel } from "./use-level";
import { usePoeninja } from "../background/Prices";
import AreaNav from "./AreaNav.vue";
import { hasPanes, isTab, tabOf } from "./tabs";
import { useNav } from "./use-nav";
import Wordmark from "../ui/Wordmark.vue";
import LookPicker from "./LookPicker.vue";
import LeaguePicker from "./LeaguePicker.vue";
import CharPicker from "./CharPicker.vue";
import RatesBar from "./RatesBar.vue";
import TabGuard from "./TabGuard.vue";
import UpdateBar from "./UpdateBar.vue";
import { startDrag } from "./drag";
import { openBrowser, openPanel } from "./live";

const props = defineProps<{ config: HubWidget }>();
const wm = inject<WidgetManager>("wm")!;
const cfg = computed(() => AppConfig().gloam);
const { areas, spot, openArea, badgeOf } = useNav();
const menu = computed(() => [
  { id: "home", name: "Home", badge: 0 },
  ...areas.map((a) => ({
    id: a.id,
    name: a.name,
    badge: badgeOf(a.groups.flatMap((g) => g.pages)),
  })),
]);
const shown = computed(() => (isTab(cfg.value.tab) ? cfg.value.tab : "home"));
/** the button of the menu that is lit */
const lit = computed(() => spot.value?.area.id ?? shown.value);

// every start begins with what to do next
if (!started) {
  started = true;
  cfg.value.tab = "home";
  props.config.wmWants = "show";
}

syncLevel();

const { queuePricesFetch } = usePoeninja();
const shownNow = computed(
  () => wm.active.value && props.config.wmWants === "show",
);
watch(
  shownNow,
  (open) => {
    if (open) queuePricesFetch();
  },
  { immediate: true },
);

const box = shallowRef<HTMLElement | null>(null);
function grab(e: PointerEvent) {
  if (!box.value) return;
  startDrag(
    e,
    box.value,
    ({ x, y }) => Object.assign(props.config.anchor, { pos: "tl", x, y }),
    saveConfig,
    240,
  );
}

function putBack() {
  Object.assign(props.config.anchor, { pos: "tc", x: 50, y: 15 });
  saveConfig();
}

function find() {
  const w = AppConfig().widgets.find((x) => x.wmType === "gloam-find");
  if (w) wm.show(w.wmId);
}

function close() {
  wm.hide(props.config.wmId);
}
</script>

<style lang="postcss" module>
.hub {
  width: 58rem;
  max-height: 78vh;
  @apply flex flex-col rounded border border-gray-700 text-gray-200;
  box-shadow: 0 1rem 3rem rgba(0, 0, 0, 0.6);
}
.header {
  cursor: move;
  touch-action: none;
  @apply flex flex-wrap items-center gap-x-4 pl-4;
}
.tab {
  @apply whitespace-nowrap px-2 py-3 leading-none text-gray-500;
  border-bottom: 2px solid transparent;

  &:hover {
    @apply text-gray-200;
  }
  &.active {
    @apply border-ember-500 text-gray-100;
    background: linear-gradient(transparent, rgb(var(--e-500) / 0.14));
  }
}
.look {
  @apply flex items-center gap-2 text-gray-500;
  input {
    width: 4rem;
    accent-color: theme("colors.ember.500");
  }
}
.out {
  @apply self-stretch px-2 text-gray-500;
  &:hover {
    @apply text-gray-100;
  }
}
.close {
  @apply self-stretch px-3 py-3 text-gray-500;
  &:hover {
    @apply bg-red-600 text-white;
  }
}
.body {
  @apply overflow-y-auto p-4;
}
</style>
