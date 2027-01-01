<template>
  <section v-if="!item.isUnidentified" data-test="waystone-fit">
    <h2>If you run it</h2>
    <p>
      <b
        :class="{
          'text-green-400': way.tone === 'good',
          'text-gray-100': way.tone === 'mid',
          'text-red-400': way.tone === 'low',
        }"
        >{{ way.title }}</b><span class="text-gray-300">. {{ way.why }}</span>
    </p>
    <ul v-if="way.dangers.length" class="mt-1">
      <li v-for="d in way.dangers" :key="d.text" class="py-0.5">
        <span :class="d.weight >= 1.5 ? 'text-red-400' : 'text-gray-100'"
          >{{ d.text }}.</span
        >
        <span class="text-gray-400">{{ ` ${d.why}` }}</span>
      </li>
    </ul>
    <p v-if="pays.length" class="tnum mt-2 text-gray-300" data-test="pays">
      It pays with {{ pays.join(", ") }}.
    </p>
    <p class="tnum mt-1 text-gray-400">{{ fits }}</p>
  </section>
</template>

<script setup lang="ts">
// What a waystone has against you, what it pays, and what running it costs you
import { needsThawing } from "./charms";
import { computed } from "vue";
import type { ParsedItem } from "@/parser";
import { AppConfig } from "../Config";
import { paysOf, readWaystone } from "./maps";
import { styleOf } from "./style";
import { useMoney } from "./useMoney";
import { tierLevel, xpShare } from "./xp";

const props = defineProps<{ item: ParsedItem; ex?: number | null }>();
const { fmtEx } = useMoney();
const cfg = computed(() => AppConfig().gloam);
const way = computed(() =>
  readWaystone(
    props.item,
    cfg.value.res,
    styleOf(cfg.value),
    needsThawing(cfg.value) === false,
  ),
);
const pays = computed(() => paysOf(props.item));
const fits = computed(() => {
  const { slots, tier, revives } = way.value;
  const more = slots < 2 ? "3 mods fit 2" : "6 mods fit 3";
  const level = cfg.value.level;
  return [
    `It takes ${slots || "no"} tablet${slots === 1 ? "" : "s"}${slots < 3 ? `, ${more}` : ""}.`,
    revives != null &&
      `You can come back ${revives > 1 ? `${revives} times` : revives ? "once" : "not at all"}.`,
    tier &&
      level >= 60 &&
      `It gives ${Math.floor(xpShare(level, tierLevel(tier)) * 100)}% of its experience at level ${level}.`,
    props.ex &&
      `Running it uses it up, and you could sell it for about ${fmtEx(props.ex)}.`,
  ]
    .filter(Boolean)
    .join(" ");
});
</script>
