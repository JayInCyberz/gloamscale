<template>
  <div class="flex flex-col gap-3" data-test="sold-view">
    <button
      v-if="!adding"
      class="btn self-start"
      data-test="sold-add"
      @click="adding = true"
    >
      Add a sale
    </button>
    <sale-form v-if="adding" sold @done="adding = false" />
    <p v-if="gone" class="text-gray-300">
      Removed {{ gone.name }}.
      <button class="btn ml-1" @click="back">Undo</button>
    </p>

    <filter-bar :by="by" says="Search what you sold" :none="!hits.length">
      <select v-model="days" :class="$style.input" aria-label="When">
        <option :value="1">Past 24 hours</option>
        <option :value="7">Past 7 days</option>
        <option :value="30">Past 30 days</option>
        <option :value="0">All time</option>
      </select>
      <select v-model="order" :class="$style.input" aria-label="Order">
        <option value="newest">Newest first</option>
        <option value="dearest">Dearest first</option>
        <option value="cheapest">Cheapest first</option>
      </select>
      <select
        v-if="leagues.length > 1"
        v-model="league"
        :class="$style.input"
        aria-label="League"
      >
        <option value="">Every league</option>
        <option v-for="l in leagues" :key="l">{{ l }}</option>
      </select>
    </filter-bar>
    <template v-if="hits.length">
      <div>
        <p class="tnum text-lg text-gray-100" data-test="sold-total">
          {{ all.count }} sold for {{ fmtEx(all.ex)
          }}<span v-if="all.count > 1" class="text-gray-400"
            >, {{ fmtEx(all.ex / all.count) }} each on average</span
          >
        </p>
        <p v-if="all.kinds.length > 1" class="tnum text-gray-400">
          {{
            all.kinds
              .slice(0, 4)
              .map((k) => `${KIND[k.kind]} ${fmtEx(k.ex)}`)
              .join(", ")
          }}
        </p>
      </div>
      <table class="tnum w-full" data-test="sold">
        <tbody>
          <tr
            v-for="s in hits.slice(0, most)"
            :key="s.key + s.soldAt"
            :class="$style.row"
          >
            <td v-if="same(s)" colspan="4">
              <sale-form sold :sale="s" @done="editing = null" />
            </td>
            <template v-else>
              <td class="text-gray-100">
                <item-art
                  class="float-left mr-2"
                  :named="s.art ?? s.name"
                  :glyph="GLYPH[s.kind ?? 'other']"
                  :size="2.25"
                />
                {{ s.name }}
                <span v-if="s.mods?.length" class="block text-gray-400">{{
                  s.mods.join(", ")
                }}</span>
                <span class="block text-gray-500">{{ about(s) }}</span>
              </td>
              <td class="whitespace-nowrap text-gray-400">
                {{ day(s.soldAt!) }}
              </td>
              <td class="whitespace-nowrap text-right text-gray-100">
                {{ num(s.amount) }} {{ s.currency }}
                <span
                  v-if="s.currency !== 'exalted'"
                  class="block text-gray-500"
                  >{{ num(s.ex) }} ex</span
                >
              </td>
              <td class="whitespace-nowrap text-right">
                <button class="btn" @click="editing = s">Edit</button>
                <button
                  v-if="!s.typed"
                  class="btn ml-1"
                  title="It hasn't sold: back on sale"
                  @click="undo(s.key, s.soldAt!)"
                >
                  Not sold
                </button>
                <button
                  title="Remove"
                  :aria-label="`Remove ${s.name}`"
                  class="ml-2 text-gray-600 hover:text-gray-200"
                  @click="remove(s)"
                >
                  <i class="fas fa-times" />
                </button>
                <button
                  v-if="s.est"
                  class="mt-1 block w-full text-right text-gray-500 underline hover:text-gray-100"
                  title="A gift or a favour says nothing about prices"
                  @click="mendSold(s.key, s.soldAt!, { skip: !s.skip })"
                >
                  {{ s.skip ? "Not learned from" : "Don't learn from it" }}
                </button>
              </td>
            </template>
          </tr>
        </tbody>
      </table>
      <div class="flex flex-wrap gap-2">
        <button v-if="hits.length > most" class="btn" @click="most += 100">
          Show more ({{ hits.length - most }} left)
        </button>
        <button class="btn" title="Paste it into a spreadsheet" @click="copy">
          {{ copied ? "Copied" : "Copy these as a table" }}
        </button>
      </div>
    </template>
    <p v-else-if="sold.length && !by.on" class="text-gray-400">
      Nothing sold in that time.
      <button class="btn ml-1" @click="reset">Show everything</button>
    </p>
    <p v-else-if="!sold.length" class="text-gray-400">
      Nothing here yet. Press Sold on a listing, or add a sale by hand.
    </p>
    <p class="text-gray-500">
      These are your own sales, as you marked them, worth what they were in
      exalted that day. One you add by hand uses today's rate. It counts in the
      totals but doesn't teach the app about prices, because it can't know how
      long the item was up.
    </p>
  </div>
