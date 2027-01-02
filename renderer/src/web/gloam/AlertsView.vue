<template>
  <div class="flex flex-col gap-3">
    <form class="flex flex-wrap items-center gap-2" @submit.prevent="add">
      <span class="text-gray-400">Tell me when</span>
      <span class="relative">
        <input
          v-model="query"
          class="w-64 rounded border border-gray-700 bg-gray-900 px-2 py-1"
          placeholder="Currency, rune or unique"
          data-test="alert-item"
          @focus="open = true"
          @input="picked = null"
          @blur="settle(false)"
          @keydown.enter.prevent="settle(true)"
        />
        <ul v-if="open && hits.length && !picked" :class="$style.hits">
          <li v-for="r in hits" :key="alertKey(r)">
            <button
              type="button"
              :class="$style.hit"
              @mousedown.prevent="pick(r)"
            >
              <span class="min-w-0 flex-1 truncate">{{ fullName(r) }}</span>
              <span class="tnum text-gray-400">{{ priceOf(r) }}</span>
            </button>
          </li>
        </ul>
      </span>
      <select v-model="when" :class="$style.select" aria-label="Direction">
        <option value="falls">falls to</option>
        <option value="rises">rises to</option>
      </select>
      <input
        v-model.number="amount"
        type="number"
        min="0"
        step="any"
        class="tnum w-24 rounded border border-gray-700 bg-gray-900 px-2 py-1"
        aria-label="Price"
        data-test="alert-price"
        @focus="selectSoon"
      />
      <select v-model="currency" :class="$style.select" aria-label="Currency">
        <option value="exalted">exalted</option>
        <option value="chaos">chaos</option>
        <option value="divine">divine</option>
      </select>
      <button
        class="btn"
        type="submit"
        :disabled="!picked || !(Number(amount) > 0)"
        data-test="alert-add"
      >
        Add
      </button>
    </form>
    <p v-if="query && !picked && !hits.length" class="text-gray-400">
      {{
        rows.length
          ? "No price for that. Rares can't be watched, because each one is different."
          : "Prices have not loaded yet."
      }}
    </p>
    <p v-if="already" class="text-gray-300">
      It is already there: {{ fullName(picked!) }} is at {{ priceOf(picked!) }}.
      You would be told at once.
    </p>

    <table v-if="alerts.length" class="tnum w-full">
      <tbody>
        <tr
          v-for="(a, i) in alerts"
          :key="alertKey(a) + a.when + a.currency + i"
          :class="$style.row"
          data-test="alert"
        >
          <td :class="a.hit ? 'text-ember-400' : 'text-gray-100'">
            <item-art class="mr-1.5" :named="a.name" :size="1.75" quiet />
            {{ fullName(a) }}
          </td>
          <td class="text-gray-400">
            {{ a.when }} to {{ num(a.amount) }} {{ a.currency }}
          </td>
          <td class="text-right">
            {{ priceEx(a) == null ? "no price" : `now ${nowOf(a)}` }}
          </td>
          <td class="pl-4 text-gray-400">
            {{ a.hit ? `Reached ${clock(a.hit.at)}` : "Waiting" }}
          </td>
          <td class="whitespace-nowrap text-right">
            <button v-if="a.hit" class="btn mr-2" @click="again(i)">
              Watch again
            </button>
            <button
              title="Remove"
              class="text-gray-600 hover:text-gray-200"
              @click="set(alerts.filter((_, n) => n !== i))"
            >
              <i class="fas fa-times" />
            </button>
          </td>
        </tr>
      </tbody>
    </table>
    <p v-else class="text-gray-400">
      Nothing is watched. Pick something above and the price you want.
    </p>
    <p class="text-gray-500">
      Average prices from poe.ninja, looked up about every half hour while
      Gloamscale runs. Each alert tells you once. Check the live price before
      you trade.
    </p>
  </div>
</template>

<script setup lang="ts">
import ItemArt from "@/web/ui/ItemArt.vue";
import { computed, nextTick, shallowRef } from "vue";
import { PricedRow, usePoeninja } from "../background/Prices";
import { alertKey, fullName, inWanted, reached } from "./alerts";
import type { PriceAlert } from "./config";
import { readIn } from "./build";
import { useAlerts } from "./use-alerts";
import { num, useMoney } from "./useMoney";

