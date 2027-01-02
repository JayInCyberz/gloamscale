<template>
  <div
    v-if="at"
    ref="box"
    :class="$style.tag"
    :style="{ left: `${place.x}px`, top: `${place.y}px` }"
    :data-tone="gear ? gear.tone : tone"
    :data-glance="glance"
    :data-rarity="item && toneOf(item.rarity, item.category)"
    data-test="quick-tag"
  >
    <template v-if="!item">
      <p class="text-gray-100">
        {{ unknown ? `Not known: ${unknown}.` : "Can't read this item." }}
      </p>
      <p class="text-gray-400">
        {{
          unknown
            ? "A patch may have added it. Is there an update?"
            : `Try ${fullKey} for the reason.`
        }}
      </p>
    </template>
    <template v-else-if="gear">
      <p
        class="text-lg leading-tight"
        :class="GEAR_TONE[gear.tone]"
        data-test="gear-read"
      >
        {{ gear.say }}
      </p>
      <p v-if="!gear.say.includes(title)" class="truncate text-gray-400">
        {{ title }}
      </p>
      <p v-if="gear.was" class="truncate text-gray-400">
        in place of {{ gear.was }}
      </p>
      <p class="mt-1 leading-tight text-gray-300">{{ gear.note }}</p>
    </template>
    <div v-else-if="glance" class="flex items-center gap-2">
      <item-art
        :icon="item.info.icon"
        :category="item.category"
        :rarity="item.rarity"
        :size="2.5"
      />
      <div class="min-w-0">
        <p
          class="flex items-baseline gap-2 whitespace-nowrap text-lg leading-tight"
        >
          <b v-if="call?.label" :class="$style.call">{{ call.label }}</b>
          <span v-if="price" class="tnum text-gray-100">{{ price }}</span>
          <span v-else-if="busy" class="text-gray-300"
            ><i class="fas fa-circle-notch fa-spin text-sm"
          /></span>
        </p>
        <p v-if="price && sure" class="tnum leading-tight text-gray-400">
          {{ sure }}
        </p>
        <p
          v-if="wear"
          class="tnum flex flex-wrap gap-x-2 leading-tight"
          data-test="wear"
        >
          <b
            v-for="p in wear.parts"
            :key="p.text"
            class="whitespace-nowrap"
            :class="p.up ? 'text-green-400' : 'text-red-400'"
            >{{ p.text }}</b
          >
          <span class="text-gray-400">{{ wear.than }}</span>
        </p>
        <p
          v-if="askTip"
          class="tnum leading-tight text-gray-300"
          data-test="ask"
        >
          {{ askTip }}
        </p>
        <p v-if="error" class="leading-tight text-red-400">{{ error }}</p>
        <p v-if="reason && (!error || !wear)" :class="$style.reason">
          {{ reason }}
        </p>
        <p
          v-if="askAgain"
          class="leading-tight text-gray-400"
          data-test="ask-again"
        >
          Press again for a price
        </p>
        <p
          v-if="fewLeft != null && !error && (busy || price)"
          class="tnum leading-tight text-gray-400"
          data-test="few-left"
        >
          {{ fewLeft }} {{ fewLeft === 1 ? "search" : "searches" }} left for now
        </p>
        <p v-if="hint" class="mt-1 leading-tight text-gray-400">
          Full sheet: open localhost:47817 in your browser
        </p>
      </div>
    </div>
    <template v-else>
      <p class="truncate text-gray-400">{{ title }}</p>
      <p v-if="big" class="tnum text-2xl leading-tight text-gray-100">
        {{ big }}
      </p>
      <p v-else-if="busy" class="text-lg leading-tight text-gray-300">
        <i class="fas fa-circle-notch fa-spin mr-1 text-sm" />Looking up
      </p>
      <p v-if="small" class="tnum leading-tight text-gray-400">{{ small }}</p>
      <p v-if="askTip" class="tnum leading-tight text-gray-300">
        {{ askTip }}
      </p>
      <p v-if="trend" class="tnum leading-tight text-gray-400">{{ trend }}</p>
      <p v-if="call" class="mt-1 leading-tight">
        <b v-if="call.label" :class="$style.call">{{ call.label }}.</b>{{ " "
        }}<span class="text-gray-200">{{ call.why }}</span>
      </p>
      <p v-if="fit!.usable && fit!.res.length" class="tnum mt-1 flex gap-3">
        <span v-for="r in fit!.res" :key="r.el" class="text-gray-300"
          >{{ r.el }}
          <b :class="r.gain > 0 ? 'text-green-400' : 'text-red-400'"
            >{{ r.gain > 0 ? "+" : "−" }}{{ Math.abs(r.gain) }}%</b
          ></span
        >
      </p>
      <p v-if="askAgain" class="leading-tight text-gray-400">
        Press again for a price
      </p>
      <p v-if="error" class="mt-1 leading-tight text-red-400">{{ error }}</p>
    </template>
  </div>
</template>

<script lang="ts">
import type { Widget, WidgetSpec } from "../overlay/interfaces";

