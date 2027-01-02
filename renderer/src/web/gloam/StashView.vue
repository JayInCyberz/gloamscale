<template>
  <div class="flex flex-col gap-4" data-test="stash">
    <div
      v-if="tabs.length || selling"
      class="flex flex-wrap items-baseline gap-x-8 gap-y-2"
    >
      <p>
        <span class="text-gray-400">Stash</span>
        <b class="tnum ml-2 text-2xl text-gray-100" data-test="stash-total">{{
          fmtEx(stashEx)
        }}</b>
      </p>
      <p v-if="selling">
        <span class="text-gray-400">On sale</span>
        <b class="tnum ml-2 text-lg text-gray-200">{{ fmtEx(selling) }}</b>
      </p>
      <p v-if="selling">
        <span class="text-gray-400">Together</span>
        <b class="tnum ml-2 text-lg text-gray-200">{{
          fmtEx(stashEx + selling)
        }}</b>
      </p>
      <p v-if="change" class="tnum text-gray-400">{{ change }}</p>
    </div>

    <form class="flex items-center gap-2" @submit.prevent="add">
      <input
        v-model="name"
        placeholder="Name of the tab, such as Currency"
        maxlength="30"
        class="w-72 rounded border border-gray-700 bg-gray-900 px-2 py-1"
      />
      <button class="btn">Count this tab</button>
    </form>
    <p v-if="target" class="rounded bg-ember-900 p-2 text-gray-100">
      Counting <b>{{ target.name }}</b>. In the game open that tab, press
      {{ checkKey }} once, then <b>=</b> or middle click on each stack. The bar
      at the top of the game shows the running total.
      <button class="btn ml-2" @click="book.countTo = null">Done</button>
    </p>
    <p v-else-if="!tabs.length" class="text-gray-400">
      Give a tab a name, then check each stack in it once, or type it in. Later
      you only check what changed. The game has no way for an app to read a
      whole tab at once.
    </p>

    <section v-if="held.length" data-test="stash-combine">
      <p class="text-gray-100">Put these together before you sell them:</p>
      <p v-for="h in held" :key="h.c.to" class="tnum text-gray-300">
        {{
          h.c.from.map((f) => `${num(f.n * h.sets)} ${f.name}`).join(" and ")
        }}
        into {{ num(h.sets) }} {{ h.c.to }}, {{ h.c.where }}:
        <span class="text-green-400"
          >about {{ fmtEx(divToEx(h.more) ?? 0) }} more</span
        >
      </p>
    </section>
    <filter-bar
      :by="by"
      says="Find something in any tab"
      :none="!by.shown.length"
    />
    <section
      v-for="t in tabs"
      v-show="!by.on || partOf(t.id).length"
      :key="t.id"
      :class="$style.tab"
    >
      <div class="flex items-baseline gap-3">
        <button
          class="flex-1 text-left"
          :aria-expanded="isOpen(t.id)"
          @click="open = open === t.id ? '' : t.id"
        >
          <i
            class="fas fa-fw mr-1 text-gray-500"
            :class="isOpen(t.id) ? 'fa-chevron-down' : 'fa-chevron-right'"
          /><b class="text-gray-100">{{ t.name }}</b>
          <span class="tnum ml-2 text-gray-500"
            ><template v-if="by.on">{{ partOf(t.id).length }} of </template
            >{{ t.list.length === 1 ? "1 kind" : `${t.list.length} kinds` }},
            counted {{ howLong(now - t.at) }} ago</span
          >
        </button>
        <span v-if="t.unpriced" class="tnum text-gray-500"
          >{{ t.unpriced }} without a price</span
        >
        <b class="tnum text-lg text-gray-100">{{ fmtEx(t.ex) }}</b>
        <button class="btn" @click="book.countTo = { to: 'tab', id: t.id }">
          Update
        </button>
        <button class="btn" @click="recount(t.id)">Start over</button>
        <button
          title="Remove this tab"
          class="text-gray-600 hover:text-gray-200"
          @click="dropTab(t.id)"
        >
          <i class="fas fa-times" />
        </button>
      </div>
      <table v-if="isOpen(t.id)" class="tnum mt-2 w-full">
        <tbody>
          <tr v-for="r in partOf(t.id)" :key="r.key">
            <td class="py-0.5">
              <span class="flex items-center gap-2"
                ><item-art :named="r.art ?? r.name" :size="1.5" />{{ r.name
                }}<span
                  v-if="needOf(r.name)"
                  class="text-green-400"
                  data-test="need"
                  >keep {{ Math.min(r.count, needOf(r.name)) }}, What to fix
                  needs {{ needOf(r.name) > 1 ? "them" : "it" }}</span
                ></span
              >
            </td>
            <td class="text-right text-gray-300">
              <input
                :value="r.count"
                type="number"
                min="0"
                step="1"
                :class="$style.count"
                :aria-label="`How many ${r.name}`"
                @change="recountRow(t.id, r, $event)"
              />
            </td>
            <td class="text-right text-gray-500">
              {{ r.ex == null ? "no price" : fmtEx(r.ex) }}
            </td>
            <td class="w-28 text-right text-gray-100">
              {{ r.total == null ? "" : fmtEx(r.total) }}
            </td>
            <td class="w-8 text-right">
              <button
                title="Not there any more"
                class="text-gray-600 hover:text-gray-200"
                @click="drop(t.id, r)"
              >
                <i class="fas fa-times" />
              </button>
            </td>
          </tr>
        </tbody>
      </table>
      <stack-form v-if="open === t.id" class="mt-2" @add="type(t.id, $event)" />
    </section>
    <p v-if="tabs.length" class="text-gray-500">
      Currency follows the poe.ninja price. Gear keeps the price from when you
      checked it. These are asking prices, so expect a bit less.
    </p>
  </div>
