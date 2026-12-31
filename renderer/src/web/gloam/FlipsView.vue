<template>
  <div class="flex flex-col gap-4">
    <purse-line gold />
    <deals-box kind="exchange" />
    <p v-if="error" class="text-red-400">{{ error }}</p>
    <p v-else-if="busy && !flips" class="text-gray-400">
      Loading the last 4 hours of finished trades…
    </p>
    <template v-else-if="flips">
      <p v-if="!hasMoney" class="text-gray-100" data-test="no-money">
        Type in the currency you have, and each flip is sized to it.
      </p>
      <p v-else-if="!fits.length" class="text-gray-100" data-test="no-flips">
        No flip is worth the risk with your money this hour. Then keeping it is
        the better trade: run maps, and look again later.
      </p>
      <ul v-if="hasMoney" class="tnum">
        <li
          v-for="r in shown"
          :key="r.flip.id"
          :class="$style.flip"
          data-test="flip"
        >
          <item-art :named="r.flip.name" :size="2.25" />
          <div class="min-w-0 flex-1">
            <p>
              <span class="text-lg text-gray-100"
                >{{ r.stake!.n }} × {{ r.flip.name }}</span
              >
              <span class="ml-3" :class="TONE[r.level]">{{
                SAY_LEVEL[r.level]
              }}</span>
            </p>
            <p class="text-gray-300">
              Order them for {{ num(r.stake!.pay) }} {{ r.flip.buy }}, offer
              them for {{ num(r.stake!.get) }} {{ r.flip.sell }}, change that
              back to about {{ num(r.stake!.back) }} {{ r.flip.buy }}.
            </p>
            <p v-for="x in r.reasons" :key="x.text" class="text-gray-500">
              {{ x.text }}
            </p>
          </div>
          <div class="shrink-0 text-right">
            <p class="text-lg leading-tight text-green-400">
              {{ gain(r) }}
            </p>
            <p class="text-gray-500">
              {{ goldOf(r.stake!) }}
            </p>
            <button class="btn mt-1" data-test="flip-buy" @click="bought(r)">
              I bought these
            </button>
          </div>
        </li>
      </ul>
      <button
        v-if="hasMoney && fits.length > SHORT"
        class="btn self-start"
        data-test="flips-more"
        @click="all = !all"
      >
        {{ all ? "Show fewer" : `Show ${Math.min(fits.length, LONG)}` }}
      </button>
      <details v-if="others.length" :open="!hasMoney" data-test="flips-not">
        <summary class="cursor-pointer text-gray-400 hover:text-gray-100">
          {{ hasMoney ? "Not for you now" : "All gaps" }} ({{ rest }})
        </summary>
        <ul class="tnum">
          <li v-for="r in others" :key="r.flip.id" :class="$style.flip">
            <item-art :named="r.flip.name" :size="1.75" />
            <div class="min-w-0 flex-1">
              <p class="text-gray-300">{{ r.flip.name }}</p>
              <p class="text-gray-500">
                {{ hasMoney ? r.not : "" }}
                {{ r.reasons.map((x) => x.text).join(" ") }}
              </p>
            </div>
            <p class="shrink-0 text-right text-gray-500">
              {{ num(r.flip.buyAt) }} {{ r.flip.buy }} to
              {{ num(r.flip.sellAt) }} {{ r.flip.sell }}
              <span class="block"
                >gap of {{ Math.round(r.flip.profit * 100) }}%</span
              >
            </p>
          </li>
        </ul>
      </details>
      <p v-if="!flips.flips.length" class="text-gray-400">
        No gap held up in the last {{ flips.hours }} hours.
      </p>
      <why-box title="How to do one, and what can go wrong">
        <p>
          These need patience. Place an order at the price shown and let it
          wait: whoever is in a hurry comes to you. Taking what is offered on
          the spot costs more than the gap brings.
        </p>
        <p>
          Cheap things can bring several times their price, because somebody in
          a hurry pays a whole chaos for one that is worth a third of that. Gold
          and patience are what keep others from closing such a gap.
        </p>
        <p>
          Tried on real trades of 14 days, December 17 to 30, with 150 exalted:
          the gap was still there 12 hours later in 99 of 100 cases. Within
          those 12 hours the average price came back to your order in 4 of 5,
          and to your offer in 2 of 3, or in 9 of 10 if you go a fifth lower. So
          now and then an order just stays open.
        </p>
        <p>
          The prices are averages of finished trades up to
          {{ clock(flips.asOf) }}. Before you order, hold Alt over the market
          ratio at the exchange to see the open orders. If the gap is gone,
          leave it.
        </p>
        <p>
          The first number is what is left in the worst of these hours when you
          also sell for a fifth less, the second at the newest prices. Both are
          after rounding to whole coins, which the exchange insists on.
        </p>
        <p>
          Gold is paid when you place an order and lost when you cancel it. The
          fees are from guides of December 2026; the exchange shows the exact
          one.
        </p>
        <p>
          One flip gets at most a quarter of your money, about half that with
          some risk, and all deals together at most half. Below 150 exalted the
          shares are larger, or you couldn't start. They are a rule of thumb,
          and no flip is certain.
        </p>
      </why-box>
    </template>
    <p v-else class="text-gray-400">Press Refresh to look for flips.</p>
  </div>