const { listPriced, dbVersion } = usePoeninja();
const { alerts, priceEx, set, add: watchFor } = useAlerts();
const { fmtEx, rates } = useMoney();

const query = shallowRef("");
const open = shallowRef(false);
const picked = shallowRef<PricedRow | null>(null);
const when = shallowRef<PriceAlert["when"]>("falls");
const amount = shallowRef<number | string>("");
const currency = shallowRef<PriceAlert["currency"]>("exalted");

const rows = computed(() => (dbVersion.value ? listPriced() : []));
const hits = computed(() => {
  const q = query.value.trim().toLowerCase();
  if (q.length < 2) return [];
  return rows.value
    .filter((r) => fullName(r).toLowerCase().includes(q))
    .sort(
      (a, b) =>
        Number(b.name.toLowerCase().startsWith(q)) -
          Number(a.name.toLowerCase().startsWith(q)) ||
        a.name.localeCompare(b.name),
    )
    .slice(0, 8);
});
const priceOf = (r: Pick<PriceAlert, "ns" | "name" | "variant">) => {
  // eslint-disable-next-line @typescript-eslint/no-unused-expressions
  dbVersion.value;
  const ex = priceEx(r);
  return ex == null ? "" : fmtEx(ex);
};

const nowOf = (a: PriceAlert) => {
  const it = inWanted(a, priceEx(a) ?? 0, rates());
  return it ? `${num(it.amount)} ${it.currency}` : priceOf(a);
};

/** the price put in from today's; one you typed stays */
let filled = 0;
function pick(r: PricedRow) {
  picked.value = r;
  query.value = fullName(r);
  open.value = false;
  // start from today's price, in the currency people would ask for
  const ex = priceEx(r);
  if (ex != null && (!Number(amount.value) || amount.value === filled)) {
    const { coin, each } = readIn(ex, rates());
    currency.value = coin;
    amount.value = filled = Number((ex / each).toPrecision(3));
  }
}
/** typed out in full, or the only one there is, it needs no click. Enter takes
 * the first. */
function settle(enter: boolean) {
  open.value = false;
  if (picked.value) {
    if (enter && draft.value) add();
    return;
  }
  const q = query.value.trim().toLowerCase();
  const same = hits.value.filter((r) => fullName(r).toLowerCase() === q);
  const only = same.length === 1 ? same : hits.value;
  if (only.length === 1 || (enter && only.length)) pick(only[0]);
}
const draft = computed((): PriceAlert | null =>
  picked.value && Number(amount.value) > 0
    ? {
        ns: picked.value.ns,
        name: picked.value.name,
        variant: picked.value.variant,
        when: when.value,
        amount: Number(amount.value),
        currency: currency.value,
        hit: null,
      }
    : null,
);
const already = computed(() => {
  const ex = draft.value && priceEx(draft.value);
  return ex != null && reached(draft.value!, ex, rates());
});
function add() {
  if (!draft.value) return;
  watchFor(draft.value);
  query.value = "";
  picked.value = null;
  amount.value = "";
}
/** leaving the name puts today's price in; what you type takes its place */
const selectSoon = (e: FocusEvent) =>
  nextTick(() => (e.target as HTMLInputElement).select());
const again = (i: number) =>
  set(alerts.value.map((a, n) => (n === i ? { ...a, hit: null } : a)));
const clock = (ms: number) =>
  new Date(ms).toLocaleString([], {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
</script>

<style lang="postcss" module>
.hits {
  position: absolute;
  z-index: 10;
  left: 0;
  top: 100%;
  width: 24rem;
  @apply mt-1 rounded border border-gray-700 bg-gray-900 py-1;
}
.hit {
  @apply flex w-full gap-3 px-2 py-1 text-left;
  &:hover {
    @apply bg-gray-700 text-gray-100;
  }
}
.select {
  @apply rounded border border-gray-700 bg-gray-900 px-2 py-1;
}
.row td {
  @apply border-t border-gray-700 py-1;
}
</style>
