<template>
  <table class="tnum w-full" :class="$style.ends" data-test="ends">
    <tr v-for="e in ends" :key="e.has" :data-do="e.do">
      <td class="whitespace-nowrap">
        <span :class="TONE[e.do]">{{ TITLE[e.do] }}</span>
        <span class="block text-gray-500">{{ often(e.often) }}</span>
      </td>
      <td>
        <span class="text-gray-100">{{ hasOf(e) }}</span>
        <span class="block text-gray-400">{{ sayEnd(e) }}</span>
      </td>
    </tr>
  </table>
</template>

<script setup lang="ts">
import type { End } from "./aim";
import { roughly, sayWay } from "./craft";
import { useMoney } from "./useMoney";

/** Every way a try can end, and what to do with it then */
const props = defineProps<{
  ends: End[];
  need: number;
  ssf: boolean;
  /** began with an item that was half done */
  half?: boolean;
}>();
const { fmtEx } = useMoney();
const TITLE = { stop: "Stop", on: "Roll on", bin: "Throw away" };
const TONE = {
  stop: "text-green-400",
  on: "text-ember-400",
  bin: "text-red-400",
};
const often = (n: number) => (n < 0.01 ? "hardly ever" : `${roughly(n)} tries`);
const hasOf = (e: End) =>
  e.do === "stop"
    ? `It has ${props.need} of your mods`
    : e.has
      ? `It ends with ${e.has} of your mods`
      : "It ends with none of your mods";
function sayEnd(e: End): string {
  if (e.do === "stop")
    return "Wear it. Another orb can only be worth it on an open spot, where nothing gets lost.";
  if (e.do === "on" && e.plan)
    return `Use ${sayWay(e.plan.steps)}. That works ${roughly(e.plan.chance)} times and costs ${fmtEx(e.plan.cost)} on average.${
      props.ssf
        ? ""
        : ` Price check it first: if it sells for more than ${fmtEx(e.hold)}, list it and start over.`
    }`;
  if (props.ssf) return "Start over on a new base.";
  return props.half
    ? "More orbs cost more than they gain. Check it, list it for what it says, and look for another one."
    : "More orbs cost more than a new base. Only list it when a price check says it sells for more than you paid for the base.";
}
</script>

<style lang="postcss" module>
.ends {
  max-width: 44rem;
  td {
    @apply border-t border-gray-700 py-1.5 align-top leading-snug;
  }
  td:first-child {
    @apply pr-5;
  }
}
</style>
