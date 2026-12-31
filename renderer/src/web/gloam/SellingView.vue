<template>
  <p v-if="!open.length && !sold.length" class="text-gray-400">
    Check one of your listings in the game and it is kept here with its price
    and age. For something you just priced, press "Listed" under Checked. Or
    type one in.
  </p>
  <div class="flex flex-wrap gap-2">
    <button
      v-if="!adding"
      class="btn"
      data-test="list-add"
      @click="adding = 'listing'"
    >
      Add a listing
    </button>
    <button v-if="!adding" class="btn" @click="adding = 'sale'">
      Add a sale
    </button>
  </div>
  <sale-form
    v-if="adding"
    :key="adding"
    :sold="adding === 'sale'"
    @done="adding = ''"
  />
  <p v-if="gone" class="text-gray-300">
    Removed {{ gone.length > 1 ? `${gone.length} listings` : gone[0].name }}.
    <button class="btn ml-1" @click="back">Undo</button>
  </p>
  <p v-if="batch" class="tnum text-gray-300" data-test="batch">
    Marked {{ batch.sales.length }} as sold{{
      batch.read ? " from your Sales History" : ""
    }}, {{ fmtEx(batch.ex) }} together.
    <button class="btn ml-1" data-test="batch-undo" @click="takeBack">
      Undo
    </button>
  </p>

  <section v-if="maybes.length" :class="$style.maybe" data-test="maybe">
    <div class="flex flex-wrap items-baseline gap-3">
      <h3 class="font-poe-sc flex-1 text-lg text-gray-100">Probably sold</h3>
      <button
        v-if="clear.length > 1"
        class="btn-main"
        data-test="maybe-all"
        @click="confirm(clear.map((s) => s.key))"
      >
        All {{ clear.length }} sold
      </button>
      <button v-if="maybes.length > 1" class="btn" @click="deny(keys(maybes))">
        None of them
      </button>
    </div>
    <p v-if="clear.length < maybes.length" class="text-gray-400">
      Where several of yours fit one sale, press Sold on the right one.
    </p>
    <ul>
      <li
        v-for="s in maybes"
        :key="s.key"
        class="flex items-center gap-2 border-t border-gray-700 py-1"
        data-test="maybe-row"
      >
        <item-art
          :named="s.art ?? s.name"
          :glyph="GLYPH[s.kind ?? 'other']"
          :size="2"
        />
        <span class="min-w-0 flex-1"
          ><span class="text-gray-100">{{ s.name }}</span>
          <span class="tnum block text-gray-400">{{ why(s) }}</span></span
        >
        <button class="btn" @click="confirm([s.key])">Sold</button>
        <button class="btn" @click="deny([s.key])">Still there</button>
      </li>
    </ul>
  </section>

  <template v-if="open.length">
    <history-box />
    <p v-if="nameless" class="text-ember-400" data-test="nameless">
      {{ sayNameless(nameless) }}
    </p>
    <filter-bar :by="by" :none="!rows.length">
      <label class="flex items-center gap-1 text-gray-300"
        ><input v-model="todo" type="checkbox" data-test="todo" /> Needs a new
        price</label
      >
      <select v-model="order" :class="$style.input" aria-label="Order">
        <option v-for="(says, k) in ORDER" :key="k" :value="k">
          {{ says }}
        </option>
      </select>
    </filter-bar>
    <div
      v-if="rows.length"
      class="flex min-h-[2rem] flex-wrap items-center gap-3 text-gray-300"
    >
      <label class="flex items-center gap-2"
        ><input
          type="checkbox"
          :checked="ticked.length === rows.length"
          :indeterminate="ticked.length > 0 && ticked.length < rows.length"
          data-test="tick-all"
          @change="tickAll"
        />
        {{
          ticked.length
            ? `${ticked.length} ticked`
            : rows.length < open.length
              ? `Tick these ${rows.length}`
              : "Tick all"
        }}</label
      >
      <template v-if="ticked.length">
        <button class="btn-main" data-test="ticked-sold" @click="soldTicked">
          Sold
        </button>
        <button class="btn" data-test="ticked-down" @click="downTicked">
          Not on sale any more
        </button>
      </template>
    </div>
    <table v-if="rows.length" class="tnum w-full" data-test="selling">
      <tbody>
        <template v-for="(s, i) in rows" :key="s.key">
          <tr v-if="order === 'type' && typeAt(i) !== typeAt(i - 1)">
            <th
              colspan="6"
              class="font-poe-sc pt-3 text-left text-lg font-normal text-gray-100"
              data-test="type-head"
            >
              {{ typeAt(i) }}
            </th>
          </tr>
          <tr :class="$style.row" data-test="listing">
            <td v-if="editing === s.key" colspan="6">
              <sale-form :sale="s" @done="editing = ''" />
            </td>
            <template v-else>
              <td class="w-6">
                <input
                  type="checkbox"
                  :checked="picked.has(s.key)"
                  :aria-label="`Tick ${s.name}`"
                  data-test="tick"
                  @change="tick(s.key)"
                />
              </td>
              <td>
                <item-art
                  class="float-left mr-2"
                  :named="s.art ?? s.name"
                  :glyph="GLYPH[s.kind ?? 'other']"
                  :size="2.25"
                />
                <span class="text-gray-100">{{ s.name }}</span>
                <span class="block text-gray-500">{{
                  s.bare
                    ? `No name saved, first seen ${whenOf(s.at)}`
                    : s.mods?.join(", ")
                }}</span>
              </td>
              <td class="text-gray-100">
                {{ num(s.amount) }} {{ s.currency }}
              </td>
              <td class="text-gray-400" :title="`Listed ${day(s.at)}`">
                {{ howLong(now - s.pricedAt) }}
              </td>
              <td :class="s.nudge.act ? 'text-ember-400' : 'text-gray-500'">
                {{ s.nudge.text }}
              </td>
              <td class="whitespace-nowrap text-right">
                <button class="btn" @click="markSold(s.key)">Sold</button>
                <button class="btn ml-1" @click="editing = s.key">Edit</button>
                <button
                  title="Not on sale any more"
                  class="ml-2 text-gray-600 hover:text-gray-200"
                  @click="takeDown([s])"
                >
                  <i class="fas fa-times" />
                </button>
              </td>
            </template>
          </tr>
        </template>
      </tbody>
    </table>
    <p class="tnum text-gray-300">
      <template v-if="rows.length < open.length"
        >{{ rows.length }} shown for {{ fmtEx(worth(rows)) }}, of </template
      >{{ open.length }} on sale for {{ fmtEx(worth(open)) }} together
    </p>
    <p class="text-gray-500">
      After changing a price in the game, check the item again or press Edit.
      "Try" after 3 days is a rule of thumb: 15% lower.
    </p>
  </template>

  <section v-if="open.length || sold.length" data-test="lore">
    <div class="mt-2 flex items-baseline gap-4">
      <h3 class="font-poe-sc text-lg text-gray-100">
        What your sales say about the prices
      </h3>
      <label class="flex items-center gap-1 text-gray-300"
        ><input v-model="cfg.learn" type="checkbox" @change="saveConfig()" />
        Correct my prices with it</label
      >
    </div>
    <p v-if="count < ENOUGH" class="tnum text-gray-400">
      {{ count }} of {{ ENOUGH }} so far. Mark what sells, and check your
      listings now and then: one that sits unsold counts too. Then the next
      prices are corrected with it.
    </p>
    <table v-else class="tnum w-full" style="max-width: 44rem">
      <tr class="text-left text-gray-500">
        <th class="font-normal">Kind</th>
        <th class="font-normal">Sold</th>
        <th class="font-normal">Sat unsold</th>
        <th class="text-right font-normal">Next prices</th>
      </tr>
      <tr v-for="k in kinds" :key="k.kind" :class="$style.row">
        <td class="text-gray-100 first-letter:uppercase">
          {{ KIND[k.kind] }}
        </td>
        <td>{{ k.sold }}</td>
        <td>{{ k.sat }}</td>
        <td
          class="text-right"
          :class="k.by ? 'text-gray-100' : 'text-gray-500'"
        >
          {{ k.by || "as they are" }}
        </td>
      </tr>
    </table>
    <why-box title="How this works">
      <p>
        The app aims at a price that sells within about a day. When yours go in
        an hour, the price was too low. When they sit for days, it was too high.
        A kind you sold little of leans on the others, for a small part.
      </p>
      <p>
        One sale proves little, so the correction starts small and grows with
        each one, up to 50% more or 40% less. Newer sales count more, and only
        this league's count. It never asks more than something better is up for.
      </p>
    </why-box>
  </section>

  <p v-if="sold.length" class="tnum text-gray-300">
    Sold for {{ fmtEx(day1.ex) }} in 24 hours, {{ fmtEx(week.ex) }} in 7 days.
    <button class="btn ml-1" @click="go({ tab: 'market', view: 'sold' })">
      All {{ sold.length }} sold
    </button>
  </p>
