<template>
  <why-box v-if="ways.length" title="Other ways, and why not">
    <table :class="$style.ways" class="tnum w-full" data-test="other-ways">
      <tr>
        <th>Way</th>
        <th>Works</th>
        <th>Costs</th>
        <th v-if="worse">Gets worse</th>
        <th v-if="last">{{ last }}</th>
      </tr>
      <tr v-for="(w, i) in ways" :key="i">
        <td class="text-gray-100">{{ sayWay(w.steps) }}</td>
        <td class="whitespace-nowrap">{{ roughly(w.chance) }}</td>
        <td class="whitespace-nowrap">{{ fmtEx(w.cost) }}</td>
        <td v-if="worse" class="whitespace-nowrap">
          {{ w.worse >= 0.05 ? roughly(w.worse) : "hardly ever" }}
        </td>
        <td v-if="last" class="whitespace-nowrap">{{ amount(w.end) }}</td>
      </tr>
    </table>
    <p class="mt-1 text-gray-400"><slot /></p>
    <p v-if="unpriced" class="mt-1 text-gray-400">
      Ways with {{ unpriced }} are left out: poe.ninja has no price for them
      right now.
    </p>
  </why-box>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { CraftPlan, roughly, sayWay } from "./craft";
import { useMoney } from "./useMoney";
import WhyBox from "./WhyBox.vue";

/** The runners-up, so the pick can be checked */
defineProps<{
  ways: Array<CraftPlan & { end?: number }>;
  /** heading for `end` */
  last?: string;
  worse?: boolean;
}>();
const { fmtEx, itemEx } = useMoney();
const unpriced = computed(() =>
  [
    itemEx("Omen of Sinistral Exaltation") == null && "omens",
    itemEx("Preserved Rib") == null && "bones (desecration)",
  ]
    .filter(Boolean)
    .join(" and "),
);
const amount = (ex: number | undefined) =>
  ex == null ? "" : ex < 0 ? `−${fmtEx(-ex)}` : fmtEx(ex);
</script>

<style lang="postcss" module>
.ways {
  th {
    @apply whitespace-nowrap pr-4 text-left font-normal text-gray-500;
  }
  td {
    @apply border-t border-gray-700 py-1 pr-4 align-top;
  }
}
</style>
