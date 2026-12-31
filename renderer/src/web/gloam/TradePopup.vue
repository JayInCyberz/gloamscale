<template>
  <div
    v-if="current"
    ref="box"
    :class="$style.pop"
    :style="spot"
    role="status"
    data-test="trade-popup"
  >
    <div
      class="flex cursor-move touch-none items-baseline gap-2"
      title="Drag to move. Double-click to put it back."
      @pointerdown="grab"
      @dblclick.self="cfg.place = null"
    >
      <b class="text-gray-100">{{ current.from }}</b>
      <span class="tnum text-gray-500">{{ ago }}</span>
      <span
        v-if="current.league && current.league !== league"
        class="text-red-400"
      >
        {{ current.league }}</span
      >
      <span class="flex-1" />
      <template v-if="list.length > 1">
        <button title="Previous whisper" @click="step(-1)">
          <i class="fas fa-chevron-left" />
        </button>
        <span class="tnum text-gray-400"
          >{{ list.indexOf(current) + 1 }} of {{ list.length }}</span
        >
        <button title="Next whisper" @click="step(1)">
          <i class="fas fa-chevron-right" />
        </button>
      </template>
      <button title="Close" class="px-1" @click="leave(dismiss)">
        <i class="fas fa-times" />
      </button>
    </div>
    <template v-if="current.item">
      <p class="text-base leading-tight text-gray-100">
        <item-art :named="current.item" :size="1.75" quiet />
        {{ current.item }}
        <b v-if="current.price" class="tnum whitespace-nowrap text-ember-400">
          {{ current.price }}</b
        >
        <span v-else class="text-gray-400"> no price named</span>
      </p>
      <p v-if="warning" class="text-red-400" data-test="lowball">
        {{ warning }}, this offer is lower.
      </p>
      <p v-if="current.tab" class="tnum text-gray-400">
        Tab {{ current.tab }}, column {{ current.left }}, row {{ current.top }}
      </p>
    </template>
    <p v-if="current.more" class="text-gray-300">{{ current.more }}</p>
    <div class="mt-1 flex flex-wrap items-center gap-2">
      <button
        v-for="b in buttons"
        :key="b.act"
        class="btn"
        :data-test="`trade-${b.act}`"
        :data-done="Boolean(done[b.act])"
        @click="act(b.act)"
      >
        <i v-if="done[b.act]" class="fas fa-check mr-1 text-green-400" />{{
          b.name
        }}<kbd v-if="b.key" class="ml-1 text-gray-400">{{ b.key }}</kbd>
      </button>
      <button v-if="listing" class="btn" @click="leave(sold)">Sold</button>
    </div>
    <p class="text-gray-500">Hold Ctrl and click. Each press sends one line.</p>
  </div>
</template>

<script setup lang="ts">
import ItemArt from "@/web/ui/ItemArt.vue";
import {
  computed,
  nextTick,
  onBeforeUnmount,
  onMounted,
  shallowRef,
  watch,
} from "vue";
import { Host } from "@/web/background/IPC";
import { saveConfig } from "../Config";
import { startDrag } from "./drag";
import { useLeagues } from "../background/Leagues";
import { useTrade } from "./use-trade";
import type { Act } from "./whisper";

const { cfg, list, current, done, listing, warning, act, dismiss, step, sold } =
  useTrade();
const { selectedId: league } = useLeagues();
const box = shallowRef<HTMLElement>();
const spot = computed(() => {
  const p = cfg.value.place;
  return p ? { left: `${p.x}%`, top: `${p.y}%`, transform: "none" } : undefined;
});
function grab(e: PointerEvent) {
  startDrag(
    e,
    box.value!,
    (to) => {
      cfg.value.place = to;
    },
    () => {
      tell();
      saveConfig();
    },
  );
}
const now = shallowRef(Date.now());
const clock = setInterval(() => (now.value = Date.now()), 5000);
const ago = computed(() => {
  const s = Math.max(0, (now.value - (current.value?.at ?? 0)) / 1000);
  return s < 60 ? "now" : `${Math.floor(s / 60)} min`;
});
const buttons = computed<Array<{ act: Act; name: string; key: string | null }>>(
  () => {
    const c = cfg.value;
    if (!current.value?.item) {
      return [
        { act: "wait", name: c.wait, key: c.waitKey },
        { act: "invite", name: "Invite", key: c.inviteKey },
      ];
    }
    return [
      { act: "invite", name: "Invite", key: c.inviteKey },
      { act: "trade", name: "Trade", key: c.tradeKey },
      { act: "thanks", name: c.thanks, key: c.thanksKey },
      { act: "wait", name: c.wait, key: c.waitKey },
      { act: "kick", name: "Kick", key: null },
      { act: "hideout", name: "Hideout", key: c.hideoutKey },
    ];
  },
);

/** closing it leaves nothing to click, so the keyboard goes back to the game */
function leave(how: () => void) {
  how();
  if (!list.value.length) {
    Host.sendEvent({ name: "OVERLAY->MAIN::focus-game", payload: undefined });
  }
}

// where Ctrl and the mouse may reach it
function tell() {
  const r = current.value && box.value?.getBoundingClientRect();
  Host.sendEvent({
    name: "OVERLAY->MAIN::popup-area",
    payload: {
      area: r
        ? {
            x: window.screenX + r.x,
            y: window.screenY + r.y,
            width: r.width,
            height: r.height,
          }
        : null,
    },
  });
}
let sizes: ResizeObserver | undefined;
watch(
  [current, box],
  async () => {
    await nextTick();
    sizes?.disconnect();
    if (box.value) {
      sizes = new ResizeObserver(tell);
      sizes.observe(box.value);
    }
    tell();
  },
  { flush: "post" },
);
onMounted(() => window.addEventListener("resize", tell));
onBeforeUnmount(() => {
  clearInterval(clock);
  sizes?.disconnect();
  window.removeEventListener("resize", tell);
});
</script>

<style lang="postcss" module>
.pop {
  position: absolute;
  z-index: 1000;
  left: 50%;
  top: 3.25rem;
  transform: translateX(-50%);
  width: 27rem;
  @apply flex flex-col gap-1 rounded border border-ember-600 bg-gray-900 px-3 py-2 text-sm text-gray-300;
}
</style>