</template>

<script lang="ts">
import { shallowRef } from "vue";
/** stays as you left it when you come back to the page */
const view = {
  todo: shallowRef(false),
  order: shallowRef<
    "todo" | "type" | "name" | "cheap" | "dear" | "old" | "young"
  >("todo"),
};
</script>

<script setup lang="ts">
import ItemArt from "@/web/ui/ItemArt.vue";
import { GLYPH } from "./sales";
import { computed, reactive } from "vue";
import { AppConfig, saveConfig } from "../Config";
import FilterBar from "./FilterBar.vue";
import HistoryBox from "./HistoryBox.vue";
import { orderOf, typeOfItem } from "./item-type";
import { useFilter } from "./use-filter";
import { ENOUGH, Kind, KIND, percent } from "./learn";
import { go } from "./nav";
import SaleForm from "./SaleForm.vue";
import { howLong, Sale, sayNameless, soldSince, whenOf } from "./sales";
import WhyBox from "./WhyBox.vue";
import { useSales } from "./use-sales";
import { num, useMoney } from "./useMoney";

const {
  open,
  sold,
  now,
  list,
  lore,
  lesson,
  markSold,
  markAll,
  undoAll,
  confirm,
  deny,
  eraseAll,
  restoreAll,
} = useSales();
const { fmtEx } = useMoney();
type Row = (typeof open.value)[number];
const nameless = computed(() => open.value.filter((s) => s.bare).length);
const adding = shallowRef<"" | "listing" | "sale">("");
const editing = shallowRef("");
const keys = (all: Sale[]) => all.map((s) => s.key);
const worth = (all: Sale[]) => all.reduce((sum, s) => sum + s.ex, 0);

