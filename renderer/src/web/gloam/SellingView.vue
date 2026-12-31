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
    Removed {{ gone.name }}.
    <button class="btn ml-1" @click="back">Undo</button>
  </p>
  <template v-if="open.length">
    <p v-if="nameless" class="text-ember-400" data-test="nameless">
      {{ sayNameless(nameless) }}
    </p>
    <table class="tnum w-full" data-test="selling">
      <tbody>
        <tr v-for="s in open" :key="s.key" :class="$style.row">
          <td v-if="editing === s.key" colspan="5">
            <sale-form :sale="s" @done="editing = ''" />
          </td>
          <template v-else>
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
            <td class="text-gray-100">{{ num(s.amount) }} {{ s.currency }}</td>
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
                @click="takeDown(s)"
              >
                <i class="fas fa-times" />
              </button>
            </td>
          </template>
        </tr>
      </tbody>
    </table>
    <p class="tnum text-gray-300">
      {{ open.length }} on sale for {{ fmtEx(total) }} together
    </p>
    <p class="text-gray-500">
      The game doesn't say when something sells, so press Sold yourself. After
      changing a price in the game, check the item again or press Edit. "Try"
      after 3 days is a rule of thumb: 15% lower.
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

<script setup lang="ts">
import ItemArt from "@/web/ui/ItemArt.vue";
import { GLYPH } from "./sales";
import { computed, shallowRef } from "vue";
import { AppConfig, saveConfig } from "../Config";
import { ENOUGH, Kind, KIND, percent } from "./learn";
import { go } from "./nav";
import SaleForm from "./SaleForm.vue";
import { howLong, Sale, sayNameless, soldSince, whenOf } from "./sales";
import WhyBox from "./WhyBox.vue";
import { useSales } from "./use-sales";
import { num, useMoney } from "./useMoney";

const { open, sold, now, list, lore, lesson, markSold, erase, restore } =
  useSales();
const { fmtEx } = useMoney();
const nameless = computed(() => open.value.filter((s) => s.bare).length);
const adding = shallowRef<"" | "listing" | "sale">("");
const editing = shallowRef("");
const gone = shallowRef<Sale | null>(null);
function takeDown(s: Sale) {
  gone.value = s;
  erase(s);
}
function back() {
  if (gone.value) restore(gone.value);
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
