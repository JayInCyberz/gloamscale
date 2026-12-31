<template>
  <div class="flex flex-col gap-3">
    <p v-if="trends" class="text-gray-400">
      What you have or starred comes first, then the biggest moves of the week.
      Click a row for its chart and the reason.
      <span v-if="saving" class="block text-gray-100" data-test="saving">{{
        saving
      }}</span>
      <span class="block" data-test="divine-hours">{{ divineHours() }}</span>
    </p>
    <div class="flex items-center gap-4">
      <input
        v-model="query"
        class="flex-1 rounded border border-gray-700 bg-gray-900 px-2 py-1"
        placeholder="Find a currency"
      />
      <label v-if="!trends" class="flex items-center gap-2">
        <input v-model="onlyStarred" type="checkbox" data-test="starred" />
        Only starred
      </label>
    </div>
    <div
      v-if="types.length > 1"
      class="flex flex-wrap gap-1.5"
      role="group"
      aria-label="Type of item"
    >
      <button
        v-for="t in ['', ...types]"
        :key="t"
        :class="$style.chip"
        :aria-pressed="type === t"
        data-test="price-type"
        @click="type = t"
      >
        {{ t || "All" }}
      </button>
    </div>
    <p v-if="!rows.length" class="text-gray-400">
      {{
        loading()
          ? "Loading prices…"
          : query || type
            ? "Nothing here fits that."
            : starredOnly
              ? "Star something in the list to keep it here."
              : "No prices loaded. Check your connection, then Refresh."
      }}
    </p>
    <table v-else class="tnum w-full">
      <thead class="text-left text-gray-500">
        <tr>
          <th class="font-normal"></th>
          <th class="font-normal">Item</th>
          <th class="text-right font-normal">Price</th>
          <th class="w-20 pl-4 font-normal">7 days</th>
          <th class="text-right font-normal">In divines</th>
          <th class="w-28 pl-4 font-normal">Sell or hold</th>
        </tr>
      </thead>
      <tbody>
        <template v-for="r in rows" :key="r.name">
          <tr
            :class="[$style.row, $style.press]"
            :aria-expanded="openRow === r.name"
            data-test="price-row"
            @click="openRow = openRow === r.name ? '' : r.name"
          >
            <td class="w-6">
              <button
                :title="starred(r.name) ? 'Unstar' : 'Star'"
                :class="starred(r.name) ? 'text-ember-500' : 'text-gray-700'"
                @click.stop="star(r.name)"
              >
                <i class="fas fa-star" />
              </button>
            </td>
            <td>
              <span class="flex items-center gap-2"
                ><item-art :named="r.name" :size="1.75" />{{ r.name }}</span
              >
            </td>
            <td class="text-right text-gray-100">{{ priceOf(r.value) }}</td>
            <td class="pl-4">
              <svg viewBox="0 0 60 16" class="h-4 w-16" aria-hidden="true">
                <polyline
                  :points="spark(r.points)"
                  fill="none"
                  stroke="rgb(var(--g-500))"
                  stroke-width="1.5"
                />
              </svg>
            </td>
            <td
              class="text-right"
              :class="
                r.change >= 0.5
                  ? 'text-green-400'
                  : r.change <= -0.5
                    ? 'text-red-400'
                    : 'text-gray-500'
              "
            >
              <template v-if="r.points.length"
                >{{ r.change >= 0.5 ? "+" : r.change <= -0.5 ? "−" : ""
                }}{{ Math.round(Math.abs(r.change)) }}%</template
              >
            </td>
            <td class="whitespace-nowrap pl-4" :class="TREND[r.trend.call]">
              {{ COIN.has(r.name) ? "" : r.trend.say }}
            </td>
          </tr>
          <tr v-if="openRow === r.name" data-test="trend">
            <td></td>
            <td colspan="5" class="pb-4 pt-1">
              <p
                v-if="r.name === 'Exalted Orb' && saving"
                class="mb-2 text-gray-100"
              >
                {{ saving }}
              </p>
              <p v-else-if="!COIN.has(r.name)" class="mb-2 text-gray-100">
                {{ r.trend.why }}
              </p>
              <p v-if="mineOf(r.name)" class="mb-2 text-gray-300">
                Your stash count has {{ num(mineOf(r.name)) }} of it, about
                {{ priceOf(r.value * mineOf(r.name)) }}.
              </p>
              <coin-box
                v-if="!COIN.has(r.name) && !ssf"
                class="mb-3"
                :name="r.name"
                :count="mineOf(r.name) || 1"
              />
              <trend-chart
                v-if="r.points.filter((p) => p != null).length > 1"
                :name="r.name"
                :points="r.points"
              />
            </td>
          </tr>
        </template>
      </tbody>
    </table>
    <button v-if="more" class="btn self-start" @click="most += 60">
      Show more ({{ more }} left)
    </button>
    <p v-if="fromExchange" class="text-ember-400" data-test="prices-down">
      {{ DOWN }}
      {{
        uniquesAt
          ? "Uniques keep the price they had before that."
          : "Uniques have no price until then."
      }}
    </p>
    <p v-else class="text-gray-500">
      poe.ninja, refreshed about every half hour. The change is counted in
      divines, because the exalted itself loses worth: something that costs as
      many exalted as last week can still be down. "Hold" and "sell first" hold
      the past three days against everything else, and a trend can turn at any
      time. Rares have no trend, because no two are the same.
    </p>
  </div>
