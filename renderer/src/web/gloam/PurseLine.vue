<template>
  <div class="tnum flex flex-wrap items-end gap-x-6 gap-y-2" data-test="purse">
    <label v-if="!brief || !(purse.free + purse.tied)">
      <span class="mb-1 block text-gray-400">Currency in hand</span>
      <input
        :value="cfg.purse.amount || ''"
        placeholder="0"
        type="number"
        min="0"
        step="any"
        class="w-24 text-right"
        :class="$style.field"
        data-test="purse-amount"
        @input="!brief && setAmount($event)"
        @change="(setAmount($event), saveConfig())"
      />
      <select
        v-model="cfg.purse.coin"
        aria-label="Currency"
        class="ml-1"
        :class="$style.field"
        @change="saveConfig()"
      >
        <option>exalted</option>
        <option>chaos</option>
        <option>divine</option>
      </select>
    </label>
    <label v-if="gold">
      <span class="mb-1 block text-gray-400">Gold, if you want a limit</span>
      <input
        :value="cfg.gold ?? ''"
        type="number"
        min="0"
        class="w-28 text-right"
        :class="$style.field"
        data-test="purse-gold"
        @change="setGold"
      />
    </label>
    <p v-if="purse.free + purse.tied > 0" class="pb-1 text-gray-400">
      {{ say(purse.free) }} to spend<template v-if="purse.tied"
        >, {{ say(purse.tied) }} in open deals</template
      >.
      <template v-if="room > 0">
        Put at most {{ say(room) }} more into deals.</template
      >
      <template v-else>
        That is enough in deals. Sell some before you buy more.</template
      >
    </p>
  </div>
</template>

<script setup lang="ts">
// How much there is to trade with. The same money as under Upgrade goals.
import { computed } from "vue";
import { AppConfig, saveConfig } from "../Config";
import { roomFor } from "./risk";
import { useDeals } from "./use-deals";
import { num, useMoney } from "./useMoney";

defineProps<{
  gold?: boolean;
  /** the numbers stand beside it, so only the sentence once it is typed in */
  brief?: boolean;
}>();
const cfg = computed(() => AppConfig().gloam);
const { purse } = useDeals();
const { toEx } = useMoney();
/** in the coin you typed, so the numbers can be compared */
const say = (ex: number) => {
  const { coin } = cfg.value.purse;
  const each = toEx(1, coin);
  return each ? `${num(ex / each)} ${coin}` : `${num(ex)} exalted`;
};
const room = computed(() => roomFor(purse.value));
/** at once, except where the field goes away once there is a number in it */
function setAmount(e: Event) {
  const { value } = e.target as HTMLInputElement;
  cfg.value.purse.amount = Math.max(0, Number(value) || 0);
}
function setGold(e: Event) {
  const { value } = e.target as HTMLInputElement;
  cfg.value.gold = value === "" ? null : Math.max(0, Number(value) || 0);
  saveConfig();
}
</script>

<style lang="postcss" module>
.field {
  @apply rounded border border-gray-700 bg-gray-900 px-2 py-1 text-gray-100;
}
</style>
