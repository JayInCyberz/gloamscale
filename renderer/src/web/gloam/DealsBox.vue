<template>
  <section v-if="open.length || done.length" data-test="deals">
    <h3 class="font-poe-sc text-lg text-gray-100">Your deals</h3>
    <p v-if="books.done" class="tnum text-gray-300" data-test="deals-verdict">
      {{ sayDeals(books, fmtEx) }}
      <template v-if="toGoal">{{ toGoal }}</template>
    </p>
    <ul>
      <li v-for="d in open" :key="d.id" :class="$style.row" data-test="deal">
        <item-art :named="d.name" :size="2" quiet />
        <span class="min-w-0 flex-1 text-gray-100"
          >{{ d.n > 1 ? `${d.n} × ` : "" }}{{ d.name }}
          <span class="block text-gray-500"
            >{{ howLong(now - d.at) }} ago, hoped for {{ fmtEx(d.hope)
            }}<template v-if="now - d.at > LONG"
              >. Two days is long: take what you can get for it.</template
            ></span
          >
        </span>
        <label class="text-gray-400"
          >Paid
          <input
            :value="round(d.ex)"
            type="number"
            min="0"
            step="any"
            :class="$style.num"
            @change="paid(d, numberOf($event))"
          />
          ex</label
        >
        <form class="text-gray-400" @submit.prevent="close(d)">
          <label
            >Got back
            <input
              v-model.number="got[d.id]"
              type="number"
              min="0"
              step="any"
              :placeholder="String(round(soldFor(d) ?? d.hope))"
              :class="$style.num"
              data-test="deal-got"
            />
            ex</label
          >
          <button class="btn ml-2" data-test="deal-sold">Sold</button>
        </form>
        <button
          title="I didn't buy this"
          class="text-gray-600 hover:text-gray-200"
          @click="forget(d)"
        >
          <i class="fas fa-times" />
        </button>
        <p v-if="soldFor(d) != null" class="w-full text-green-400">
          Your Sold list has it at {{ fmtEx(soldFor(d)!) }}. Press Sold to count
          it.
        </p>
      </li>
    </ul>
    <details v-if="done.length" class="mt-1">
      <summary class="cursor-pointer text-gray-400 hover:text-gray-100">
        Finished ones
      </summary>
      <ul class="tnum">
        <li v-for="d in done.slice(0, 20)" :key="d.id" :class="$style.row">
          <span class="flex-1 text-gray-300"
            >{{ d.n > 1 ? `${d.n} × ` : "" }}{{ d.name }}</span
          >
          <span class="text-gray-500"
            >{{ fmtEx(d.ex) }}, back {{ fmtEx(d.end!.ex) }}</span
          >
          <span :class="made(d) > 0 ? 'text-green-400' : 'text-red-400'"
            >{{ made(d) < 0 ? "−" : "+" }}{{ fmtEx(Math.abs(made(d))) }}</span
          >
          <button class="btn" @click="reopen(d)">Undo</button>
        </li>
      </ul>
    </details>
  </section>
</template>

<script setup lang="ts">
import ItemArt from "@/web/ui/ItemArt.vue";
// What you bought to sell on. The app can't see your trades, so you press.
import { computed, reactive } from "vue";
import { type Deal, dealBooks, type DealKind, made, sayDeals } from "./deals";
import { howLong } from "./sales";
import { useDeals } from "./use-deals";
import { useGoals } from "./use-goals";
import { useSales } from "./use-sales";
import { num } from "./useMoney";

const LONG = 48 * 36e5;
const props = defineProps<{ kind: DealKind }>();
const all = useDeals();
const { paid, sold, reopen, forget } = all;
const open = computed(() =>
  all.open.value.filter((d) => d.kind === props.kind),
);
const done = computed(() =>
  all.done.value.filter((d) => d.kind === props.kind),
);
const books = computed(() => dealBooks([...open.value, ...done.value]));
const { steps } = useGoals();
const { sold: sales, now } = useSales();
/** one coin for all of them, the one you type in */
const fmtEx = (ex: number) => `${num(ex)} ex`;
const got = reactive<Record<string, number | "">>({});
const round = (n: number) => Math.round(n * 100) / 100;
const numberOf = (e: Event) => Number((e.target as HTMLInputElement).value);

/** the same rare in your own Sold list, sold after you bought it */
const soldFor = (d: Deal) =>
  d.kind === "item"
    ? (sales.value.find((s) => s.name === d.name && s.soldAt! > d.at)?.ex ??
      null)
    : null;
function close(d: Deal) {
  const typed = got[d.id];
  sold(d, typeof typed === "number" ? typed : (soldFor(d) ?? d.hope));
  got[d.id] = "";
}
const toGoal = computed(() => {
  const goal = steps.value.find((s) => s.ex);
  const { net } = books.value;
  if (!goal?.ex || net < goal.ex * 0.01) return "";
  return net >= goal.ex
    ? `That pays for ${goal.goal.name}.`
    : `That is ${Math.round((100 * net) / goal.ex)}% of ${goal.goal.name}.`;
});
</script>

<style lang="postcss" module>
.row {
  @apply flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-gray-700 py-2 leading-snug;
}
.num {
  @apply w-20 rounded border border-gray-700 bg-gray-900 px-2 py-1 text-right text-gray-100;
}
</style>
