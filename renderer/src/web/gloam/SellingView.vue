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
          <td class="text-gray-100">{{ num(s.amount) }} {{ s.currency }}</td>
          <td class="text-gray-400">
            {{ day(s.soldAt!) }}, took {{ howLong(s.soldAt! - s.at) }}
          </td>
          <td class="text-right">
            <button class="btn" @click="undo(s.key, s.soldAt!)">Undo</button>
          </td>
        </tr>
      </tbody>
    </table>
  </template>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { howLong, soldSince } from "./sales";
import { useSales } from "./use-sales";
import { num, useMoney } from "./useMoney";

const { open, sold, now, list, markSold, undo, remove } = useSales();
const { fmtEx } = useMoney();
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
