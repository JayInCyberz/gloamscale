<template>
  <div class="flex flex-col gap-5" data-test="craft-log">
    <section v-if="books.done">
      <h3 class="font-poe-sc text-lg text-gray-100" data-test="craft-verdict">
        {{ sayBooks(books, fmtEx) }}
      </h3>
      <p class="tnum text-gray-300">
        Spent {{ fmtEx(books.spent) }}, got back {{ fmtEx(books.back) }}.
        {{ books.sold }} sold, {{ books.kept }} kept, {{ books.failed }} came to
        nothing.
      </p>
      <p v-if="books.keptEx" class="tnum text-gray-500">
        {{ fmtEx(books.keptEx) }} of that is what you said the kept ones are
        worth, not money in hand.
      </p>
      <p v-if="books.blind" class="text-gray-500">
        {{ books.blind }} orbs had no price when you used them, so it cost a bit
        more.
      </p>
      <table v-if="kinds.length > 1" class="tnum mt-2" :class="$style.table">
        <tr v-for="k in kinds.slice(0, 6)" :key="k.name">
          <td class="text-gray-300">{{ k.name }}</td>
          <td class="text-gray-500">{{ k.n }}</td>
          <td class="text-right" :class="tone(k.net)">{{ signed(k.net) }}</td>
        </tr>
      </table>
    </section>

    <form class="flex flex-wrap items-end gap-3" @submit.prevent="begin">
      <label :class="$style.field"
        >What are you crafting on?
        <input
          v-model="name"
          class="w-60"
          placeholder="Such as Sapphire Ring"
          data-test="craft-name"
      /></label>
      <label :class="$style.field"
        >It cost
        <span
          ><input
            v-model.number="start"
            type="number"
            min="0"
            step="any"
            class="w-20 text-right"
          />
          ex</span
        >
      </label>
      <button class="btn" :disabled="!name.trim()" data-test="craft-begin">
        Start
      </button>
    </form>

    <section
      v-for="c in open"
      :key="c.id"
      :class="$style.open"
      data-test="craft-open"
    >
      <div class="flex items-baseline gap-3">
        <h3 class="font-poe-sc flex-1 text-lg text-gray-100">{{ c.name }}</h3>
        <span class="tnum text-gray-100"
          >{{ c.planned ? `${num(cost(c))} ex` : fmtEx(cost(c)) }} so far<span
            v-if="c.planned"
            class="text-gray-500"
            >, planned about {{ num(c.planned) }} ex</span
          ></span
        >
      </div>
      <p class="mt-1 text-gray-400">
        Press an orb each time you use one. Its price now is what counts.
        {{
          c.orbs?.length
            ? "These are the ones of your plan, in order; New base is for starting over."
            : ""
        }}
      </p>
      <p
        class="tnum mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-gray-400"
      >
        <label
          >The item cost
          <input
            :value="c.start"
            type="number"
            min="0"
            step="any"
            class="w-20 text-right"
            :class="$style.input"
            @change="setStart(c, $event)"
          />
          ex</label
        >
        <label
          >One press counts
          <input
            v-model.number="each"
            type="number"
            min="1"
            max="100"
            class="w-16 text-right"
            :class="$style.input"
            data-test="craft-each"
        /></label>
      </p>
      <div class="mt-1 flex flex-wrap gap-2">
        <button
          v-for="o in orbsOf(c)"
          :key="o"
          class="btn flex items-center gap-1"
          :title="priceTitle(c, o)"
          @click="press(c, o, many)"
        >
          <item-art :named="o === NEW_BASE ? c.name : o" :size="1.25" />{{
            short(o)
          }}<b v-if="countOf(c, o)" class="tnum text-ember-400"
            >×{{ countOf(c, o) }}</b
          >
        </button>
        <input
          v-model="other"
          list="craft-orbs"
          placeholder="Another orb, omen or essence"
          class="w-60"
          :class="$style.input"
          @change="addOther(c)"
        />
      </div>
      <p v-if="c.used.length" class="tnum mt-1 text-gray-500">
        <template v-for="(u, i) in c.used" :key="u.name"
          ><template v-if="i">, </template>{{ u.count }} {{ u.name }} ({{
            u.blind === u.count ? "no price" : fmtEx(u.ex)
          }})
          <button
            class="underline hover:text-gray-100"
            :aria-label="`One ${u.name} less`"
            @click="press(c, u.name, -1)"
          >
            one less
          </button></template
        >
      </p>
      <div class="mt-3 flex flex-wrap items-center gap-2">
        <span class="text-gray-400">How did it end?</span>
        <input
          v-model.number="amount[c.id]"
          type="number"
          min="0"
          step="any"
          class="w-20 text-right"
          :class="$style.input"
          aria-label="Price"
          data-test="craft-amount"
        />
        <select v-model="coin" :class="$style.input" aria-label="Currency">
          <option v-for="x in COINS" :key="x">{{ x }}</option>
        </select>
        <button
          class="btn"
          :disabled="!amount[c.id]"
          data-test="craft-sold"
          @click="finish(c, 'sold')"
        >
          Sold for that
        </button>
        <button
          class="btn"
          :disabled="!amount[c.id]"
          title="What you would have paid for one like it"
          @click="finish(c, 'kept')"
        >
          Kept, worth that
        </button>
        <button
          class="btn"
          data-test="craft-failed"
          @click="finish(c, 'failed')"
        >
          Came to nothing
        </button>
        <button class="text-gray-500 hover:text-red-400" @click="drop(c.id)">
          Remove
        </button>
      </div>
      <p v-if="soldSince(c).length" class="mt-2 text-gray-400">
        Or was it one of these sales?
        <button
          v-for="s in soldSince(c)"
          :key="s.key"
          class="btn ml-1"
          @click="fromSale(c, s)"
        >
          {{ s.name }}, {{ num(s.amount) }} {{ s.currency }}
        </button>
      </p>
    </section>
    <datalist id="craft-orbs">
      <option v-for="n in names" :key="n" :value="n" />
    </datalist>

    <section v-if="done.length">
      <h3 class="font-poe-sc text-lg text-gray-100">Finished</h3>
      <filter-bar
        class="my-2"
        :by="by"
        says="Search by item or orb"
        :none="!by.shown.length"
      />
      <table v-if="by.shown.length" class="tnum w-full" :class="$style.table">
        <tr>
          <th>Item</th>
          <th>Ended</th>
          <th class="text-right">Cost</th>
          <th class="text-right">Back</th>
          <th class="text-right">Made</th>
          <th></th>
        </tr>
        <tr v-for="c in by.shown" :key="c.id" data-test="craft-done">
          <td class="text-gray-100">
            {{ c.name }}
            <span class="block text-gray-500">{{
              c.used.map((u) => `${u.count} ${short(u.name)}`).join(", ") ||
              "no orbs"
            }}</span>
          </td>
          <td class="text-gray-400">
            {{ ENDED[c.end!.how]
            }}<span v-if="overPlan(c)" class="block text-gray-500">{{
              overPlan(c) === "over"
                ? "took more than planned"
                : "took less than planned"
            }}</span>
          </td>
          <td class="text-right">{{ fmtEx(cost(c)) }}</td>
          <td class="text-right">{{ fmtEx(c.end!.ex) }}</td>
          <td class="text-right" :class="tone(profit(c)!)">
            {{ signed(profit(c)!) }}
          </td>
          <td class="whitespace-nowrap text-right">
            <button
              class="text-gray-500 hover:text-gray-100"
              @click="reopen(c)"
            >
              Reopen
            </button>
            <button
              class="ml-3 text-gray-500 hover:text-red-400"
              @click="drop(c.id)"
            >
              Remove
            </button>
          </td>
        </tr>
      </table>
    </section>
    <p v-if="!crafts.length" class="text-gray-400">
      Write down each craft, the failed ones too. Only then the total tells you
      whether crafting pays or a lucky sale just felt like it.
    </p>
    <p v-else class="text-gray-500">
      Counted by you: the app can't see which orbs you use. Gold isn't in it.
    </p>
  </div>
