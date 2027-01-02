<template>
  <section v-if="rates.length" :class="$style.box" data-test="rates">
    <button
      :class="$style.bar"
      class="tnum"
      :aria-expanded="open"
      title="Chart, earlier rates and alerts"
      @click="open = !open"
    >
      <span v-for="r in rates" :key="r.from + r.to" class="whitespace-nowrap">
        <span class="text-gray-400"
          >1
          <item-art :named="COIN_NAME[r.from]" :size="1.35" quiet bare />
          {{ r.from }} = </span
        ><b class="text-gray-100"
          >{{ num(r.now) }}
          <item-art :named="COIN_NAME[r.to]" :size="1.35" quiet bare />
          {{ r.to }}</b
        >
        <span class="ml-2 text-gray-400">{{ change(r) }}</span>
      </span>
      <span
        class="ml-auto whitespace-nowrap"
        :class="old ? 'text-ember-400' : 'text-gray-500'"
        >{{ age
        }}<template v-if="fromExchange">, from finished trades</template>
        <i
          class="fas ml-1 text-xs"
          :class="open ? 'fa-chevron-up' : 'fa-chevron-down'"
      /></span>
    </button>

    <div v-if="open && at" :class="$style.more" data-test="rates-more">
      <div class="flex min-w-0 flex-col gap-3">
        <p class="max-w-md leading-snug text-gray-100">{{ keepIn(rates) }}</p>
        <table class="tnum">
          <thead class="text-left text-gray-500">
            <tr>
              <th class="font-normal">One</th>
              <th class="font-normal">now</th>
              <th class="font-normal">yesterday</th>
              <th class="font-normal">{{ first }}</th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="(r, i) in rates"
              :key="r.from + r.to"
              :class="[$style.row, { [$style.on]: i === picked }]"
              @click="pick(i)"
            >
              <td>
                <button class="text-gray-300">{{ r.from }}</button>
              </td>
              <td class="text-gray-100">{{ num(r.now) }} {{ r.to }}</td>
              <td>{{ r.day ? num(r.day.rate) : "no price" }}</td>
              <td>{{ r.week ? num(r.week.rate) : "no price" }}</td>
            </tr>
          </tbody>
        </table>
        <form
          class="flex flex-wrap items-center gap-2"
          @submit.prevent="addAlert"
        >
          <span class="text-gray-400">Tell me when 1 {{ at.from }}</span>
          <select v-model="when" :class="$style.field" aria-label="Direction">
            <option value="rises">rises to</option>
            <option value="falls">falls to</option>
          </select>
          <input
            v-model.number="amount"
            type="number"
            min="0"
            step="any"
            class="tnum w-20"
            :class="$style.field"
            aria-label="Rate"
            data-test="rate-amount"
          />
          <span class="text-gray-400">{{ at.to }}</span>
          <button class="btn" :disabled="!ok" data-test="rate-alert">
            Add alert
          </button>
        </form>
        <p v-if="said" class="text-gray-300" role="status">{{ said }}</p>
        <p class="max-w-md leading-snug text-gray-500">
          {{
            fromExchange
              ? DOWN
              : "poe.ninja averages, looked up about every half hour."
          }}
          The exchange in the game shows the live rate and takes gold on top.
        </p>
      </div>
      <trend-chart
        v-if="points.filter((p) => p != null).length > 1"
        style="flex: 1 1 24rem"
        :name="`1 ${at.from} in ${at.to}`"
        :points="points"
        :caption="`1 ${at.from} in ${at.to}, change against the first day`"
        :value-at="(i) => `${num(at!.days[i]!)} ${at!.to}`"
      />
    </div>
  </section>
  <p v-else-if="!loading" :class="$style.none">
    No currency rates loaded.
    <button class="btn ml-2" @click="askForPrices">Try again</button>
  </p>
</template>

<script setup lang="ts">
import ItemArt from "@/web/ui/ItemArt.vue";
import { computed, onUnmounted, shallowRef, watch } from "vue";
import { usePoeninja } from "../background/Prices";
import { COIN_NAME, DOWN, keepIn, moved, Rate, ratesOf } from "./rates";
import { reached } from "./alerts";
import type { PriceAlert } from "./config";
import TrendChart from "./TrendChart.vue";
import { useAlerts } from "./use-alerts";
import { num, useMoney } from "./useMoney";

