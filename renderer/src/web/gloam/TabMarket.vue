<template>
  <div class="flex flex-col gap-3">
    <div class="flex items-center gap-2">
      <button
        v-for="v in VIEWS"
        :key="v.id"
        :class="[$style.view, { [$style.on]: view === v.id }]"
        @click="view = v.id"
      >
        {{ v.name
        }}<span v-if="badge(v.id)" class="tnum ml-1 text-ember-400">
          {{ badge(v.id) }}</span
        >
      </button>
      <div class="flex-1" />
      <button
        v-if="view !== 'selling'"
        class="btn"
        :disabled="busy"
        @click="refresh"
      >
        <i class="fas fa-sync-alt" :class="{ 'fa-spin': busy }" /> Refresh
      </button>
    </div>

    <template v-if="view === 'flips'">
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
                Buy at {{ num(f.buyAt) }} {{ f.buy }}, sell at
                {{ num(f.sellAt) }} {{ f.sell }}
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
          Hourly averages, not open orders. Check both live rates at the
          exchange before you buy.
        </p>
      </template>
      <p v-else class="text-gray-400">Press Refresh to look for flips.</p>
    </template>

    <selling-view v-else-if="view === 'selling'" />

    <bargain-view v-else-if="view === 'bargains'" />

    <stash-view v-else-if="view === 'stash'" />

    <trade-view v-else-if="view === 'buyers'" />

    <alerts-view v-else-if="view === 'alerts'" />

    <template v-else-if="view === 'checked'">
      <p v-if="!checked.length" class="text-gray-400">
        Items you price check show up here, with a price for each.
      </p>
      <template v-else>
        <table class="tnum w-full" data-test="checked">
          <tbody>
            <tr v-for="c in checked" :key="c.key" :class="$style.row">
              <td>
                <span class="flex items-center gap-2">
                  <item-art
                    :icon="c.item.info.icon"
                    :category="c.item.category"
                    :rarity="c.item.rarity"
                    :size="1.75"
                  />{{ c.name }}
                  <span v-if="c.count > 1" class="text-gray-500"
                    >×{{ c.count }}</span
                  >
                </span>
              </td>
              <td class="text-gray-400">
                {{ c.call }}{{ c.thin ? ", few to compare" : "" }}
              </td>
              <td class="text-right text-gray-100">
                {{ c.ex == null ? "" : c.listed ? listTag(c.ex) : fmtEx(c.ex) }}
              </td>
              <td class="w-24 whitespace-nowrap text-right">
                <button
                  v-if="c.ex != null && c.listed && !onSale(c.key)"
                  class="btn mr-2"
                  title="You put it up at this price"
                  @click="listIt(c)"
                >
                  Listed
                </button>
                <button
                  title="Remove"
                  class="text-gray-600 hover:text-gray-200"
                  @click="forget(c.key)"
                >
                  <i class="fas fa-times" />
                </button>
              </td>
            </tr>
          </tbody>
        </table>
        <div class="flex items-center gap-3">
          <p class="tnum flex-1 text-gray-300">
            {{ worth.count }} to sell, about {{ fmtEx(worth.ex) }} together
          </p>
          <button class="btn" @click="checked = []">Clear list</button>
        </div>
      </template>
      <p v-if="rateLine" class="tnum text-gray-500">{{ rateLine }}</p>
    </template>

    <template v-else>
      <p v-if="view === 'movers'" class="text-gray-400">
        What you have or starred comes first, then the biggest moves of the
        week. Click a row for its chart and the reason.
        <span v-if="saving" class="block text-gray-100" data-test="saving">{{
          saving
        }}</span>
      </p>
      <div class="flex items-center gap-4">
        <input
          v-model="query"
          class="flex-1 rounded border border-gray-700 bg-gray-900 px-2 py-1"
          placeholder="Find a currency"
        />
        <label v-if="view === 'prices'" class="flex items-center gap-2">
          <input v-model="onlyStarred" type="checkbox" data-test="starred" />
          Only starred
        </label>
      </div>
      <p v-if="!rows.length" class="text-gray-400">
        {{
          loading()
            ? "Loading prices…"
            : query
              ? "Nothing by that name."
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
            <th class="text-right font-normal">Change</th>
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
                  r.change > 0
                    ? 'text-green-400'
                    : r.change < 0
                      ? 'text-red-400'
                      : 'text-gray-500'
                "
              >
                {{ r.change > 0 ? "+" : r.change < 0 ? "−" : ""
                }}{{ Math.round(Math.abs(r.change)) }}%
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
      <p class="text-gray-500">
        poe.ninja, refreshed about every half hour. "Hold" and "sell now" follow
        the past week, and a trend can turn at any time. Rares have no trend,
        because no two are the same.
      </p>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, shallowRef, toRef, watch } from "vue";
import ItemArt from "../ui/ItemArt.vue";
import { AppConfig } from "../Config";
import { Host } from "../background/IPC";
import { usePoeninja } from "../background/Prices";
import { useLeagues } from "../background/Leagues";
import { loadFlips } from "./flips";
import { views, wanted } from "./nav";
import { Checked, checked, forget, worth } from "./checked";
import { savings, THIN, trendOf } from "./trends";
import TrendChart from "./TrendChart.vue";
import { useLedger } from "./use-ledger";
import { hash } from "./history";
import { toListPrice } from "./build";
import StashView from "./StashView.vue";
import TradeView from "./TradeView.vue";
import BargainView from "./BargainView.vue";
import AlertsView from "./AlertsView.vue";
import SellingView from "./SellingView.vue";
import { useAlerts } from "./use-alerts";
import { useSales } from "./use-sales";
import { kindOf } from "./learn";
import { num, useMoney } from "./useMoney";

const VIEWS = (
  [
    { id: "selling", name: "Selling" },
    { id: "stash", name: "Stash" },
    { id: "buyers", name: "Buyers" },
    { id: "bargains", name: "Bargains" },
    { id: "flips", name: "Flips" },
    { id: "prices", name: "Prices" },
    { id: "movers", name: "Trends" },
    { id: "alerts", name: "Alerts" },
    { id: "checked", name: "Checked" },
    // in a browser that list stands beside the tabs
  ] as const
).filter((v) => v.id !== "checked" || !Host.isBrowserTab);
const view = toRef(views, "market");
const query = toRef(wanted, "price");
const busy = ref(false);
const error = ref("");
const flips = shallowRef<Awaited<ReturnType<typeof loadFlips>>>();

const leagues = useLeagues();
const { listExchange, dbVersion, queuePricesFetch, initialLoading } =
  usePoeninja();
const { divToEx, fmtEx, listTag, rates } = useMoney();
const rateLine = computed(() => {
  const { chaos, divine } = dbVersion.value ? rates() : {};
  return chaos && divine
    ? `Rates now: 1 divine is ${num(divine / chaos)} chaos or ${num(divine)} exalted. 1 chaos is ${num(chaos)} exalted.`
    : "";
});
const loading = initialLoading;

const { open, saw } = useSales();
const due = computed(() => open.value.filter((s) => s.nudge.act).length);
const { alerts } = useAlerts();
const badge = (id: string) =>
  id === "selling"
    ? due.value
    : id === "alerts"
      ? alerts.value.filter((a) => a.hit).length
      : 0;
const onSale = (key: string) => open.value.some((s) => s.key === hash(key));
function listIt(c: Checked) {
  const { amount, currency } = toListPrice(c.ex!, rates());
  saw({
    key: hash(c.key),
    name: c.name,
    amount,
    currency,
    ex: c.ex!,
    league: leagues.selectedId.value,
    ...(c.est && { est: c.est, thin: c.thin, kind: kindOf(c.item) }),
  });
}

const all = computed(() =>
  (dbVersion.value ? listExchange() : []).map((r) => ({
    ...r,
    trend: trendOf(r.points, r.volume),
  })),
);
/** you pay with these, so there is nothing to sell or hold */
const COIN = new Set(["Divine Orb", "Exalted Orb"]);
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
const starredOnly = computed(
  () => view.value === "prices" && onlyStarred.value,
);
const rows = computed(() => {
  const q = query.value.trim().toLowerCase();
  const list = all.value.filter((r) => !q || r.name.toLowerCase().includes(q));
  if (starredOnly.value) return list.filter((r) => starred(r.name));
  if (view.value === "movers") {
    // under half a divine a day the percentage is noise
    const own = (r: (typeof list)[number]) =>
      mineOf(r.name) > 0 || starred(r.name);
    const big = list
      .filter((r) => !own(r) && r.volume >= THIN && Math.abs(r.change) < 1000)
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
  return list.sort((a, b) => b.volume - a.volume).slice(0, 40);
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
const clock = (ms: number) =>
  new Date(ms).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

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

async function refresh() {
  queuePricesFetch();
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

watch(
  leagues.selectedId,
  (id) => {
    flips.value = undefined;
    if (id) refresh();
  },
  { immediate: true },
);
</script>

<style lang="postcss" module>
.press {
  cursor: pointer;
  &:hover {
    @apply bg-gray-900;
  }
}
.view {
  @apply rounded px-3 py-1.5 leading-none text-gray-400;
  &:hover {
    @apply text-gray-100;
  }
}
.on {
  @apply bg-gray-700 text-gray-100;
}
.flip {
  @apply flex items-center gap-4 border-t border-gray-700 py-2;
}
.row td {
  @apply border-t border-gray-700 py-1;
}
</style>