</template>

<script setup lang="ts">
import { computed, reactive, shallowRef } from "vue";
import ItemArt from "../ui/ItemArt.vue";
import { AppConfig, saveConfig } from "../Config";
import FilterBar from "./FilterBar.vue";
import { typeOfItem } from "./item-type";
import { useFilter } from "./use-filter";
import { useLeagues } from "../background/Leagues";
import { usePoeninja } from "../background/Prices";
import {
  booksOf,
  byName,
  cost,
  Craft,
  NEW_BASE,
  orbsOf,
  overPlan,
  profit,
  Result,
  sayBooks,
  use,
} from "./craft-log";
import { startCraft } from "./use-craft-log";
import type { Coin } from "./goals";
import type { Sale } from "./sales";
import { useSales } from "./use-sales";
import { num, useMoney } from "./useMoney";

const COINS: Coin[] = ["exalted", "chaos", "divine"];
const ENDED: Record<Result, string> = {
  sold: "sold",
  kept: "kept",
  failed: "nothing",
};
const { fmtEx, toEx, itemEx } = useMoney();
const { listExchange, dbVersion } = usePoeninja();
const leagues = useLeagues();
const { sold } = useSales();
const cfg = computed(() => AppConfig().gloam);
/** prices of two leagues don't add up */
const crafts = computed(() =>
  cfg.value.crafts.filter(
    (c) => !c.league || c.league === (leagues.selectedId.value ?? c.league),
  ),
);
const open = computed(() => crafts.value.filter((c) => !c.end));
const done = computed(() =>
  crafts.value.filter((c) => c.end).sort((a, b) => b.end!.at - a.end!.at),
);
const by = useFilter(
  "crafts",
  () => done.value,
  (c) => ({
    name: c.name,
    type: typeOfItem(c.name),
    also: `${ENDED[c.end!.how]} ${c.used.map((u) => u.name).join(" ")}`,
  }),
);
const books = computed(() => booksOf(crafts.value));
const kinds = computed(() => byName(crafts.value));
const names = computed(() =>
  (dbVersion.value ? listExchange() : []).map((r) => r.name).sort(),
);

