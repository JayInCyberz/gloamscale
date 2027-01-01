<template>
  <section v-if="to && cfg.worn.length" data-test="flux-fit">
    <h2>On what you wear</h2>
    <p v-if="!rows.length" class="text-gray-300">
      {{
        unknown
          ? "Read in your resistances first, then this page shows what it would make of each piece."
          : `No magic or rare piece you wear has a resistance it can turn into ${to}.`
      }}
    </p>
    <template v-else>
      <p class="text-gray-300">{{ verdict }}</p>
      <table class="tnum mt-1 w-full">
        <tr v-for="r in rows" :key="r.slot">
          <td class="py-0.5 pr-3 align-top">
            <span class="text-gray-100">{{ r.slot }}</span>
            <span v-for="t in r.turns" :key="t.from" class="block text-gray-400"
              >{{ r.turns.length > 1 ? "Either " : "" }}{{ t.lose }}%
              {{ t.from }} into {{ to === "chaos" ? "about " : "" }}{{ t.get }}%
              {{ to }}: {{ t.from }} {{ t.was[0] }}% to {{ t.now[0] }}%,
              {{ to }} {{ t.was[1] }}% to {{ t.now[1] }}%</span
            >
          </td>
          <td
            class="whitespace-nowrap py-0.5 text-right align-top text-gray-200"
          >
            {{
              r.survival == null || Math.abs(r.survival) < 0.005
                ? "same"
                : signed(r.survival)
            }}
            survival
          </td>
        </tr>
      </table>
    </template>
    <p class="mt-1 text-gray-400">
      It takes one fire, cold or lightning mod of a magic or rare item at random
      and makes it {{ to }} resistance of the matching tier. An item that has
      {{ to }} resistance already can't take it, and a corrupted one neither.
    </p>
  </section>
</template>

<script setup lang="ts">
// A Flux you hold: what it makes of each piece you wear
import { computed } from "vue";
import { AppConfig } from "../Config";
import { RES_CAP } from "./config";
import { fluxOf, fluxOn } from "./flux";
import { signed } from "./gains";
import { needRes } from "./style";

const props = defineProps<{ name: string }>();
const cfg = computed(() => AppConfig().gloam);
const to = computed(() => fluxOf(props.name));
const res = computed(() => needRes(cfg.value));
const unknown = computed(() => Object.values(res.value).some((r) => r == null));
const rows = computed(() =>
  to.value && !unknown.value
    ? cfg.value.worn
        .flatMap((w) => fluxOn(w, cfg.value, to.value!, res.value) ?? [])
        .sort((a, b) => (b.survival ?? 0) - (a.survival ?? 0))
    : [],
);
const verdict = computed(() => {
  const best = rows.value[0];
  const have = res.value[to.value!] ?? 0;
  if (have >= RES_CAP)
    return `You have ${have}% ${to.value} already, and only ${RES_CAP}% counts, so there is nothing to gain.`;
  if ((best.survival ?? 0) >= 0.02)
    return `It pays on your ${best.slot[0].toLowerCase()}${best.slot.slice(1)}.`;
  return to.value === "chaos"
    ? "On no piece would you survive more: you lose more of one resistance than you gain in chaos. It pays once you have one well over 75%."
    : `It would only move the gap from ${to.value} to another resistance. It pays once you have one over 75%, or for a boss that hits with ${to.value}.`;
});
</script>
