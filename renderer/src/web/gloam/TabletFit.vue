<template>
  <section data-test="tablet-fit">
    <h2>What it is for</h2>
    <p class="text-gray-300">{{ t.adds }} {{ t.use }}</p>
    <p v-if="worth" class="tnum mt-1 text-gray-300" data-test="tablet-cost">
      {{ worth }}
    </p>
    <table v-if="t.lines.length" class="tnum mt-1 w-full">
      <tr v-for="l in t.lines" :key="l.label">
        <td class="py-0.5 pr-3 text-gray-100">{{ l.label }}</td>
        <td
          class="whitespace-nowrap py-0.5 text-right"
          :class="['text-gray-500', 'text-gray-300', 'text-green-400'][l.grade]"
        >
          {{ l.does }}
        </td>
      </tr>
    </table>
    <div v-for="f in t.farms" :key="f.id" class="mt-2">
      <p class="text-gray-100">{{ f.name }}</p>
      <p class="text-gray-400">
        {{ f.tablets }}
        <span :class="f.lacks.length ? '' : 'text-green-400'">{{
          f.lacks.length ? `First: ${f.lacks.join(", ")}.` : "You can run it."
        }}</span>
      </p>
    </div>
    <p v-if="t.better.length" class="mt-2 text-gray-400">
      What buyers look for on
      {{ t.lines.length ? "others of its kind" : "one of its kind" }}:
      {{ t.better.join(", ") }}.
    </p>
  </section>
</template>

<script setup lang="ts">
// What a tablet is for, which farm takes it, and whether to use it or sell it
import { computed } from "vue";
import type { ParsedItem } from "@/parser";
import { mapCost, tabletFacts } from "./tablet";
import { useFarms } from "./use-farms";
import { useMoney } from "./useMoney";

const props = defineProps<{ item: ParsedItem; ex?: number | null }>();
const farms = useFarms();
const { fmtEx } = useMoney();
const t = computed(() => tabletFacts(props.item, farms.value));
const worth = computed(() => mapCost(t.value.uses, props.ex ?? null, fmtEx));
</script>