const name = shallowRef("");
const start = shallowRef<number | "">("");
function begin() {
  startCraft({ name: name.value.trim(), start: Number(start.value) || 0 });
  name.value = "";
  start.value = "";
}

const other = shallowRef("");
const short = (n: string) =>
  n.replace(/ Orb$|^Orb of /, "").replace(" Orb of", "");
const countOf = (c: Craft, o: string) =>
  c.used.find((u) => u.name === o)?.count ?? 0;
const priceOf = (c: Craft, o: string) =>
  o === "Exalted Orb" ? 1 : o === NEW_BASE ? c.start : itemEx(o);
const priceTitle = (c: Craft, o: string) => {
  const ex = priceOf(c, o);
  return ex == null ? `${o}, no price` : `${o}, ${fmtEx(ex)}`;
};
function change(c: Craft, to: Partial<Craft>) {
  cfg.value.crafts = cfg.value.crafts.map((x) =>
    x.id === c.id ? { ...x, ...to } : x,
  );
  saveConfig();
}
const each = shallowRef<number | "">(1);
/** typed in after the fact: twenty at once */
const many = computed(() =>
  Math.max(1, Math.min(100, Math.round(Number(each.value)) || 1)),
);
function press(c: Craft, o: string, by: number) {
  let { used } = c;
  for (let i = 0; i < Math.abs(by); i++)
    used = use(used, o, by > 0 ? 1 : -1, priceOf(c, o));
  change(c, { used });
}
function setStart(c: Craft, e: Event) {
  const n = Number((e.target as HTMLInputElement).value);
  if (n >= 0) change(c, { start: n });
}
function addOther(c: Craft) {
  const want = other.value.trim().toLowerCase();
  const hit = names.value.find((n) => n.toLowerCase() === want);
  if (!hit) return;
  press(c, hit, many.value);
  other.value = "";
}

const amount = reactive<Record<string, number | "">>({});
const coin = shallowRef<Coin>("exalted");
function finish(c: Craft, how: Result) {
  const n = how === "failed" ? 0 : Number(amount[c.id]) || 0;
  const ex = toEx(n, coin.value);
  if (ex == null) return;
  change(c, {
    end: {
      how,
      ex,
      ...(n && { amount: n, coin: coin.value }),
      at: Date.now(),
    },
  });
  delete amount[c.id];
}
/** marked as sold on the Selling page since this craft began */
const soldSince = (c: Craft) =>
  sold.value
    .filter(
      (s) =>
        s.soldAt! >= c.at &&
        !crafts.value.some(
          (x) => x.end?.how === "sold" && x.end.at === s.soldAt,
        ),
    )
    .slice(0, 4);
const fromSale = (c: Craft, s: Sale) =>
  change(c, { end: { how: "sold", ex: s.ex, at: s.soldAt! } });
const reopen = (c: Craft) => change(c, { end: null });
function drop(id: string) {
  cfg.value.crafts = cfg.value.crafts.filter((c) => c.id !== id);
  saveConfig();
}
const signed = (ex: number) =>
  Math.abs(ex) < 0.05 ? "even" : `${ex > 0 ? "+" : "−"}${fmtEx(Math.abs(ex))}`;
const tone = (ex: number) =>
  Math.abs(ex) < 0.05
    ? "text-gray-300"
    : ex > 0
      ? "text-green-400"
      : "text-red-400";
</script>

<style lang="postcss" module>
.field {
  @apply flex flex-col text-gray-400;
}
.field input,
.input {
  @apply rounded border border-gray-700 bg-gray-900 px-2 py-1 text-gray-100;
}
.open {
  @apply border-l-2 border-ember-500 pl-3;
}
.table {
  th {
    @apply pr-4 font-normal text-gray-500;
    &:not(:global(.text-right)) {
      @apply text-left;
    }
  }
  td {
    @apply border-t border-gray-700 py-1 pr-4 align-top;
  }
  th:last-child,
  td:last-child {
    @apply pr-0;
  }
}
</style>