// ---- finding one
const typeOf = (s: Sale) => typeOfItem(s.name, s.art, s.kind);
const by = useFilter<Row>(
  "selling",
  () => open.value,
  (s) => ({
    name: s.name,
    type: typeOf(s),
    mods: s.mods,
    also: `${s.amount} ${s.currency}`,
  }),
);
const ORDER = {
  todo: "What to do first",
  type: "By type",
  name: "By name",
  cheap: "Cheapest first",
  dear: "Dearest first",
  old: "Oldest first",
  young: "Newest first",
};
const { todo, order } = view;
const SORTS: Record<keyof typeof ORDER, (a: Row, b: Row) => number> = {
  todo: () => 0,
  type: (a, b) =>
    orderOf(typeOf(a)) - orderOf(typeOf(b)) || a.name.localeCompare(b.name),
  name: (a, b) => a.name.localeCompare(b.name),
  cheap: (a, b) => a.ex - b.ex,
  dear: (a, b) => b.ex - a.ex,
  old: (a, b) => a.at - b.at,
  young: (a, b) => b.at - a.at,
};
const rows = computed(() =>
  by.shown
    .filter((s) => !(todo.value && by.worth) || s.nudge.act)
    .sort(SORTS[order.value]),
);
const typeAt = (i: number) => (rows.value[i] ? typeOf(rows.value[i]) : "");