</template>

<script setup lang="ts">
// Every currency with its price and week. As trends: what you have first, then
// the biggest moves.
import { computed, shallowRef, toRef } from "vue";
import ItemArt from "../ui/ItemArt.vue";
import { AppConfig } from "../Config";
import { orderOf, typeOfItem } from "./item-type";
import { usePoeninja } from "../background/Prices";
import { wanted } from "./nav";
import CoinBox from "./CoinBox.vue";
import { DOWN } from "./rates";
import { playOf } from "./style";
import TrendChart from "./TrendChart.vue";
import { COIN, divineHours, savings, THIN, trendsOf } from "./trends";
import { useLedger } from "./use-ledger";
import { num, useMoney } from "./useMoney";

const ssf = computed(() => playOf(AppConfig().gloam).ssf);

const props = defineProps<{ trends?: boolean }>();
// a name to look for goes to the plain list; both can stand side by side
const query = props.trends ? shallowRef("") : toRef(wanted, "price");
const {
  listExchange,
  dbVersion,
  fromExchange,
  uniquesAt,
  initialLoading: loading,
} = usePoeninja();
const { divToEx, fmtEx } = useMoney();

const all = computed(() => {
  const list = dbVersion.value ? listExchange() : [];
  const trends = trendsOf(list);
  return list.map((r) => ({
    ...r,
    trend: trends.get(r.name)!,
    type: typeOfItem(r.name),
  }));
});
const type = shallowRef("");
const types = computed(() =>
  [...new Set(all.value.map((r) => r.type))].sort(
    (a, b) => orderOf(a) - orderOf(b),
  ),
);
const most = shallowRef(40);
const openRow = shallowRef("");
const TREND = {
  sell: "text-red-400",
  hold: "text-green-400",
  either: "text-gray-300",
  unsure: "text-gray-500",
};
const saving = computed(() => {
  const ex = all.value.find((r) => r.name === "Exalted Orb");
  return ex ? savings(ex.trend) : null;
});
const { tabs } = useLedger();
const counts = computed(() => {
  const out = new Map<string, number>();
  for (const t of tabs.value)
    for (const r of t.list)
      if (r.live) out.set(r.name, (out.get(r.name) ?? 0) + r.count);
  return out;
});
const mineOf = (name: string) => counts.value.get(name) ?? 0;
const onlyStarred = shallowRef(false);
const starredOnly = computed(() => !props.trends && onlyStarred.value);
const rows = computed(() => found.value.slice(0, most.value));
const more = computed(() => found.value.length - rows.value.length);
const found = computed(() => {
  const q = query.value.trim().toLowerCase();
  const list = all.value.filter(
    (r) =>
      (!type.value || r.type === type.value) &&
      (!q || r.name.toLowerCase().includes(q)),
  );
  if (starredOnly.value) return list.filter((r) => starred(r.name));
  if (props.trends) {
    // a handful of trades moves these, so their percentage is noise
    const known = (r: (typeof list)[number]) =>
      r.volume >= THIN && r.trend.call !== "unsure";
    const own = (r: (typeof list)[number]) =>
      mineOf(r.name) > 0 || starred(r.name);
    const big = list
      .filter((r) => !own(r) && known(r) && Math.abs(r.change) < 1000)
      .sort((a, b) => Math.abs(b.change) - Math.abs(a.change))
      .slice(0, 25);
    return [
      ...list
        .filter(own)
        .sort(
          (a, b) =>
            b.value * (mineOf(b.name) || 1) - a.value * (mineOf(a.name) || 1),
        ),
      ...big,
    ];
  }
  return list.sort((a, b) => b.volume - a.volume);
});

const starred = (name: string) => AppConfig().gloam.watch.includes(name);
function star(name: string) {
  const cfg = AppConfig().gloam;
  cfg.watch = starred(name)
    ? cfg.watch.filter((x) => x !== name)
    : [...cfg.watch, name];
}

const priceOf = (div: number) => {
  const ex = divToEx(div);
  return ex == null ? `${num(div)} div` : fmtEx(ex);
};
function spark(points: Array<number | null>) {
  const p = points.flatMap((y, x) => (y == null ? [] : [[x, y]]));
  if (p.length < 2) return "";
  const ys = p.map((q) => q[1]);
  const min = Math.min(...ys);
  const span = Math.max(...ys) - min || 1;
  return p
    .map(
      ([x, y]) =>
        `${(1 + (58 * x) / (points.length - 1)).toFixed(1)},${(14 - (12 * (y - min)) / span).toFixed(1)}`,
    )
    .join(" ");
}
</script>

<style lang="postcss" module>
.chip {
  @apply rounded-full border border-gray-700 px-2.5 py-1 leading-none text-gray-300;

  &:hover {
    @apply border-ember-600 text-gray-100;
  }
  &[aria-pressed="true"] {
    @apply border-ember-500 bg-ember-900 text-gray-100;
  }
}
.press {
  cursor: pointer;
  &:hover {
    @apply bg-gray-900;
  }
}
.row td {
  @apply border-t border-gray-700 py-1;
}
</style>
