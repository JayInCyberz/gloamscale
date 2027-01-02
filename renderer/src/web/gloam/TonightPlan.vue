<template>
  <section data-test="tonight">
    <div class="flex flex-wrap items-center gap-x-4 gap-y-2">
      <h3 class="font-poe-sc text-lg text-gray-100">Tonight's plan</h3>
      <span class="text-gray-400">I have</span>
      <div class="flex gap-1" role="radiogroup" aria-label="Time you have">
        <button
          v-for="t in TIMES"
          :key="t"
          role="radio"
          :aria-checked="on?.mins === t"
          :class="[$style.pick, { [$style.on]: on?.mins === t }]"
          @click="set({ mins: t })"
        >
          {{ sayMins(t) }}
        </button>
      </div>
      <span class="text-gray-400">for</span>
      <div class="flex gap-1" role="radiogroup" aria-label="What you want">
        <button
          v-for="a in AIMS"
          :key="a.id"
          role="radio"
          :aria-checked="on?.aim === a.id"
          :class="[$style.pick, { [$style.on]: on?.aim === a.id }]"
          @click="set({ aim: a.id })"
        >
          {{ a.name }}
        </button>
      </div>
      <button
        v-if="on"
        class="text-gray-500 hover:text-gray-100"
        title="Put the plan away"
        aria-label="Put the plan away"
        @click="clear"
      >
        <i class="fas fa-times" />
      </button>
    </div>

    <template v-if="on && tonight">
      <ol class="mt-2">
        <li
          v-for="s in tonight.steps"
          :key="s.id"
          :class="[$style.row, { [$style.done]: ticked(s.id) }]"
          :data-step="s.id"
        >
          <input
            type="checkbox"
            :checked="ticked(s.id)"
            :aria-label="`Done: ${s.title}`"
            class="mt-1"
            @change="tick(s.id)"
          />
          <span class="w-10 shrink-0 text-ember-400">{{ s.verb }}</span>
          <button class="min-w-0 flex-1 text-left" @click="go(s.to)">
            <span class="tnum block text-base leading-snug text-gray-100">{{
              s.title
            }}</span>
            <span
              v-if="!ticked(s.id)"
              class="tnum block leading-snug text-gray-400"
              >{{ s.why }}</span
            >
          </button>
          <span class="flex shrink-0 flex-col items-end gap-1">
            <span v-if="s.mins" class="tnum text-gray-300">{{
              long(s.mins)
            }}</span>
            <template v-if="s.id === 'run' && tier">
              <span v-if="running" class="text-gray-500">Being timed</span>
              <button
                v-else
                class="btn"
                title="Times your maps under Farm, Profit per hour, and counts what you check as loot"
                data-test="clock"
                @click="clock"
              >
                Start the clock
              </button>
            </template>
          </span>
        </li>
      </ol>
      <p v-if="tonight.expect" class="tnum mt-1 text-gray-300">
        {{ tonight.expect }}
      </p>
      <p class="mt-1 text-gray-500">
        Prices move fast, so look a price up again before you buy.
      </p>
    </template>
  </section>
</template>

<script setup lang="ts">
import { computed, watch } from "vue";
import { AppConfig, saveConfig } from "../Config";
import { usePoeninja } from "../background/Prices";
import { worth } from "./checked";
import { bestTier, comfort, type FarmPick } from "./farms";
import { go } from "./nav";
import {
  AIMS,
  isOn,
  Plan,
  planTonight,
  runeTrip,
  sayMins,
  TIMES,
} from "./plan";
import { playOf, needRes } from "./style";
import { isFree } from "./suggest";
import { COIN, trendsOf } from "./trends";
import { useDeals } from "./use-deals";
import { useFlips } from "./use-flips";
import { errandOf } from "./goals";
import { useGoals } from "./use-goals";
import { useLedger } from "./use-ledger";
import { useOffers } from "./use-offers";
import { useSales } from "./use-sales";
import { useMoney } from "./useMoney";
import type { XpAdvice } from "./xp";

const props = defineProps<{ farms: FarmPick[]; xp: XpAdvice }>();
const cfg = computed(() => AppConfig().gloam);
const { toEx, fmtEx, fmtRange, itemEx } = useMoney();
const { listExchange, dbVersion } = usePoeninja();
const { open: sales } = useSales();
const { steps: goals, have, rate } = useGoals();
const { buys, steps, lives } = useOffers();
/** what you only take out stands on Home by itself */
const fixes = computed(() => steps.value.filter((s) => !isFree(s)));
const { tabs, book, now, start } = useLedger();
const tier = computed(() => bestTier(cfg.value));
const running = computed(() => book.value.session.since != null);

