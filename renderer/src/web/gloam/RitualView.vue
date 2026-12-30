<template>
  <div class="flex flex-col gap-4" data-test="ritual">
    <div class="flex flex-wrap items-center gap-4">
      <label class="flex items-center gap-2 text-gray-300"
        >Your Tribute
        <input
          v-model.number="tribute"
          type="number"
          min="0"
          step="100"
          :class="$style.num"
        />
      </label>
      <button class="btn" @click="toggle">
        {{ on ? "Stop adding" : "Add what I check" }}
      </button>
      <button v-if="favours.length" class="btn" @click="clear">
        New board
      </button>
    </div>
    <p class="text-gray-300">
      In the Favours window hold the cursor on an item and press
      {{ screenKey ?? "the screen key" }}. The app reads its name and, when it
      can, the Tribute under it. Or press "Add what I check" and use your price
      key on each one.
    </p>
    <table v-if="favours.length" class="tnum w-full">
      <thead>
        <tr class="text-left text-gray-400">
          <th>Favour</th>
          <th class="text-right">Sells for</th>
          <th class="text-right">Tribute</th>
          <th class="text-right">Per 1000</th>
          <th class="pl-6">What to do</th>
          <th />
        </tr>
      </thead>
      <tbody>
        <tr v-for="f in favours" :key="f.key" :class="$style.row">
          <td class="text-gray-100">
            <span class="flex items-center gap-2"
              ><item-art :named="f.name.split(', ').pop()" :size="1.75" />{{
                f.name
              }}<span v-if="f.count > 1" class="text-gray-500">
                ×{{ f.count }}</span
              ></span
            >
          </td>
          <td class="text-right">
            {{ f.total == null ? "?" : fmtEx(f.total) }}
          </td>
          <td class="text-right">
            <input
              :value="f.tribute"
              type="number"
              min="0"
              :placeholder="usual(f.name)"
              :aria-label="`Tribute for ${f.name}`"
              :class="$style.num"
              @change="
                setCost(f.key, ($event.target as HTMLInputElement).value)
              "
            />
          </td>
          <td class="text-right">
            {{
              f.rate == null ? "" : `${f.guess ? "about " : ""}${fmtEx(f.rate)}`
            }}
          </td>
          <td class="pl-6">
            <b :class="COLOR[f.call]">{{ f.call }}</b>{{ " "
            }}<span class="text-gray-400">{{ f.why }}</span>
          </td>
          <td class="text-right">
            <button
              title="Remove"
              class="text-gray-600 hover:text-gray-200"
              @click="drop(f.key)"
            >
              <i class="fas fa-times" />
            </button>
          </td>
        </tr>
      </tbody>
    </table>
    <p class="text-gray-500">
      Finish every altar first, since the best favours show last. Keep about
      {{ KEEP_BACK }} Tribute to defer something good on the last page. Grey
      Tribute numbers are what that omen usually costs, from
      <a
        class="underline"
        target="_blank"
        href="https://conquestcapped.com/guides/path-of-exile-2/ritual-rewards/"
        >ConquestCapped</a
      >, {{ GUIDE_DATE }}. Type the number on your screen.
    </p>
  </div>
</template>

<script setup lang="ts">
import { computed } from "vue";
import ItemArt from "../ui/ItemArt.vue";
import { AppConfig } from "../Config";
import { GUIDE_DATE, KEEP_BACK, usualCost } from "./ledger";
import { useLedger } from "./use-ledger";
import { useMoney } from "./useMoney";

const COLOR = {
  Take: "text-green-400",
  Defer: "text-ember-400",
  Skip: "text-gray-400",
  Check: "text-gray-200",
};
const { book, favours } = useLedger();
const { fmtEx } = useMoney();
const board = computed(() => book.value.board);
const screenKey = computed(() => AppConfig().gloam.screenKey);
const on = computed(() => book.value.countTo?.to === "ritual");
const tribute = computed({
  get: () => board.value.have ?? undefined,
  set(v: number | string | undefined) {
    board.value.have = typeof v === "number" && v >= 0 ? v : null;
  },
});
const usual = (name: string) => {
  const c = usualCost(name);
  return c ? `~${Math.round((c[0] + c[1]) / 2)}` : "?";
};
function toggle() {
  book.value.countTo = on.value ? null : { to: "ritual" };
}
function clear() {
  board.value.rows = [];
}
function drop(key: string) {
  board.value.rows = board.value.rows.filter((r) => r.key !== key);
}
function setCost(key: string, v: string) {
  const row = board.value.rows.find((r) => r.key === key);
  if (row) row.tribute = Number(v) > 0 ? Number(v) : null;
}
</script>

<style lang="postcss" module>
.num {
  @apply w-24 rounded border border-gray-700 bg-gray-900 px-2 py-0.5 text-right text-gray-100;
}
.row td,
.row th {
  @apply border-t border-gray-700 py-1;
}
</style>
