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
      <craft-steps
        :steps="advice.plan.steps"
        :roomy="roomy"
        :route="advice.route"
        :plan="advice.plan"
      >
        Every way was played out thousands of times with today's orb prices.
        This one gained the most after costs. It goes one orb at a time because
        every orb after a good hit is wasted money.
      </craft-steps>
      <p class="tnum mt-1 text-gray-300">
        {{ result }}
        <b class="text-gray-100">{{ roughly(advice.plan.chance) }}</b> times.
        Costs {{ fmtEx(advice.plan.cost) }} on average,
        {{ fmtEx(advice.plan.most) }} at most.
        <span v-if="advice.plan.worse >= 0.05" class="text-red-400"
          >Gets worse {{ roughly(advice.plan.worse) }} times.</span
        >
        <span v-if="fit.blind" class="text-gray-400">
          Save what you wear to compare it with that.</span
        >
      </p>
      <p v-if="typical" class="mt-1 text-gray-300" data-test="craft-like">
        One that works gives you about
        <b
          class="tnum"
          :class="typical.poor ? 'text-gray-100' : 'text-green-400'"
          >{{ sayGain(typical.gain) }}</b><template v-if="asIs"
          >; as it is, {{ sayGain(asIs) }}</template
        >.<template v-if="roomy">
          For example {{ typical.lines.join(", ") }}.</template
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
      <craft-ways v-if="roomy" :ways="advice.others" worse>
        They cost more for the same chance, or risk more of what is good on it.
      </craft-ways>
      <p class="mt-1 text-gray-500">
        Rough odds, by what players counted, and still luck.
      </p>
    </template>
    <sure-mods
      v-if="roomy && changeable"
      class="mt-2"
      :base="item.info.refName"
      :level="item.itemLevel ?? 0"
      :on="fit.slot ? { slot: fit.slot, text: item.rawText } : null"
    />
    <bone-mods
      v-if="roomy && changeable"
      class="mt-2"
      :base="item.info.refName"
      :level="item.itemLevel ?? 0"
      :on="fit.slot ? { slot: fit.slot, text: item.rawText } : null"
    />
    <blood-mark
      v-if="roomy"
      class="mt-2"
      :base="item.info.refName"
      :item="item"
      :fit="fit"
    />
  </div>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { ItemRarity, type ParsedItem } from "@/parser";
import { AppConfig } from "../Config";
import type { FitResult } from "./build";
import { roughly } from "./craft";
import BloodMark from "./BloodMark.vue";
import BoneMods from "./BoneMods.vue";
import SureMods from "./SureMods.vue";
import CraftSteps from "./CraftSteps.vue";
import CraftWays from "./CraftWays.vue";
import { sayGain } from "./gains";
import { builtInto, putOn, typicalOf } from "./typical";
import { useCraft } from "./use-craft";
import { useMoney } from "./useMoney";

const props = defineProps<{
  item: ParsedItem;
  fit: FitResult;
  /** what it could be listed for, in exalted */
  worth: number | null;
  /** on a page with space: say more about the mods to look for */
  roomy?: boolean;
}>();

const { fmtEx } = useMoney();
const { craftFor } = useCraft();
const advice = computed(() => craftFor(props.item, props.fit, props.worth));
/** tried on your whole build, against what you wear now */
const typical = computed(() => {
  const { item, fit } = props;
  return fit.slot && advice.value?.like
    ? typicalOf(
        AppConfig().gloam,
        fit.slot,
        item.info.refName,
        builtInto(item),
        advice.value.like,
      )
    : null;
});
/** a piece you would wear already: is the rest worth the orbs? */
const asIs = computed(() =>
  typical.value && props.fit.slot && props.fit.upgrade && !props.fit.own
    ? putOn(AppConfig().gloam, props.fit.slot, props.item.rawText)
    : null,
);
const changeable = computed(
  () =>
    props.item.rarity === ItemRarity.Rare &&
    !props.item.isCorrupted &&
    !props.item.isMirrored &&
    !props.item.isSanctified,
);
const result = computed(() =>
  props.fit.upgrade || props.fit.own
    ? "Gets clearly better"
    : props.fit.wornScore == null
      ? "Ends up worth wearing"
      : "Beats what you wear",
);
</script>