const on = computed(() =>
  isOn(cfg.value.plan, now.value) ? cfg.value.plan : null,
);
function set(part: Partial<Plan>) {
  const { mins, aim } = on.value ?? { mins: 120, aim: "money" as const };
  cfg.value.plan = { mins, aim, ...part, at: Date.now(), done: [] };
  saveConfig();
}
function clear() {
  cfg.value.plan = null;
  saveConfig();
}
const ticked = (id: string) => on.value?.done.includes(id) ?? false;
function tick(id: string) {
  const p = on.value;
  if (!p) return;
  p.done = ticked(id) ? p.done.filter((x) => x !== id) : [...p.done, id];
  saveConfig();
}
function clock() {
  start();
  saveConfig();
}

const { fits, keep } = useFlips();
const { open: deals, purse } = useDeals();
/** the ones with some risk are for those who look for them */
const flips = computed(() =>
  fits.value
    .filter((r) => r.level === "low")
    .slice(0, 6)
    .map(({ flip, stake }) => ({
      name: flip.name,
      buy: flip.buy,
      sell: flip.sell,
      n: stake!.n,
      pay: stake!.pay,
      get: stake!.get,
      least: stake!.least,
    })),
);
const trades = computed(
  () =>
    on.value != null &&
    on.value.aim !== "xp" &&
    !playOf(cfg.value).ssf &&
    purse.value.free > 0,
);
watch(trades, (yes) => yes && keep(), { immediate: true });

const falling = computed(() => {
  if (!on.value) return [];
  const mine = new Map<string, number>();
  for (const t of tabs.value)
    for (const r of t.list)
      if (r.live && !COIN.has(r.name))
        mine.set(r.name, (mine.get(r.name) ?? 0) + (r.total ?? 0));
  if (!mine.size) return [];
  const list = dbVersion.value ? listExchange() : [];
  const trends = trendsOf(list);
  return list
    .filter(
      (r) =>
        (mine.get(r.name) ?? 0) >= 5 && trends.get(r.name)!.call === "sell",
    )
    .map((r) => ({ name: r.name, ex: mine.get(r.name)! }))
    .sort((a, b) => b.ex - a.ex);
});

const tonight = computed(() => {
  const p = on.value;
  const { ssf } = playOf(cfg.value);
  return (
    p &&
    planTonight({
      aim: p.aim,
      mins: p.mins,
      level: cfg.value.level,
      tier: tier.value,
      farms: props.farms,
      xp: props.xp,
      weak: comfort(needRes(cfg.value)).need.map((n) => n.el),
      due: ssf ? [] : sales.value.filter((s) => s.nudge.act),
      checked: ssf ? { count: 0, ex: 0 } : worth.value,
      falling: ssf ? [] : falling.value,
      flips: ssf ? [] : flips.value,
      held: ssf
        ? []
        : deals.value
            .filter((d) => d.kind === "exchange")
            .map(({ name, n }) => ({ name, n })),
      bids: ssf ? [] : buys.value,
      // nothing to search or buy when you play self-found
      next:
        fixes.value[0] && ssf
          ? { ...fixes.value[0], want: undefined, buy: undefined }
          : (fixes.value[0] ?? null),
      piece: ssf
        ? null
        : (fixes.value.slice(1).find((f) => f.want || f.buy) ?? null),
      gear: ssf
        ? null
        : (fixes.value.find(
            (f) =>
              f.want &&
              f.group === "gear" &&
              // one for that slot is on your list already
              !goals.value.some((s) => s.goal.about === f.want!.slot),
          ) ?? null),
      trip: ssf ? null : runeTrip(fixes.value, itemEx, fmtEx, lives.value),
      goal: ssf ? null : (goals.value[0] ?? null),
      errand: ssf ? null : errandOf(goals.value, fmtEx),
      have: have.value,
      rate: rate.value,
      paces: cfg.value.paces,
      now: now.value,
      divine: toEx(1, "divine"),
      fmtEx,
      fmtRange,
    })
  );
});
const long = (m: number) =>
  m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60}` : ""}`;
</script>

<style lang="postcss" module>
.pick {
  @apply rounded px-2 py-1 leading-none text-gray-400;
  &:hover {
    @apply text-gray-100;
  }
}
.on {
  @apply bg-gray-700 text-gray-100;
}
.row {
  @apply flex items-start gap-3 border-t border-gray-700 px-1 py-2;

  input {
    accent-color: theme("colors.ember.500");
  }
}
.done {
  opacity: 0.5;
}
</style>