const {
  listExchange,
  dbVersion,
  updatedAt,
  fromExchange,
  isLoading,
  queuePricesFetch,
  askForPrices,
} = usePoeninja();
const { add } = useAlerts();
const { rates: inEx } = useMoney();

const rates = computed(() => (dbVersion.value ? ratesOf(listExchange()) : []));
const started = Date.now();

const now = shallowRef(Date.now());
const loading = computed(
  () => isLoading.value || (!updatedAt.value && now.value - started < 9000),
);
// it is in sight, so it has to stay fresh; Prices.ts asks twice an hour at most
let asked = Date.now();
const tick = setInterval(() => {
  now.value = Date.now();
  if (document.hidden || now.value - asked < 5 * 6e4) return;
  asked = now.value;
  queuePricesFetch();
}, 10_000);
onUnmounted(() => clearInterval(tick));
const minutes = computed(() =>
  Math.max(0, Math.floor((now.value - updatedAt.value) / 6e4)),
);
const old = computed(() => minutes.value >= 90);
const age = computed(() =>
  minutes.value < 1
    ? "updated just now"
    : minutes.value < 90
      ? `updated ${minutes.value} min ago`
      : `${Math.round(minutes.value / 60)} hours old`,
);

function change({ day, week }: Rate) {
  const [d, w] = [day, week].map((x) => x && moved(x.change));
  if (d === "steady" && w === "steady") return "steady all week";
  return [d && `${d} today`, w && `${w} this week`].filter(Boolean).join(", ");
}
const first = computed(() => `${at.value?.week?.ago ?? 6} days ago`);

const open = shallowRef(false);
const picked = shallowRef(0);
const at = computed(() => rates.value[picked.value]);
const points = computed(() => {
  const days = at.value?.days ?? [];
  const first = days.find((d) => d != null);
  return days.map((d) => (d == null || !first ? null : (d / first - 1) * 100));
});

const when = shallowRef<PriceAlert["when"]>("rises");
const amount = shallowRef<number | string>("");
const said = shallowRef("");
const ok = computed(() => Number(amount.value) > 0);
function suggest() {
  const r = at.value;
  if (r)
    amount.value = Number(
      (r.now * (when.value === "rises" ? 1.05 : 0.95)).toPrecision(3),
    );
}
function pick(i: number) {
  picked.value = i;
  said.value = "";
  suggest();
}
watch(when, suggest);
watch(open, (is) => {
  said.value = "";
  if (is) suggest();
});
function addAlert() {
  const r = at.value;
  if (!r || !ok.value) return;
  const alert: PriceAlert = {
    ns: "ITEM",
    name: COIN_NAME[r.from],
    when: when.value,
    amount: Number(amount.value),
    currency: r.to,
    hit: null,
  };
  const each = inEx()[r.from as "divine" | "chaos"];
  if (each && reached(alert, each, inEx())) {
    said.value = `It is there already: 1 ${r.from} is ${num(r.now)} ${r.to}.`;
    return;
  }
  add(alert);
  said.value = `Added. A message shows over the game when 1 ${r.from} ${alert.when} to ${num(alert.amount)} ${r.to}. See Market, Prices, Alerts.`;
}
</script>

<style lang="postcss" module>
.box {
  @apply border-b border-gray-700 bg-gray-900;
}
.bar {
  @apply flex w-full flex-wrap items-baseline gap-x-8 gap-y-1 px-4 py-2 text-left leading-tight;
  &:hover {
    @apply bg-gray-800;
  }
  /* on a phone one line, and the rest a swipe away */
  @media (max-width: 40rem) {
    @apply flex-nowrap gap-x-5 overflow-x-auto;
    scrollbar-width: none;
  }
}
.more {
  @apply flex flex-wrap gap-x-10 gap-y-4 border-t border-gray-700 px-4 py-3;
}
.row {
  cursor: pointer;
  td {
    @apply border-t border-gray-700 py-1 pr-6;
  }
  &:hover td {
    @apply text-gray-100;
  }
  &.on td {
    @apply bg-gray-800 text-gray-100;
  }
}
.field {
  @apply rounded border border-gray-700 bg-gray-900 px-2 py-1;
}
.none {
  @apply border-b border-gray-700 bg-gray-900 px-4 py-2 text-gray-400;
}
</style>