// ---- several at once: only what you can see counts as ticked
const picked = reactive(new Set<string>());
const ticked = computed(() => rows.value.filter((s) => picked.has(s.key)));
const tick = (key: string) =>
  picked.has(key) ? picked.delete(key) : picked.add(key);
function tickAll() {
  const all = ticked.value.length === rows.value.length;
  for (const s of rows.value)
    if (all) picked.delete(s.key);
    else picked.add(s.key);
}
function soldTicked() {
  const at = Date.now();
  mine.value = at;
  markAll(keys(ticked.value), at);
  picked.clear();
}
function downTicked() {
  takeDown(ticked.value);
  picked.clear();
}
const mine = shallowRef(0);
/** the last ones marked together, to take back in one press */
const batch = computed(() => {
  const last = sold.value.filter(
    (s) => s.soldAt === mine.value || (s.read && now.value - s.soldAt! < 36e5),
  );
  if (!last.length) return null;
  const at = Math.max(...last.map((s) => s.soldAt!));
  const sales = last.filter((s) => s.soldAt === at);
  return { at, sales, read: sales[0].read, ex: worth(sales) };
});
function takeBack() {
  if (batch.value) undoAll(batch.value.sales, batch.value.at);
}

// ---- what looks sold
const maybes = computed(() =>
  open.value
    .filter((s) => s.maybe)
    // the ones that could be the same sale stand together
    .sort((a, b) => a.maybe!.id.localeCompare(b.maybe!.id)),
);
/** no other listing fits the same sale */
const clear = computed(() =>
  maybes.value.filter(
    (s) => maybes.value.filter((o) => o.maybe!.id === s.maybe!.id).length < 2,
  ),
);
function why(s: Sale) {
  const m = s.maybe!;
  if (m.from === "trade")
    return `You traded while ${m.said} waited for it, ${howLong(now.value - m.at)} ago`;
  const got = m.amount ? ` for ${m.amount} ${m.currency ?? ""}`.trimEnd() : "";
  const tag = `${num(s.amount)} ${s.currency}`;
  if (s.bare)
    return `${m.said} sold${got}. This one is up for ${tag}, first seen ${whenOf(s.at)}`;
  return !got || (m.amount === s.amount && m.currency === s.currency)
    ? `In your Sales History, up for ${tag}`
    : `Sold${got}, you asked ${tag}`;
}

const gone = shallowRef<Sale[] | null>(null);
function takeDown(all: Sale[]) {
  gone.value = all;
  eraseAll(all);
}
function back() {
  if (gone.value) restoreAll(gone.value);
  gone.value = null;
}
const cfg = computed(() => AppConfig().gloam);
const count = computed(() => lore.value.all.sold + lore.value.all.sat);
const kinds = computed(() =>
  (Object.keys(KIND) as Kind[]).flatMap((kind) => {
    const k = lore.value.kinds[kind];
    if (!k.sold && !k.sat) return [];
    const by = lesson(kind);
    return [
      {
        kind,
        sold: k.sold,
        sat: k.sat,
        by: by && `${percent(by.factor)} ${by.factor > 1 ? "higher" : "lower"}`,
      },
    ];
  }),
);
const day1 = computed(() => soldSince(list.value, now.value - 864e5));
const week = computed(() => soldSince(list.value, now.value - 7 * 864e5));
const day = (at: number) =>
  new Date(at).toLocaleDateString([], { day: "numeric", month: "short" });
</script>

<style lang="postcss" module>
.row td {
  @apply border-t border-gray-700 py-1 pr-3;
}
.input {
  @apply rounded border border-gray-700 bg-gray-900 px-2 py-1 text-gray-100;
}
.maybe {
  @apply rounded border border-ember-600 p-3;
}
</style>
