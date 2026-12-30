<template>
  <div
    v-if="advice"
    :class="roomy ? '' : 'mt-2 border-t border-gray-700 pt-2'"
    data-test="craft"
  >
    <p class="leading-tight">
      <span class="text-gray-400">Craft on it? </span>
      <b :class="advice.kind === 'try' ? 'text-green-400' : 'text-gray-100'">{{
        advice.title
      }}</b>
      <span v-if="advice.why" class="text-gray-400">. {{ advice.why }}</span>
    </p>

    <template v-if="advice.plan">
      <ol class="tnum mt-2 rounded bg-gray-800 px-2 py-1">
        <li
          v-for="(s, i) in advice.plan.steps"
          :key="s.use"
          class="flex gap-2 leading-snug"
        >
          <span class="w-3 text-gray-500">{{ i + 1 }}</span>
          <span class="min-w-0 flex-1 text-gray-100"
            >{{ s.use
            }}<span v-if="s.upTo > 1" class="text-gray-400">
              up to {{ s.upTo }}, one at a time</span
            ></span
          >
          <span class="text-gray-400">{{ each(s.use) }}</span>
        </li>
      </ol>
      <why-box v-if="roomy" title="Why these orbs">
        <p v-for="s in advice.plan.steps" :key="s.use">
          <b class="text-gray-100">{{ s.use }}</b>. {{ orbDoes(s.use) }}
        </p>
        <p>
          Several ways were played out thousands of times with today's orb
          prices. This one gained the most after costs. It goes one orb at a
          time because every orb after a good hit is wasted money.
        </p>
      </why-box>
      <p class="tnum mt-1 text-gray-300">
        {{ result }}
        <b class="text-gray-100">{{ roughly(advice.plan.chance) }}</b> times.
        Costs {{ fmtEx(advice.plan.cost) }} on average,
        {{ fmtEx(advice.plan.most) }} at most.
        <span v-if="advice.plan.worse >= 0.05" class="text-red-400"
          >Gets worse {{ roughly(advice.plan.worse) }} times.</span
        >
        <span v-if="fit.wornScore == null" class="text-gray-400">
          Save what you wear to compare it with that.</span
        >
      </p>
      <table v-if="roomy && advice.wanted.length" class="tnum mt-1 w-full">
        <tr v-for="w in advice.wanted" :key="w.best">
          <td class="text-gray-100">{{ w.label }}</td>
          <td class="text-gray-400">
            {{ w.side === "p" ? "prefix" : "suffix" }}
          </td>
          <td class="text-gray-400">best {{ w.best }}</td>
        </tr>
      </table>
      <p v-else-if="advice.wanted.length" class="mt-1 text-gray-400">
        Hope for
        <template v-for="(w, i) in advice.wanted" :key="w.best"
          >{{ i ? ", " : ""
          }}<span class="text-gray-200" :title="w.best">{{
            w.label
          }}</span></template
        >.
      </p>
      <p class="tnum mt-1 text-gray-400">
        <span class="text-gray-200">Stop when</span>
        {{ advice.stop.join(", or ") }}. Check it again after each orb.
      </p>
      <p class="mt-1 text-gray-500">
        Rough odds, and still luck: the game doesn't publish the real ones.
      </p>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed } from "vue";
import type { ParsedItem } from "@/parser";
import type { FitResult } from "./build";
import { orbDoes, roughly } from "./craft";
import { useCraft } from "./use-craft";
import { useMoney } from "./useMoney";
import WhyBox from "./WhyBox.vue";

const props = defineProps<{
  item: ParsedItem;
  fit: FitResult;
  /** what it could be listed for, in exalted */
  worth: number | null;
  /** on a page with space: say more about the mods to look for */
  roomy?: boolean;
}>();

const { fmtEx, itemEx } = useMoney();
const { craftFor } = useCraft();
const advice = computed(() => craftFor(props.item, props.fit, props.worth));
const result = computed(() =>
  props.fit.upgrade
    ? "Gets clearly better"
    : props.fit.wornScore == null
      ? "Ends up worth wearing"
      : "Beats what you wear",
);
function each(name: string) {
  const ex = name === "Exalted Orb" ? 1 : itemEx(name);
  return ex == null ? "" : `${fmtEx(ex)} each`;
}
</script>
