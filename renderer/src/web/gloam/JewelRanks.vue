<template>
  <div v-if="cfg.character?.code" class="mt-3" data-test="jewel-ranks">
    <button
      v-if="!trying"
      class="btn-main"
      data-test="jewel-try"
      @click="trying = true"
    >
      Which rolls are best for me?
    </button>
    <p v-else-if="found.left" class="tnum text-gray-400">
      Trying them on your build, {{ found.left }} to go.
    </p>
    <template v-else>
      <switched-off />
      <div :class="$style.cols">
        <div v-for="base in BASES" :key="base">
          <h4 class="text-lg text-gray-100">{{ base }}</h4>
          <table class="tnum w-full">
            <template v-for="[side, title] in SIDES" :key="side">
              <tr>
                <td class="pt-1 text-gray-400" colspan="2">{{ title }}</td>
              </tr>
              <tr
                v-for="r in best(base, side)"
                :key="r.line"
                data-test="jewel-row"
              >
                <td :class="$style.cell" class="text-gray-100">{{ r.line }}</td>
                <td :class="$style.cell" class="pl-3 text-right text-green-400">
                  {{ sayGain(r.gain) }}
                </td>
              </tr>
            </template>
          </table>
        </div>
      </div>
      <button class="btn mt-2" @click="more = !more">
        {{ more ? "Show fewer" : "Show more" }}
      </button>
      <p class="mt-2 text-gray-400">
        Each roll at its best, tried on your whole build one at a time. A jewel
        has up to two prefixes and two suffixes. Rolls without a number, such as
        shade duration, aren't in the list.
      </p>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed, shallowRef } from "vue";
import { AppConfig } from "../Config";
import SwitchedOff from "./SwitchedOff.vue";
import { sayGain } from "./gains";
import { rankJewels } from "./jewel-gains";

const BASES = ["Emerald", "Sapphire", "Ruby"] as const;
const SIDES = [
  ["p", "Prefixes"],
  ["s", "Suffixes"],
] as const;
const cfg = computed(() => AppConfig().gloam);
const trying = shallowRef(false);
const more = shallowRef(false);
const found = computed(() =>
  trying.value ? rankJewels(cfg.value) : { rows: [], left: 0 },
);
const best = (base: (typeof BASES)[number], side: "p" | "s") =>
  found.value.rows
    .filter((r) => r.side === side && r.bases.includes(base))
    .slice(0, more.value ? 12 : 4);
</script>

<style lang="postcss" module>
.cols {
  @apply grid items-start gap-x-10 gap-y-4;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 20rem), 1fr));
}
.cell {
  @apply border-t border-gray-700 py-1 align-top;
}
</style>
