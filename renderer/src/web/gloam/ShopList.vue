<template>
  <details
    v-if="needs.length"
    class="mt-3 border-t border-gray-700 pt-2"
    data-test="shop"
    @toggle="opened = ($event.target as HTMLDetailsElement).open"
  >
    <summary class="cursor-pointer">
      <span class="font-poe-sc text-lg text-gray-100">Shopping list</span>
      <span class="tnum ml-3 text-gray-500"
        >{{
          toBuy === 1
            ? "1 thing"
            : toBuy
              ? `${toBuy} things`
              : "nothing left to buy"
        }}{{ total ? `, about ${fmtEx(total)}` : "" }}</span
      >
    </summary>
    <ul v-if="opened" class="tnum">
      <li
        v-for="r in rows"
        :key="r.name"
        class="flex items-center gap-3 border-t border-gray-700 py-1"
        data-test="shop-row"
      >
        <item-art :named="r.name" :size="1.75" quiet />
        <div class="min-w-0 flex-1">
          <p class="text-gray-100">{{ r.count || r.have }} × {{ r.name }}</p>
          <p v-if="r.have" class="text-green-400" data-test="shop-have">
            {{
              r.count
                ? `Besides the ${r.have} in your stash`
                : "In your stash already"
            }}
          </p>
          <p v-if="r.pay" class="text-gray-400">
            Offer {{ num(r.pay.coins) }} {{ r.pay.coin
            }}{{ r.pay.gets > r.count ? ` for ${num(r.pay.gets)}` : ""
            }}<template v-if="r.pay.worse"
              >. In {{ r.pay.worse.coin }} it costs
              {{ times(r.pay.worse.times) }}</template
            >
          </p>
        </div>
        <span v-if="r.count" class="shrink-0 text-gray-400">{{
          r.ex ? `about ${fmtEx(r.ex)}` : "no price"
        }}</span>
        <button v-if="r.count" class="btn shrink-0" @click="copy(r.name)">
          {{ copied === r.name ? "Copied" : "Copy name" }}
        </button>
      </li>
    </ul>
    <p v-if="opened" class="mt-1 text-gray-500">
      All of it is traded on the currency exchange, which only takes whole
      coins. Prices are averages of finished trades in the last
      {{ COIN_HOURS }} hours: place an order and give it time.
    </p>
  </details>
</template>

<script setup lang="ts">
// What the steps above ask you to buy, added up.
import { computed, shallowRef, watch } from "vue";
import ItemArt from "../ui/ItemArt.vue";
import { COIN_HOURS, coinsOf } from "./coins";
import { leftToBuy, needsOf, payFor } from "./shop-list";
import type { Suggestion } from "./suggest";
import { useCoins } from "./use-coins";
import { useLedger } from "./use-ledger";
import { num, useMoney } from "./useMoney";

const props = defineProps<{ steps: Suggestion[] }>();
const { fmtEx, itemEx } = useMoney();
const { hours, load } = useCoins();
const opened = shallowRef(false);
watch(opened, (on) => on && load());

const { held } = useLedger();
const needs = computed(() => leftToBuy(needsOf(props.steps), held.value));
const toBuy = computed(() => needs.value.filter((n) => n.count).length);
const rows = computed(() =>
  needs.value.map((n) => {
    // before the trades are in: whole exalted, as you would pay
    if (!n.count) return { ...n, pay: null, ex: 0 };
    const pay = payFor(coinsOf(n.name, hours.value), n.count);
    return {
      ...n,
      pay,
      ex: pay?.ex ?? Math.ceil((itemEx(n.name) ?? 0) * n.count),
    };
  }),
);
const total = computed(() => rows.value.reduce((sum, r) => sum + r.ex, 0));
const times = (n: number) =>
  n >= 1.95
    ? `about ${Math.round(n * 10) / 10} times as much`
    : `about ${Math.round((n - 1) * 100)}% more`;

const copied = shallowRef("");
async function copy(name: string) {
  await navigator.clipboard.writeText(name).catch(() => {});
  copied.value = name;
  setTimeout(() => copied.value === name && (copied.value = ""), 1500);
}
</script>