</template>

<script setup lang="ts">
import { computed, shallowRef } from "vue";
import ItemArt from "../ui/ItemArt.vue";
import { AppConfig } from "../Config";
import { heldCombos } from "./combine";
import FilterBar from "./FilterBar.vue";
import { playOf } from "./style";
import { useCombos } from "./use-combos";
import { typeOfItem } from "./item-type";
import { useFilter } from "./use-filter";
import type { PriceCheckWidget } from "@/web/overlay/interfaces";
import { amend, put, type Row } from "./ledger";
import { howLong } from "./sales";
import StackForm from "./StackForm.vue";
import { useLedger } from "./use-ledger";
import { useNeeds } from "./use-needs";
import { useSales } from "./use-sales";
import { num, useMoney } from "./useMoney";

const { book, tabs, stashEx, now, addTab, dropTab, recount, keepDay } =
  useLedger();
const { fmtEx, divToEx } = useMoney();
const { list: combos } = useCombos();
const { needOf } = useNeeds();
const held = computed(() => {
  if (playOf(AppConfig().gloam).ssf) return [];
  const counts = new Map<string, number>();
  for (const t of tabs.value)
    for (const r of t.list)
      if (r.live) counts.set(r.name, (counts.get(r.name) ?? 0) + r.count);
  return heldCombos(combos.value, (name) => counts.get(name) ?? 0);
});
const { open: listed } = useSales();
const selling = computed(() => listed.value.reduce((a, s) => a + s.ex, 0));
const name = shallowRef("");
const open = shallowRef("");
const by = useFilter(
  "stash",
  () => tabs.value.flatMap((t) => t.list.map((r) => ({ tab: t.id, r }))),
  ({ r }) => ({ name: r.name, type: typeOfItem(r.name, r.art) }),
);
/** while you look for something every tab that has it is open */
const isOpen = (id: string) => by.on || open.value === id;
const parts = computed(() => {
  const out = new Map<string, Array<(typeof by.shown)[number]["r"]>>();
  for (const { tab, r } of by.shown) out.set(tab, [...(out.get(tab) ?? []), r]);
  return out;
});
const partOf = (id: string) => parts.value.get(id) ?? [];
const target = computed(() => {
  const to = book.value.countTo;
  return to?.to === "tab" ? tabs.value.find((t) => t.id === to.id) : undefined;
});
const checkKey = computed(() => {
  const w = AppConfig<PriceCheckWidget>("price-check")!;
  return `${w.hotkeyHold} + ${w.hotkey === "Equal" ? "=" : w.hotkey}`;
});
function add() {
  addTab(name.value);
  open.value = book.value.stash.tabs.at(-1)!.id;
  name.value = "";
}
function rework(tab: string, how: (rows: Row[]) => Row[]) {
  const t = book.value.stash.tabs.find((x) => x.id === tab);
  if (!t) return;
  t.rows = how(t.rows);
  t.at = Date.now();
  keepDay();
}
const type = (tab: string, row: Row) => rework(tab, (rows) => put(rows, row));
function recountRow(tab: string, r: Row, e: Event) {
  const count = Number((e.target as HTMLInputElement).value);
  if (count > 0) rework(tab, (rows) => amend(rows, r, { count }));
  else drop(tab, r);
}
function drop(tab: string, r: Row) {
  const t = book.value.stash.tabs.find((x) => x.id === tab)!;
  t.rows = t.rows.filter((x) => (r.live ? x.name !== r.name : x.key !== r.key));
}
const change = computed(() => {
  const { days } = book.value.stash;
  if (days.length < 2) return "";
  const from = days.at(-Math.min(days.length, 8))!;
  const diff = stashEx.value - from.ex;
  const day = new Date(`${from.day}T12:00`).toLocaleDateString([], {
    day: "numeric",
    month: "short",
  });
  return `${diff < 0 ? "Down" : "Up"} ${fmtEx(Math.abs(diff))} since ${day}`;
});
</script>

<style lang="postcss" module>
.count {
  @apply w-20 rounded border border-gray-700 bg-gray-900 px-1 text-right text-gray-100;
}
.tab {
  @apply border-t border-gray-700 pt-2;
}
</style>
