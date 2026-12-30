<template>
  <div v-if="craft" class="mt-3" data-test="craft-sale">
    <p class="leading-snug">
      <span class="text-gray-400">Craft on it to sell? </span>
      <b class="text-gray-100">{{ steps }}</b>. One of the mods below lands
      {{ roughly(craft.chance) }} {{ craft.chance >= 0.95 ? "" : "times" }}, for
      {{ fmtEx(craft.most) }} at most.
    </p>
    <table class="tnum mt-1 w-full">
      <tr v-for="w in craft.wanted" :key="w.best">
        <td class="py-0.5 pr-3 text-gray-100">{{ w.label }}</td>
        <td class="py-0.5 pr-3 text-gray-400">
          {{ w.side === "p" ? "prefix" : "suffix" }}
        </td>
        <td class="py-0.5 text-gray-400">best {{ w.best }}</td>
      </tr>
    </table>
    <p class="tnum mt-1 text-gray-300">
      It pays once finished ones sell for more than about
      <b class="text-gray-100">{{ fmtEx(craft.breakEven) }}</b>. Stop as soon as
      one of them lands and check it again.
    </p>
    <why-box title="Why that price">
      <p v-for="s in craft.steps" :key="s.use">
        <b class="text-gray-100">{{ s.use }}</b>. {{ orbDoes(s.use) }}
      </p>
      <p>
        A failed try costs you the orbs, so the one that lands has to pay for
        the others too: {{ fmtEx(craft.most) }} in orbs that works
        {{ roughly(craft.chance) }} {{ craft.chance >= 0.95 ? "" : "times" }},
        on top of what the item sells for as it is. It assumes a failed one
        still sells for that.
      </p>
    </why-box>
    <div v-if="body" class="mt-2 flex items-center gap-3">
      <button class="btn" :disabled="busy" @click="search">
        {{ busy ? "Looking up" : "What do finished ones sell for?" }}
      </button>
      <p v-if="said" class="tnum min-w-0 flex-1 leading-tight" :class="color">
        {{ said }}
      </p>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, shallowRef, watch } from "vue";
import type { ParsedItem } from "@/parser";
import { useLeagues } from "@/web/background/Leagues";
import { orbDoes, roughly } from "./craft";
import { finishedRequest, priceFinished } from "./finished";
import { listingTypeOf } from "./shop";
import { useCraft } from "./use-craft";
import { useMoney } from "./useMoney";
import WhyBox from "./WhyBox.vue";

const props = defineProps<{ item: ParsedItem; worth: number | null }>();

const { fmtEx, toEx } = useMoney();
const { saleFor } = useCraft();
const leagues = useLeagues();
const craft = computed(() => saleFor(props.item, props.worth));
const steps = computed(() =>
  craft
    .value!.steps.map((s) => (s.upTo > 1 ? `up to ${s.upTo} ${s.use}s` : s.use))
    .join(", then "),
);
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