</template>

<script setup lang="ts">
import ItemArt from "@/web/ui/ItemArt.vue";
import { GLYPH } from "./sales";
// Everything you sold, to search and to put right
import { computed, shallowRef, watch } from "vue";
import FilterBar from "./FilterBar.vue";
import { typeOfItem } from "./item-type";
import { useFilter } from "./use-filter";
import { KIND } from "./learn";
import { wanted } from "./nav";
import SaleForm from "./SaleForm.vue";
import { asTable, findSold, howLong, Sale, SoldFilter, takings } from "./sales";
import { useSales } from "./use-sales";
import { num, useMoney } from "./useMoney";

const { sold, now, undo, erase, restore, mendSold } = useSales();
const { fmtEx, listTag } = useMoney();

const days = shallowRef(0);
const league = shallowRef("");
const order = shallowRef<SoldFilter["by"]>("newest");
const inTime = computed(() =>
  findSold(sold.value, {
    text: "",
    kind: "",
    league: league.value,
    by: order.value,
    since: days.value ? now.value - days.value * 864e5 : 0,
  }),
);
const by = useFilter(
  "sold",
  () => inTime.value,
  (s) => ({
    name: s.name,
    type: typeOfItem(s.name, s.art, s.kind),
    mods: s.mods,
    also: `${s.amount} ${s.currency}`,
  }),
);
const hits = computed(() => by.shown);
function reset() {
  league.value = "";
  days.value = 0;
}
// the search sends you here with a name
watch(
  () => wanted.asked,
  () => {
    if (!wanted.sold) return;
    reset();
    by.clear();
    by.f.text = wanted.sold;
    wanted.sold = "";
  },
  { immediate: true },
);
const leagues = computed(() => [
  ...new Set(sold.value.flatMap((s) => s.league ?? [])),
]);
const all = computed(() => takings(hits.value));
const most = shallowRef(50);

const adding = shallowRef(false);
const editing = shallowRef<Sale | null>(null);
const same = (s: Sale) =>
  editing.value?.key === s.key && editing.value.soldAt === s.soldAt;
const gone = shallowRef<Sale | null>(null);
function remove(s: Sale) {
  gone.value = s;
  erase(s);
}
function back() {
  if (gone.value) restore(gone.value);
  gone.value = null;
}

const about = (s: Sale) =>
  [
    s.typed
      ? "Added by hand"
      : `Sold ${s.exact ? "after" : "within"} ${howLong(s.soldAt! - s.at)}`,
    s.est && `the app said ${listTag(s.est)}`,
  ]
    .filter(Boolean)
    .join(", ");
const cap = (s: string) => s[0].toUpperCase() + s.slice(1);
const day = (at: number) =>
  new Date(at).toLocaleDateString([], { day: "numeric", month: "short" });

const copied = shallowRef(false);
async function copy() {
  await navigator.clipboard.writeText(asTable(hits.value));
  copied.value = true;
  setTimeout(() => (copied.value = false), 2000);
}
</script>

<style lang="postcss" module>
.input {
  @apply rounded border border-gray-700 bg-gray-900 px-2 py-1 text-gray-100;
}
.row td {
  @apply border-t border-gray-700 py-1.5 pr-3 align-top;
  &:last-child {
    @apply pr-0;
  }
}
</style>
