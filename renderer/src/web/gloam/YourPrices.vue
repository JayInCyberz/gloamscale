<template>
  <section data-test="your-prices">
    <h3 class="font-poe-sc mb-1 text-lg text-gray-100">Your own prices</h3>
    <form
      class="flex flex-wrap items-center gap-2 text-gray-400"
      @submit.prevent="add"
    >
      <input
        v-model="name"
        list="own-names"
        :class="$style.input"
        class="w-72"
        placeholder="Orb, rune, unique or white base"
        aria-label="Name"
        data-test="own-name"
      />
      <datalist id="own-names">
        <option v-for="n in shown" :key="n" :value="n" />
      </datalist>
      <input
        v-model.number="amount"
        type="number"
        min="0"
        step="any"
        :class="$style.input"
        class="tnum w-20 text-right"
        aria-label="Price"
        data-test="own-amount"
      />
      <select v-model="coin" :class="$style.input" aria-label="Currency">
        <option v-for="c in COINS" :key="c">{{ c }}</option>
      </select>
      <button
        class="btn"
        :disabled="!target || !(amount > 0)"
        data-test="own-add"
      >
        Set price
      </button>
      <span v-if="name.trim().length > 2 && !target && !shown.length"
        >No drop with that name.</span
      >
    </form>
    <p class="mt-1 leading-snug text-gray-500">
      They win over the looked-up price until you clear them. Rares are priced
      one by one on their sheet, because a filter can't see mods.
    </p>
    <filter-bar
      class="mt-2"
      :by="by"
      says="Search your prices"
      :none="!by.shown.length"
    />
    <ul v-if="by.shown.length" class="mt-2 flex flex-col gap-1">
      <li
        v-for="o in by.shown"
        :key="o.kind + o.key"
        class="tnum flex flex-wrap items-center gap-2 text-gray-300"
        data-test="own-row"
      >
        <item-art :named="o.name" :size="1.6" quiet />
        <span class="text-gray-100">{{
          o.kind === "white" ? `White ${o.name}` : o.name
        }}</span>
        <b class="text-ember-400">{{ num(o.amount) }} {{ o.coin }}</b>
        <span class="text-gray-500">
          {{
            [
              looked(o),
              o.kind === "item"
                ? "this one item, not in the filter"
                : `in the filter: ${stepName(o) || "does not light up"}`,
            ]
              .filter(Boolean)
              .join(", ")
          }}
        </span>
        <button class="btn" @click="clear(o)">Clear</button>
      </li>
    </ul>
  </section>
</template>

<script setup lang="ts">
import ItemArt from "@/web/ui/ItemArt.vue";
// Every price of your own, and a place to set one without the item at hand
import { computed, shallowRef } from "vue";
import { ITEM_BY_REF, UNIQUE_NS_NAMES } from "@/assets/data";
import FilterBar from "./FilterBar.vue";
import { typeOfItem } from "./item-type";
import { useFilter } from "./use-filter";
import { usePoeninja } from "../background/Prices";
import { chanceBases } from "./bases";
import { Coin, COINS, OwnPrice, OwnTarget } from "./own";
import { useLoot } from "./use-loot";
import { useOwn } from "./use-own";
import { num, useMoney } from "./useMoney";

const { list, set, clear } = useOwn();
const by = useFilter(
  "own",
  () => list.value,
  (o) => ({
    name: o.kind === "white" ? `White ${o.name}` : o.name,
    type: typeOfItem(o.name, o.kind === "item" ? undefined : o.key),
  }),
);
const { stepName } = useLoot();
const { fmtEx, divToEx } = useMoney();
const { listExchange, listPriced, dbVersion } = usePoeninja();

const names = computed(() => {
  // eslint-disable-next-line @typescript-eslint/no-unused-expressions
  dbVersion.value;
  const out = new Map<string, OwnTarget>();
  const put = (kind: OwnTarget["kind"], key: string, name = key) =>
    out.set(name.toLowerCase(), { kind, key, name });
  for (const n of UNIQUE_NS_NAMES()) put("unique", n);
  for (const r of listExchange()) put("drop", r.name);
  for (const b of chanceBases()) put("white", b);
  return out;
});
const prices = computed(() => {
  // eslint-disable-next-line @typescript-eslint/no-unused-expressions
  dbVersion.value;
  const out = new Map<string, number>();
  for (const r of listPriced())
    out.set(r.name, Math.min(out.get(r.name) ?? Infinity, r.value));
  return out;
});
function looked(o: OwnPrice) {
  const ex =
    o.kind === "drop" || o.kind === "unique"
      ? divToEx(prices.value.get(o.key) ?? 0)
      : null;
  return ex ? `poe.ninja says ${fmtEx(ex)}` : "";
}

const name = shallowRef("");
const amount = shallowRef<number>(0);
const coin = shallowRef<Coin>("exalted");
const target = computed((): OwnTarget | null => {
  const said = name.value.trim();
  const hit = names.value.get(said.toLowerCase());
  if (hit) return hit;
  // any other base counts as a white one
  const base = ITEM_BY_REF("ITEM", said)?.[0];
  return base && (base.armour || base.craftable)
    ? { kind: "white", key: said, name: said }
    : null;
});
/** a long list would slow every key press */
const shown = computed(() => {
  const said = name.value.trim().toLowerCase();
  if (said.length < 2) return [];
  return [...names.value]
    .filter(([n]) => n.includes(said))
    .slice(0, 30)
    .map(([, t]) => t.name);
});
function add() {
  if (!target.value || !(amount.value > 0)) return;
  set(target.value, amount.value, coin.value);
  name.value = "";
  amount.value = 0;
  coin.value = "exalted";
}
</script>

<style lang="postcss" module>
.input {
  @apply rounded border border-gray-700 bg-gray-900 px-2 py-1 text-gray-100;
}
</style>
