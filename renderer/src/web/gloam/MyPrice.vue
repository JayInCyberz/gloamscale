<template>
  <div class="mt-1" data-test="mine">
    <form
      v-if="asking"
      class="flex flex-wrap items-center gap-2 text-gray-300"
      @submit.prevent="save"
    >
      <label class="flex items-center gap-2"
        >{{ target.kind === "drop" ? "My price for one" : "My price" }}
        <input
          ref="field"
          v-model.number="amount"
          type="number"
          min="0"
          step="any"
          :class="$style.input"
          class="tnum w-20 text-right"
          data-test="mine-amount"
      /></label>
      <select v-model="coin" :class="$style.input" aria-label="Currency">
        <option v-for="c in COINS" :key="c">{{ c }}</option>
      </select>
      <button class="btn-main" :disabled="!(amount > 0)" data-test="mine-save">
        Use this price
      </button>
      <button type="button" class="btn" @click="asking = false">Cancel</button>
    </form>
    <p v-else class="flex flex-wrap items-center gap-2 text-gray-400">
      <template v-if="own">
        <span class="tnum text-gray-100" data-test="mine-now"
          >Your price: {{ num(own.amount) }} {{ own.coin
          }}{{ target.kind === "drop" ? " each" : "" }}, since
          {{ day(own.at) }}.</span
        >
        <button class="btn" data-test="mine-ask" @click="ask">Change</button>
        <button class="btn" data-test="mine-clear" @click="clear(target)">
          Clear
        </button>
      </template>
      <button v-else class="btn" data-test="mine-ask" @click="ask">
        Set my price
      </button>
    </p>
    <p v-if="own && !asking" class="text-gray-400" data-test="mine-filter">
      {{ inFilter }}
    </p>
  </div>
</template>

<script setup lang="ts">
// Your own price for the item on the sheet, and what the loot filter does with it
import { computed, nextTick, shallowRef, watch } from "vue";
import { Coin, COINS, OwnTarget } from "./own";
import { useOwn } from "./use-own";
import { useLoot } from "./use-loot";
import { num } from "./useMoney";

const props = defineProps<{ target: OwnTarget }>();
const { find, set, clear } = useOwn();
const { cfg, loot, minEx, stepName, movedByYou, ready } = useLoot();
const own = computed(() => find(props.target));

const asking = shallowRef(false);
const amount = shallowRef<number>(0);
const coin = shallowRef<Coin>("exalted");
const field = shallowRef<HTMLInputElement | null>(null);
function ask() {
  amount.value = own.value?.amount ?? 0;
  coin.value = own.value?.coin ?? "exalted";
  asking.value = true;
  nextTick(() => field.value?.select());
}
// another item came in while you were typing
watch(
  () => props.target.key,
  () => {
    asking.value = false;
  },
);
function save() {
  if (!(amount.value > 0)) return;
  set(props.target, amount.value, coin.value);
  asking.value = false;
}
const day = (at: number) =>
  new Date(at).toLocaleDateString([], { day: "numeric", month: "short" });

const inFilter = computed(() => {
  const { kind, name } = props.target;
  if (kind === "item") {
    return "Only for this one item. The loot filter goes by kind of item and can't see its mods, so it stays the same.";
  }
  if (kind !== "drop" && !minEx.value) {
    return "The loot filter skips it while its price limit is 0.";
  }
  if (!ready.value) return "";
  const step = stepName(props.target);
  const where = {
    drop: "In the loot filter",
    unique: `In the loot filter, uniques on its base`,
    white: `In the loot filter, every white ${name}`,
  }[kind];
  const now = `${where}: ${step || "does not light up"}.`;
  const { saved } = loot.value;
  if (!saved) return `${now} Save the filter once in the Loot tab.`;
  if (saved.unknown?.includes(name)) {
    return "The loot filter doesn't know this name yet, so it can't go by your price.";
  }
  if (!movedByYou.value.length) return now;
  if (loot.value.failed) {
    return `${now} The file could not be written by itself: ${loot.value.failed} Try Save filter in the Loot tab.`;
  }
  return cfg.value.autoLoot
    ? `${now} The file is written again in a moment, and the game shows a reminder to reload it.`
    : `${now} Save the filter again in the Loot tab.`;
});
</script>

<style lang="postcss" module>
.input {
  @apply rounded border border-gray-700 bg-gray-900 px-2 py-1 text-gray-100;
}
</style>
