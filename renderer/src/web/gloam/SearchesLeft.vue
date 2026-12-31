<template>
  <section v-if="left || rest" :class="$style.box" data-test="searches-left">
    <button
      class="tnum flex w-full items-baseline gap-2 text-left"
      :aria-expanded="open"
      @click="open = !open"
    >
      <span v-if="rest" class="text-ember-400"
        >The trade site wants {{ aOrAn(rest) }} break</span
      >
      <span v-else class="text-gray-400"
        >Trade site searches:
        <b :class="left!.left > 5 ? 'text-gray-100' : 'text-ember-400'"
          >{{ left!.left }} free now</b
        ><template v-if="left!.kept"
          >, the rest is kept for the game's market</template
        ></span
      >
      <i
        class="fas text-xs text-gray-500"
        :class="open ? 'fa-chevron-up' : 'fa-chevron-down'"
      />
    </button>
    <div v-if="open" class="mt-2 flex flex-col gap-2">
      <p class="max-w-2xl leading-snug text-gray-300">
        The trade site allows only so many searches every few minutes. The
        game's own market seems to count toward the same limit, so the app stops
        early and leaves some for you.
        {{ rest ? "Searching during a break can make it longer." : "" }}
      </p>
      <label class="flex flex-wrap items-center gap-2 text-gray-400"
        >Leave for the game's market
        <select
          :value="nearest"
          :class="$style.field"
          data-test="leave-room"
          @change="set"
        >
          <option v-for="[share, name] in SHARES" :key="name" :value="share">
            {{ name }}
          </option>
        </select>
      </label>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, onUnmounted, shallowRef } from "vue";
import {
  breakUntil,
  catchUp,
  RATE_LIMIT_RULES,
  sayWait,
  searchesLeft,
} from "@/web/price-check/trade/common";
import { AppConfig, saveConfig } from "../Config";
import { aOrAn } from "./words";

const SHARES: Array<[number, string]> = [
  [0, "nothing"],
  [1 / 3, "a third"],
  [1 / 2, "half"],
];
catchUp();

const open = shallowRef(false);
const now = shallowRef(Date.now());
const tick = setInterval(() => (now.value = Date.now()), 1000);
onUnmounted(() => clearInterval(tick));

const left = computed(() => searchesLeft(RATE_LIMIT_RULES.SEARCH));
const rest = computed(() => {
  const ms = breakUntil.value - now.value;
  return ms > 0 ? sayWait(ms) : "";
});
const nearest = computed(() => {
  const share = AppConfig().gloam.leaveRoom;
  return SHARES.reduce((a, b) =>
    Math.abs(b[0] - share) < Math.abs(a[0] - share) ? b : a,
  )[0];
});
function set(e: Event) {
  AppConfig().gloam.leaveRoom = Number((e.target as HTMLSelectElement).value);
  saveConfig();
}
</script>

<style lang="postcss" module>
.box {
  @apply border-b border-gray-700 px-4 py-1;
}
.field {
  @apply rounded border border-gray-700 bg-gray-900 px-2 py-1 text-gray-100;
}
</style>