</template>

<script setup lang="ts">
// Gaps in GGG's hourly exchange feed, sized to your money
import { computed, onMounted, shallowRef, watch } from "vue";
import ItemArt from "../ui/ItemArt.vue";
import { useLeagues } from "../background/Leagues";
import { usePoeninja } from "../background/Prices";
import DealsBox from "./DealsBox.vue";
import { loadFlips } from "./flips";
import PurseLine from "./PurseLine.vue";
import { type Level, SAY_LEVEL } from "./risk";
import { type Row, rowsOf, type Stake } from "./stake";
import { trendsOf } from "./trends";
import { useDeals } from "./use-deals";
import { num } from "./useMoney";
import WhyBox from "./WhyBox.vue";

const busy = shallowRef(false);
const error = shallowRef("");
const flips = shallowRef<Awaited<ReturnType<typeof loadFlips>>>();
const leagues = useLeagues();
const clock = (ms: number) =>
  new Date(ms).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

const { purse, recordOf, buy, open } = useDeals();
const { listExchange, dbVersion } = usePoeninja();
const trends = computed(() => trendsOf(dbVersion.value ? listExchange() : []));
const hasMoney = computed(() => purse.value.free + purse.value.tied > 0);
const rows = computed(() =>
  flips.value
    ? rowsOf(
        flips.value.flips,
        purse.value,
        flips.value.each,
        (name) => trends.value.get(name) ?? null,
        recordOf("exchange"),
        new Set(open.value.map((d) => d.name)),
      )
    : [],
);
const SHORT = 6;
const LONG = 24;
const all = shallowRef(false);
const fits = computed(() => rows.value.filter((r) => r.stake));
const shown = computed(() => fits.value.slice(0, all.value ? LONG : SHORT));
const rest = computed(() => rows.value.length - fits.value.length);
/** the ones that trade the most, since a long list helps nobody */
const others = computed(() => {
  const traded = ({ flip: f }: Row) =>
    f.units * f.buyAt * flips.value!.each[f.buy];
  return rows.value
    .filter((r) => !r.stake)
    .sort((a, b) => traded(b) - traded(a))
    .slice(0, LONG);
});
const TONE: Record<Level, string> = {
  low: "text-green-400",
  some: "text-ember-400",
  high: "text-red-400",
};
/** in the currency you pay with, so it can be put beside the price */
function gain(r: Row): string {
  const each = flips.value!.each[r.flip.buy];
  const low = num(r.stake!.least / each);
  const high = num(r.stake!.gain / each);
  return `+${low === high ? low : `${low} to ${high}`} ${r.flip.buy}`;
}
const goldOf = (s: Stake) =>
  `${s.gold.toLocaleString("en-US")} gold${s.more ? " and the item's own fee" : ""}`;
function bought(r: Row) {
  const { n, cost, least } = r.stake!;
  buy({ kind: "exchange", name: r.flip.name, n, ex: cost, hope: cost + least });
}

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
  @apply flex items-start gap-4 border-t border-gray-700 py-2;
}
</style>
