<template>
  <div class="flex flex-col gap-3">
    <p v-if="error" class="text-red-400">{{ error }}</p>
    <p v-else-if="busy && !flips" class="text-gray-400">
      Loading the last 4 hours of finished trades…
    </p>
    <template v-else-if="flips">
      <p class="text-gray-400">
        Buy with one currency, sell for another, change it back. Gaps seen in
        the hour to {{ clock(flips.asOf) }} and at least one hour before. Gold
        fees are not counted.
      </p>
      <p v-if="!flips.flips.length" class="text-gray-300">
        No gap of 4% or more held up in the last {{ flips.hours }} hours.
      </p>
      <ul class="tnum">
        <li
          v-for="f in flips.flips"
          :key="f.id"
          :class="$style.flip"
          data-test="flip"
        >
          <item-art :named="f.name" :size="2.25" />
          <div class="flex-1">
            <p class="text-gray-100">{{ f.name }}</p>
            <p class="text-gray-400">
              Buy at {{ num(f.buyAt) }} {{ f.buy }}, sell at {{ num(f.sellAt) }}
              {{ f.sell }}
            </p>
          </div>
          <div class="text-right">
            <p class="text-lg leading-tight text-green-400">
              +{{ Math.round(f.profit * 100) }}%
            </p>
            <p class="text-gray-500">
              {{ f.held }} of {{ f.of }} h, {{ num(f.units) }} traded
            </p>
          </div>
        </li>
      </ul>
      <p class="text-gray-500">
        Hourly averages, not open orders. Check both live rates at the exchange
        before you buy.
      </p>
    </template>
    <p v-else class="text-gray-400">Press Refresh to look for flips.</p>
  </div>
</template>

<script setup lang="ts">
// Buy with one currency, sell for another: gaps in GGG's hourly exchange feed
import { onMounted, shallowRef, watch } from "vue";
import ItemArt from "../ui/ItemArt.vue";
import { useLeagues } from "../background/Leagues";
import { loadFlips } from "./flips";
import { num } from "./useMoney";

const busy = shallowRef(false);
const error = shallowRef("");
const flips = shallowRef<Awaited<ReturnType<typeof loadFlips>>>();
const leagues = useLeagues();
const clock = (ms: number) =>
  new Date(ms).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

async function refresh() {
  const league = leagues.selectedId.value;
  if (!league) {
    error.value = "No league yet. The league list has not loaded.";
    return;
  }
  busy.value = true;
  error.value = "";
  try {
    flips.value = await loadFlips(league);
  } catch (e) {
    error.value =
      e instanceof TypeError
        ? "Could not reach GGG's exchange feed."
        : (e as Error).message;
  } finally {
    busy.value = false;
  }
}
watch(leagues.selectedId, (id) => {
  flips.value = undefined;
  if (id) refresh();
});
onMounted(() => {
  if (leagues.selectedId.value) refresh();
});
defineExpose({ refresh, busy });
</script>

<style lang="postcss" module>
.flip {
  @apply flex items-center gap-4 border-t border-gray-700 py-2;
}
</style>