export default {
  widget: {
    type: "gloam-quick",
    instances: "single",
    initInstance: (): Widget => ({
      wmId: 0,
      wmType: "gloam-quick",
      wmTitle: "",
      wmWants: "hide",
      wmZorder: "exclusive",
      wmFlags: ["hide-on-blur", "hide-on-focus", "menu::skip"],
    }),
  } satisfies WidgetSpec,
};
</script>

<script setup lang="ts">
import { computed, inject, nextTick, shallowRef, watch } from "vue";
import { AppConfig } from "@/web/Config";
import { Host, MainProcess } from "@/web/background/IPC";
import type { WidgetManager } from "../overlay/interfaces";
import ItemArt from "@/web/ui/ItemArt.vue";
import { toneOf } from "@/web/ui/art";
import { useLive } from "./live";
import { placeTag } from "./quick";

const props = defineProps<{ config: Widget }>();
const wm = inject<WidgetManager>("wm")!;
const {
  item,
  busy,
  error,
  fewLeft,
  fit,
  call,
  tone,
  title,
  big,
  small,
  sure,
  trend,
  wear,
  gear,
  askTip,
  askAgain,
  fullKey,
  unknown,
  panelOnly,
  panelOpen,
  glance,
  cancel,
} = useLive();

const GEAR_TONE = {
  good: "text-green-400",
  low: "text-red-400",
  ask: "text-ember-400",
};
// "Lower to 12 chaos" names the price already; what you leave has none
const price = computed(() =>
  /\d|^Skip$/.test(call.value?.label ?? "") ? "" : big.value,
);
const reason = computed(() =>
  call.value ? (call.value.brief ?? call.value.why) : small.value,
);
/** said once a session, while nobody has the page open */
const hint = shallowRef(false);
let hinted = false;

const at = shallowRef<{ x: number; y: number } | null>(null);
const box = shallowRef<HTMLElement | null>(null);
const place = shallowRef({ x: 0, y: 0 });

MainProcess.onEvent("MAIN->CLIENT::item-text", (e) => {
  if (e.target !== "gloam-quick" || (panelOnly.value && !e.mine)) return;
  at.value = {
    x: e.position.x - window.screenX,
    y: e.position.y - window.screenY,
  };
  hint.value = !e.mine && glance.value && !panelOpen.value && !hinted;
  hinted ||= !e.mine;
  wm.show(props.config.wmId);
  if (Host.isElectron) {
    MainProcess.sendEvent({
      name: "OVERLAY->MAIN::track-area",
      payload: {
        // Ctrl held: the tag stays until the next press, so you can go item by item
        holdKey: "Ctrl",
        closeThreshold: 2.5 * AppConfig().fontSize,
        from: e.position,
        // nothing to click, so no area may take the mouse from the game
        area: { x: -10, y: -10, width: 1, height: 1 },
        dpr: window.devicePixelRatio,
        brief: true,
      },
    });
  }
});

MainProcess.onEvent("MAIN->OVERLAY::hide-exclusive-widget", () => {
  wm.hide(props.config.wmId);
});
watch(
  () => props.config.wmWants,
  (want) => {
    if (want === "hide") cancel();
  },
);

watch(
  [
    at,
    item,
    big,
    small,
    call,
    busy,
    error,
    trend,
    hint,
    fewLeft,
    wear,
    gear,
    askAgain,
  ],
  () =>
    nextTick(() => {
      if (!at.value || !box.value) return;
      place.value = placeTag(
        at.value,
        wm.size.value,
        box.value.getBoundingClientRect(),
      );
    }),
  { flush: "post" },
);

nextTick(() => {
  props.config.wmWants = "hide";
});
</script>

<style lang="postcss" module>
.tag {
  --tone: theme("colors.ember.500");
  position: absolute;
  width: max-content;
  min-width: 9rem;
  max-width: 19rem;
  pointer-events: none;
  @apply rounded border border-gray-700 bg-gray-900 px-3 py-2;
  border-left: 3px solid var(--tone);
  /* the item's rarity runs along the top, what to do down the side */
  background-image:
    linear-gradient(to right, var(--line, transparent), transparent),
    radial-gradient(
      ellipse at 0 0,
      color-mix(in srgb, var(--line, transparent) 16%, transparent),
      transparent 70%
    );
  background-size:
    100% 1px,
    100% 100%;
  background-repeat: no-repeat;
  box-shadow: 0 0.5rem 1.5rem rgba(0, 0, 0, 0.6);

  &[data-glance="true"] {
    min-width: 0;
    @apply px-2 py-1;
  }
  &[data-rarity="normal"] {
    --line: var(--r-normal);
  }
  &[data-rarity="magic"] {
    --line: var(--r-magic);
  }
  &[data-rarity="rare"] {
    --line: var(--r-rare);
  }
  &[data-rarity="unique"] {
    --line: var(--r-unique);
  }
  &[data-rarity="coin"] {
    --line: var(--r-coin);
  }
  &[data-rarity="gem"] {
    --line: var(--r-gem);
  }
  &[data-tone="good"] {
    --tone: theme("colors.green.400");
  }
  &[data-tone="low"] {
    --tone: theme("colors.red.400");
  }
}
.reason {
  display: -webkit-box;
  overflow: hidden;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  max-width: 15rem;
  @apply leading-tight text-gray-300;
}
.call {
  color: var(--tone);
  @apply font-semibold;
}
</style>
