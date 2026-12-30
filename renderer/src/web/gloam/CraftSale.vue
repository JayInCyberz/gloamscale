<template>
  <div v-if="craft" class="mt-3" data-test="craft-sale">
    <p class="leading-snug">
      <span class="text-gray-400">Craft on it to sell? </span>
      <b
        :class="
          craft.pays
            ? 'text-green-400'
            : craft.pays === false
              ? 'text-gray-100'
              : 'text-ember-400'
        "
        >{{
          craft.pays
            ? "Worth a try"
            : craft.pays === false
              ? "Sell it as it is"
              : "Look up its price first"
        }}</b>.
      <span v-if="craft.pays === false" class="tnum text-gray-300">{{
        lossLine
      }}</span>
    </p>
    <template v-if="craft.pays !== false">
      <craft-steps
        :steps="craft.steps"
        roomy
        :route="craft.route"
        :plan="craft"
      >
        A failed try costs you the orbs, so the one that lands has to pay for
        the others too. It is only worth it above {{ fmtEx(craft.breakEven) }}.
      </craft-steps>
      <dl :class="$style.sums" class="tnum">
        <div>
          <dt>Works</dt>
          <dd>{{ roughly(craft.chance) }}</dd>
        </div>
        <div>
          <dt>Costs</dt>
          <dd>
            {{ fmtEx(craft.cost)
            }}{{
              craft.most > craft.cost * 1.1
                ? `, ${fmtEx(craft.most)} at most`
                : ""
            }}
          </dd>
        </div>
        <div v-if="craft.after != null">
          <dt>Sells for, if it lands</dt>
          <dd>about {{ fmtEx(craft.after) }}</dd>
        </div>
        <div v-if="craft.profit != null">
          <dt>Extra per try, on average</dt>
          <dd class="text-green-400">{{ fmtEx(craft.profit) }}</dd>
        </div>
      </dl>
      <p v-if="craft.worse >= 0.05" class="text-red-400">
        Gets worse {{ roughly(craft.worse) }} times.
      </p>
      <p class="mt-2 text-gray-400">Stop as soon as one of these lands:</p>
      <table class="tnum w-full">
        <tr v-for="w in craft.wanted" :key="w.best">
          <td class="text-gray-100">{{ w.label }}</td>
          <td class="text-gray-400">
            {{ w.side === "p" ? "prefix" : "suffix" }}
          </td>
          <td class="text-gray-400">best {{ w.best }}</td>
        </tr>
      </table>
      <craft-ways
        :ways="craft.others.map((o) => ({ ...o, end: o.net }))"
        :last="craft.profit != null ? 'Extra per try' : undefined"
        worse
      >
        Every way was played out thousands of times with today's orb prices.
        What a finished one sells for is a guess from how the listings above
        price each good mod.
      </craft-ways>
      <div v-if="body" class="mt-2 flex items-center gap-3">
        <button class="btn" :disabled="busy" @click="search">
          {{ busy ? "Looking up" : "What do finished ones sell for?" }}
        </button>
        <p v-if="said" class="tnum min-w-0 flex-1 leading-tight" :class="color">
          {{ said }}
        </p>
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed, shallowRef, watch } from "vue";
import type { ParsedItem } from "@/parser";
import { useLeagues } from "@/web/background/Leagues";
import { roughly, sayWay } from "./craft";
import CraftSteps from "./CraftSteps.vue";
import CraftWays from "./CraftWays.vue";
import { finishedRequest, priceFinished } from "./finished";
import { listingTypeOf } from "./shop";
import { useCraft } from "./use-craft";
import { useMoney } from "./useMoney";

const props = defineProps<{
  item: ParsedItem;
  worth: number | null;
  slope?: number;
}>();

const { fmtEx, toEx } = useMoney();
const { saleFor } = useCraft();
const leagues = useLeagues();
const craft = computed(() => saleFor(props.item, props.worth, props.slope));
const lossLine = computed(() => {
  const { steps, cost, profit } = craft.value!;
  return `The best way (${sayWay(steps)}) costs ${fmtEx(cost)} on average and ${
    profit! < 0
      ? `loses about ${fmtEx(-profit!)}`
      : "brings hardly more than that back"
  }.`;
});
const body = computed(
  () =>
    craft.value && finishedRequest(props.item, craft.value, listingTypeOf()),
);

const busy = shallowRef(false);
const said = shallowRef("");
const color = shallowRef("");
let turn = 0;
watch(
  () => props.item,
  () => {
    turn += 1;
    busy.value = false;
    said.value = "";
  },
);

async function search() {
  const league = leagues.selectedId.value;
  if (!body.value || !league || busy.value) return;
  const at = ++turn;
  busy.value = true;
  said.value = "";
  let text = "";
  let tone = "text-gray-300";
  try {
    const price = await priceFinished(body.value, league, toEx);
    if (!price) {
      text = "Nobody sells one like that now, so there is nothing to go by.";
    } else {
      const pays = price.list > craft.value!.breakEven;
      text = `About ${fmtEx(price.list)}, from ${price.count} seller${price.count > 1 ? "s" : ""}. ${pays ? "Worth a try." : "Not worth it, sell it as it is."}`;
      tone = pays ? "text-green-400" : "text-red-400";
    }
  } catch (e) {
    const pause = /Retry after (\d+)/.exec((e as Error).message)?.[1];
    text = pause
      ? `The trade site wants a ${pause} s break.`
      : "The trade site did not answer.";
    tone = "text-red-400";
  }
  if (at !== turn) return;
  busy.value = false;
  said.value = text;
  color.value = tone;
}
</script>

<style lang="postcss" module>
.sums {
  @apply mt-2 flex flex-wrap gap-x-8 gap-y-1;

  dt {
    @apply text-gray-400;
  }
  dd {
    @apply text-gray-100;
  }
}
</style>
