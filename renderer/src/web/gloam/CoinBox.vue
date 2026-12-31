<template>
  <div v-if="list.length > 1" class="tnum" data-test="coins">
    <p class="text-gray-100">
      <template v-if="ask?.more">{{ sayAsk(ask, count) }}.</template>
      <template v-else-if="ask"
        >Sell it for {{ ask.best.coin }}: no other coin pays clearly
        more.</template
      >
    </p>
    <table class="mt-1 w-full max-w-md">
      <thead class="text-left text-gray-500">
        <tr>
          <th class="font-normal">Sold for</th>
          <th class="text-right font-normal">One brings</th>
          <th class="text-right font-normal">Worth</th>
          <th class="text-right font-normal">Sold an hour</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="c in list" :key="c.coin" class="border-t border-gray-700">
          <td class="py-1">
            <item-art :named="COIN_NAME[c.coin]" :size="1.35" quiet bare />
            {{ c.coin }}
          </td>
          <td class="text-right text-gray-300">
            {{
              c.each >= 1
                ? num(c.each)
                : `1 for ${num(Math.round(10 / c.each) / 10)}`
            }}
          </td>
          <td
            class="text-right"
            :class="c === list[0] ? 'text-green-400' : 'text-gray-300'"
          >
            {{ num(c.ex) }} ex
          </td>
          <td class="text-right text-gray-400">
            {{ num(Math.round(c.perHour)) }}
          </td>
        </tr>
      </tbody>
    </table>
    <p class="mt-1 text-gray-500">
      Averages of finished exchange trades in the last {{ COIN_HOURS }} hours.
      Place it as an order and give it time.
      <template v-if="list.at(-1)!.ex < list[0].ex * 0.92"
        >Buying one? Pay in {{ list.at(-1)!.coin }}.</template
      >
    </p>
  </div>
</template>

<script setup lang="ts">
// Which coin to ask for something the currency exchange trades.
import { computed, onActivated, onMounted } from "vue";
import ItemArt from "../ui/ItemArt.vue";
import { askFor, COIN_HOURS, coinsOf, sayAsk } from "./coins";
import { COIN_NAME } from "./rates";
import { useCoins } from "./use-coins";
import { num } from "./useMoney";

const props = defineProps<{ name: string; count: number }>();
const { hours, load } = useCoins();
onMounted(load);
onActivated(load);
const list = computed(() => coinsOf(props.name, hours.value));
const ask = computed(() => askFor(list.value, props.count));
</script>
