<template>
  <section v-if="adder && cfg.worn.length" data-test="orb-fit">
    <h2>On what you wear</h2>
    <p v-if="!rows.length" class="text-gray-300">
      No rare piece you wear has room for a mod that helps you.
    </p>
    <table v-else class="tnum w-full">
      <tr v-for="r in rows" :key="r.slot">
        <td class="py-0.5 pr-3 align-top">
          <span class="text-gray-100">{{ r.slot }}</span>
          <span v-if="going.has(r.slot)" class="text-gray-400"
            >, which What to fix says to replace</span
          >
          <span class="block text-gray-400"
            >Room for {{ r.free > 1 ? `${r.free} mods` : "one mod"
            }}<template v-if="r.hope.length"
              >. Best: {{ r.hope.join(", ") }}</template
            ></span
          >
        </td>
        <td class="whitespace-nowrap py-0.5 text-right align-top text-gray-200">
          helps {{ roughly(r.chance) }}
        </td>
        <td v-if="openItem" class="w-24 py-0.5 text-right align-top">
          <button
            class="text-gray-400 underline hover:text-gray-100"
            @click="look(r.slot)"
          >
            Look at it
          </button>
        </td>
      </tr>
    </table>
    <p class="mt-1 text-gray-400">
      It adds a random mod and takes nothing off while there is room.
      <template v-if="adder.bone">
        At the Well of Souls you pick the best of three. An item takes a bone
        only once.</template
      >
      Rough odds: the game doesn't publish the real ones.
    </p>
  </section>
</template>

<script setup lang="ts">
// An Exalted Orb or a bone you hold: on which of your pieces it does the most
import { computed, inject } from "vue";
import { AppConfig } from "../Config";
import { roughly } from "./craft";
import { adderOf, oneMore } from "./one-more";
import { OPEN_ITEM, wornText } from "./open-item";
import { useCraft } from "./use-craft";
import { useOffers } from "./use-offers";
import { useMoney } from "./useMoney";

const props = defineProps<{ name: string }>();
const { ready } = useCraft();
const { itemEx } = useMoney();
const cfg = computed(() => AppConfig().gloam);
const adder = computed(() => adderOf(props.name));
const { steps } = useOffers();
const going = computed(
  () => new Set(steps.value.flatMap((s) => (s.want ? [s.want.slot] : []))),
);
const rows = computed(() =>
  ready.value && adder.value
    ? cfg.value.worn
        .flatMap((w) => oneMore(w, cfg.value, itemEx, adder.value!) ?? [])
        // an orb is wasted on a piece that is on its way out
        .sort(
          (a, b) =>
            Number(going.value.has(a.slot)) - Number(going.value.has(b.slot)) ||
            b.chance - a.chance,
        )
    : [],
);
const openItem = inject(OPEN_ITEM, null);
async function look(slot: string) {
  const text = await wornText(cfg.value, slot).catch(() => null);
  if (text) openItem?.(text);
}
</script>
