<template>
  <p v-if="!open.length && !sold.length" class="text-gray-400">
    Check one of your listings in the game and it is kept here with its price
    and age. For something you just priced, press "Listed" under Checked.
  </p>
  <template v-if="open.length">
    <table class="tnum w-full" data-test="selling">
      <tbody>
        <tr v-for="s in open" :key="s.key" :class="$style.row">
          <td>{{ s.name }}</td>
          <td class="text-gray-100">{{ num(s.amount) }} {{ s.currency }}</td>
          <td class="text-gray-400" :title="`Listed ${day(s.at)}`">
            {{ howLong(now - s.pricedAt) }}
          </td>
          <td :class="s.nudge.act ? 'text-ember-400' : 'text-gray-500'">
            {{ s.nudge.text }}
          </td>
          <td class="whitespace-nowrap text-right">
            <button class="btn" @click="markSold(s.key)">Sold</button>
            <button
              title="Not on sale any more"
              class="ml-2 text-gray-600 hover:text-gray-200"
              @click="remove(s.key)"
            >
              <i class="fas fa-times" />
            </button>
          </td>
        </tr>
      </tbody>
    </table>
    <p class="tnum text-gray-300">
      {{ open.length }} on sale for {{ fmtEx(total) }} together
    </p>
    <p class="text-gray-500">
      The game doesn't say when something sells, so press Sold yourself. After
      changing a price in the game, check the item again. "Try" after 3 days is
      a rule of thumb: 15% lower.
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

  <template v-if="sold.length">
    <h3 class="mt-2 text-gray-400">
      Sold
      <span class="tnum text-gray-200"
        >{{ fmtEx(day1.ex) }} in 24 hours, {{ fmtEx(week.ex) }} in 7 days</span
      >
    </h3>
    <table class="tnum w-full" data-test="sold">
      <tbody>
        <tr
          v-for="s in sold.slice(0, 30)"
          :key="s.key + s.soldAt"
          :class="$style.row"
        >
          <td>{{ s.name }}</td>
          <td class="whitespace-nowrap text-gray-100">
            <input
              :value="s.amount"
              type="number"
              min="0"
              step="any"
              class="w-20 rounded border border-gray-700 bg-gray-900 px-1 text-gray-100"
              title="What you got for it. Change it if you took less."
              aria-label="What you got for it"
              @change="paid(s, $event)"
            />
            {{ s.currency }}
          </td>
          <td class="text-gray-400">
            {{ s.est ? `App said ${listTag(s.est)}` : "" }}
          </td>
          <td class="text-gray-400">
            {{ day(s.soldAt!) }},
            {{ s.exact ? "took" : "within" }}
            {{ howLong(s.soldAt! - s.at) }}
          </td>
          <td class="whitespace-nowrap text-right">
            <button
              v-if="s.est"
              class="mr-3 text-gray-400 underline hover:text-gray-100"
              title="A gift or a favour says nothing about prices"
              @click="mendSold(s.key, s.soldAt!, { skip: !s.skip })"
            >
              {{ s.skip ? "Not counted" : "Don't count" }}
            </button>
            <button class="btn" @click="undo(s.key, s.soldAt!)">Undo</button>
          </td>
        </tr>
      </tbody>
    </table>
  </template>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { AppConfig, saveConfig } from "../Config";
import { ENOUGH, Kind, KIND, percent } from "./learn";
import { howLong, Sale, soldSince } from "./sales";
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
  mendSold,
  undo,
  remove,
} = useSales();
const { fmtEx, listTag } = useMoney();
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
function paid(s: Sale, e: Event) {
  const amount = Number((e.target as HTMLInputElement).value);
  if (amount > 0) mendSold(s.key, s.soldAt!, { amount });
}
const total = computed(() => open.value.reduce((sum, s) => sum + s.ex, 0));
const day1 = computed(() => soldSince(list.value, now.value - 864e5));
const week = computed(() => soldSince(list.value, now.value - 7 * 864e5));
const day = (at: number) =>
  new Date(at).toLocaleDateString([], { day: "numeric", month: "short" });
</script>

<style lang="postcss" module>
.row td {
  @apply border-t border-gray-700 py-1 pr-3;
}
</style>
