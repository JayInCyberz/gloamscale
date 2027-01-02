<template>
  <section v-if="here" class="tnum mt-3 leading-snug" data-test="jewel-sure">
    <component :is="name ? 'h2' : 'h3'" class="text-gray-100">{{
      name ? "On a jewel" : "A mod that always lands on a jewel"
    }}</component>
    <p v-if="item" class="text-gray-300">
      A Liquid Emotion takes one mod of a rare jewel out at random and puts its
      own on, every time. What each would do to this one on average, damage and
      survival added up:
    </p>
    <p v-else class="text-gray-300">
      {{ name ? "It" : "A Liquid Emotion" }} takes one mod of a rare jewel out
      at random and puts its own on, every time. Not on Time-Lost jewels.
    </p>
    <button
      v-if="!trying && cfg.character?.code"
      class="btn mt-2"
      data-test="jewel-sure-try"
      @click="trying = true"
    >
      What would that do for my build?
    </button>
    <p v-else-if="engine.error && left" class="mt-1 text-gray-400">
      {{ sayTrouble() }}
    </p>
    <p v-else-if="left" class="mt-1 text-gray-400">
      Trying them on your build, {{ left }} to go.
    </p>
    <template v-else>
      <table v-if="item && good.length" class="mt-1 w-full">
        <tr v-for="t in good" :key="t.name" data-test="jewel-sure-row">
          <td :class="$style.cell" class="text-gray-100">{{ t.name }}</td>
          <td :class="$style.cell" class="text-gray-300">
            {{ t.lines.join(", or ") }}
            <span class="block text-gray-400">{{ sayOdds(t) }}</span>
          </td>
          <td :class="$style.cell" class="text-green-400">
            +{{ percent(t.swap.mean) }}
          </td>
          <td :class="$style.cell" class="text-right text-gray-400">
            {{ price(t.name) }}
          </td>
        </tr>
      </table>
      <p v-else-if="item" class="mt-1 text-gray-400" data-test="jewel-sure-no">
        None of them makes it better for you on average: what it has is worth as
        much as what would come.
      </p>
      <template v-else>
        <table v-if="rows.length" class="mt-1 w-full">
          <tr
            v-for="r in rows"
            :key="r.name + r.lines"
            data-test="jewel-sure-row"
          >
            <td v-if="!name" :class="$style.cell" class="text-gray-100">
              {{ r.name }}
            </td>
            <td :class="$style.cell" class="text-gray-300">
              {{ r.lines.join(", ") }}
              <span class="text-gray-400">on {{ sayJewels(r.jewels) }}</span>
            </td>
            <td :class="$style.cell" class="text-green-400">
              {{ sayGain(r.gain) }}
            </td>
            <td
              v-if="!name"
              :class="$style.cell"
              class="text-right text-gray-400"
            >
              {{ price(r.name) }}
            </td>
          </tr>
        </table>
        <p v-else class="mt-1 text-gray-400">
          {{ name ? "What it puts on" : "What they put on" }} a jewel does
          nothing for your build that the numbers can show.
        </p>
        <ul v-if="worn.tries.length" class="mt-2 text-gray-300">
          <li
            v-for="w in worn.tries.slice(0, 3)"
            :key="w.jewel.node"
            data-test="jewel-sure-worn"
          >
            Your <b class="text-gray-100">{{ w.jewel.name }}</b> ({{
              w.jewel.base
            }}):
            <template v-if="!name">{{ w.name }}, </template>
            <span class="text-green-400">+{{ percent(w.swap.mean) }}</span> on
            average. {{ sayOdds(w) }}
          </li>
        </ul>
      </template>
      <template v-if="!name && !item && cranium.rows.length">
        <p class="mt-3 text-gray-300">
          A Preserved Cranium{{ bone }} adds one hidden mod to a rare jewel with
          a free place. At the Well of Souls you pick one of three. Take one of
          these when it is offered, they come from nothing else:
        </p>
        <table class="mt-1 w-full">
          <tr
            v-for="r in cranium.rows.slice(0, 4)"
            :key="r.lines.join()"
            data-test="cranium-row"
          >
            <td :class="$style.cell" class="text-gray-300">
              {{ r.lines.join(", ") }}
            </td>
            <td
              :class="$style.cell"
              class="whitespace-nowrap text-right text-green-400"
            >
              {{ sayGain(r.gain) }}
            </td>
          </tr>
        </table>
      </template>
    </template>
  </section>
</template>

<script lang="ts">
import { shallowRef } from "vue";
/** asked for once: the answers are kept, so the next jewel is quick */
const trying = shallowRef(false);
</script>
<script setup lang="ts">
// Liquid Emotions on jewels, in three places: for a jewel you copied (`item`), for
// an emotion you hold (`name`), and for all of them on Gems and jewels (neither)
import { computed } from "vue";
import { ItemRarity, type ParsedItem } from "@/parser";
import { AppConfig } from "../Config";
import { roughly } from "./craft";
import { engine, sayTrouble } from "./full-damage";
import { sayGain } from "./gains";
import {
  isLiquid,
  type LiquidTry,
  modsOfJewel,
  rankCranium,
  rankLiquids,
  tryLiquids,
  wornLiquids,
} from "./jewel-liquids";
import { useMoney } from "./useMoney";

const props = defineProps<{ item?: ParsedItem; name?: string }>();
const { itemEx, fmtEx } = useMoney();
const cfg = computed(() => AppConfig().gloam);
const mods = computed(() => (props.item ? modsOfJewel(props.item) : []));
const here = computed(() =>
  props.item
    ? props.item.rarity === ItemRarity.Rare && mods.value.length > 1
    : !props.name || isLiquid(props.name),
);
const on = computed(
  () => here.value && (trying.value || !cfg.value.character?.code),
);
const none = { rows: [], tries: [], left: 0 };
const tried = computed(() =>
  on.value && props.item
    ? tryLiquids(cfg.value, props.item.info.refName, mods.value)
    : none,
);
const ranked = computed(() =>
  on.value && !props.item ? rankLiquids(cfg.value, props.name) : none,
);
const worn = computed(() =>
  on.value && !props.item
    ? wornLiquids(cfg.value, itemEx, cfg.value.budgetEx || 1, props.name)
    : none,
);
const cranium = computed(() =>
  on.value && !props.item && !props.name ? rankCranium(cfg.value) : none,
);
const left = computed(
  () =>
    tried.value.left + ranked.value.left + worn.value.left + cranium.value.left,
);
const good = computed(() =>
  tried.value.tries.filter((t) => t.swap.mean > 0.005).slice(0, 4),
);
const rows = computed(() => ranked.value.rows.slice(0, props.name ? 4 : 5));
const percent = (n: number) => `${Math.round(n * 1000) / 10}%`;
const price = (name: string) => {
  const ex = itemEx(name);
  return ex ? fmtEx(ex) : "no price";
};
const bone = computed(() => {
  const ex = itemEx("Preserved Cranium");
  return ex ? ` (${fmtEx(ex)})` : "";
});
const sayJewels = (all: string[]) =>
  all.length > 2
    ? "any of the three"
    : all.map((j) => `${/^[AEIOU]/.test(j) ? "an" : "a"} ${j}`).join(" or ");
const sayOdds = ({ swap }: LiquidTry) =>
  (swap.better === 1
    ? "Better whichever mod goes."
    : `Better ${roughly(swap.better)} times.`) +
  (swap.full
    ? " Its side is full, and whether it then takes one of that side isn't known: free a place there first."
    : "");
</script>

<style lang="postcss" module>
.cell {
  @apply border-t border-gray-700 py-1 pr-3 align-top;
}
</style>
