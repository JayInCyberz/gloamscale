<template>
  <section
    v-if="cfg.character?.code && has"
    :data-test="jewels ? 'refined' : 'catalysts'"
  >
    <h3 class="font-poe-sc text-lg text-gray-100">
      Quality for your {{ jewels ? "jewels" : "rings and amulet" }}
    </h3>
    <p class="text-gray-300">
      {{
        jewels
          ? "A Refined catalyst makes the mods of one kind on a jewel stronger."
          : "A catalyst makes the mods of one kind stronger, built-in ones too."
      }}
      A piece holds one kind at a time, up to 20% on most, and another kind
      takes the place of the first.
    </p>
    <button
      v-if="!trying"
      class="btn-main mt-2"
      data-test="catalyst-try"
      @click="trying = true"
    >
      Which catalysts are best for me?
    </button>
    <p v-else-if="engine.error" class="text-gray-400">
      {{ sayTrouble() }}
    </p>
    <p v-else-if="found.left" class="tnum text-gray-400">
      Trying them on your build, {{ found.left }} to go.
    </p>
    <template v-else>
      <switched-off />
      <table class="tnum mt-2 w-full">
        <tr v-for="s in found.slots" :key="s.slot" data-test="catalyst-slot">
          <td
            class="whitespace-nowrap border-t border-gray-700 py-1 pr-3 align-top"
          >
            <span class="text-gray-100">{{ jewels ? s.worn : s.slot }}</span>
            <span class="block text-gray-400">{{
              "base" in s ? s.base : s.worn
            }}</span>
          </td>
          <td class="w-full border-t border-gray-700 py-1 align-top">
            <span v-if="s.corrupted" class="text-gray-400"
              >Corrupted, so it takes none.</span
            >
            <span v-else-if="!s.rows.length" class="text-gray-400"
              >None{{ ssf ? "" : ` up to ${fmtEx(cfg.budgetEx || 1)}` }} does
              more than what it has.</span
            >
            <ul v-else>
              <li v-for="r in s.rows.slice(0, 3)" :key="r.name" class="flex">
                <span class="flex-1">
                  <span class="text-gray-100">{{ r.name }}</span>
                  <span class="ml-2 text-gray-400">{{ r.kind }} mods</span>
                </span>
                <span class="whitespace-nowrap pl-3 text-green-400">{{
                  sayGain(r.gain)
                }}</span>
                <span class="w-24 whitespace-nowrap pl-3 text-right">{{
                  r.ex == null ? "" : fmtEx(r.ex)
                }}</span>
              </li>
            </ul>
          </td>
        </tr>
      </table>
      <p class="mt-2 text-gray-400">
        Prices are for four, which is 20% if each adds 5%. The game shows what
        one adds before you use it. Put quality on last: some omens use it up.
        {{
          jewels
            ? "Unique and Time-Lost jewels are left out: whether they take it isn't known here."
            : ""
        }}
      </p>
    </template>
  </section>
</template>

<script setup lang="ts">
import { computed, shallowRef } from "vue";
import { AppConfig } from "../Config";
import SwitchedOff from "./SwitchedOff.vue";
import { rankCatalysts, rankRefined } from "./catalysts";
import { engine, sayTrouble } from "./full-damage";
import { sayGain } from "./gains";
import { plainJewel } from "./gems";
import { playOf } from "./style";
import { useMoney } from "./useMoney";

const props = defineProps<{ jewels?: boolean }>();
const { fmtEx, itemEx } = useMoney();
const cfg = computed(() => AppConfig().gloam);
const ssf = computed(() => playOf(cfg.value).ssf);
const has = computed(() =>
  props.jewels
    ? cfg.value.character?.jewels?.some(plainJewel)
    : cfg.value.worn.some((w) => /ring$|^Amulet$/.test(w.slot)),
);
const trying = shallowRef(false);
const found = computed(() =>
  trying.value
    ? (props.jewels ? rankRefined : rankCatalysts)(
        cfg.value,
        itemEx,
        ssf.value ? null : cfg.value.budgetEx || 1,
      )
    : { slots: [], left: 0 },
);
</script>
