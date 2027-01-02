<template>
  <section
    v-if="tablet || way"
    :class="$style.card"
    :data-tone="(tablet ?? way)!.tone"
    data-test="map-card"
  >
    <p :class="$style.title">{{ (tablet ?? way)!.title }}</p>
    <p class="mt-1 leading-tight text-gray-100">{{ (tablet ?? way)!.why }}</p>

    <template v-if="tablet">
      <ul v-if="tablet.lines.length" class="mt-2">
        <li
          v-for="x in tablet.lines"
          :key="x.line.ref"
          class="tnum flex gap-2 leading-snug"
        >
          <span class="flex-1" :class="GRADE[x.line.grade].color">{{
            x.line.label
          }}</span>
          <span v-if="x.line.range" class="text-gray-400"
            >{{ x.value }} of {{ x.line.range[1]
            }}{{ x.top ? ", high roll" : "" }}</span
          >
          <span class="w-14 text-right text-gray-500">{{
            GRADE[x.line.grade].text
          }}</span>
        </li>
      </ul>
      <p v-if="tablet.uses" class="tnum mt-1 text-gray-500">
        {{ tablet.uses }} uses left. A fresh one has 10, uniques 1 to 5.
      </p>
    </template>

    <template v-if="way">
      <p v-if="way.together" class="tnum mt-2 leading-tight text-gray-200">
        Together: hits about {{ Math.round(way.together * 100) }}% harder.
      </p>
      <ul v-if="way.dangers.length" class="mt-2 flex flex-col gap-1">
        <li v-for="d in way.dangers" :key="d.text" class="leading-tight">
          <b
            class="font-semibold"
            :class="d.weight >= 1.5 ? 'text-red-400' : 'text-gray-200'"
            >{{ d.text }}.</b
          >{{ " " }}<span class="text-gray-400">{{ d.why }}</span>
        </li>
      </ul>
      <p v-if="!item.isUnidentified" class="tnum mt-2 text-gray-500">
        Fits {{ way.slots }} tablet{{ way.slots === 1 ? "" : "s"
        }}<template v-if="way.slots < 3"
          >, {{ way.slots < 2 ? "3 mods fit 2" : "6 mods fit 3" }}</template
        >.<template v-if="xp">{{ ` ${xp}` }}</template>
      </p>
    </template>
  </section>
</template>

<script setup lang="ts">
import { computed } from "vue";
import type { ParsedItem } from "@/parser";
import { AppConfig } from "@/web/Config";
import { isTablet, isWaystone, readTablet } from "./maps";
import { waystoneFor } from "./my-waystone";
import { tierLevel, xpShare } from "./xp";

const props = defineProps<{ item: ParsedItem }>();
const GRADE = {
  2: { text: "wanted", color: "text-green-400" },
  1: { text: "useful", color: "text-gray-100" },
  0: { text: "weak", color: "text-gray-400" },
};

const cfg = computed(() => AppConfig().gloam);
const tablet = computed(() =>
  isTablet(props.item) ? readTablet(props.item) : null,
);
const way = computed(() =>
  isWaystone(props.item) ? waystoneFor(cfg.value, props.item) : null,
);
const xp = computed(() => {
  const tier = way.value?.tier;
  if (!tier || cfg.value.level < 60) return "";
  const share = xpShare(cfg.value.level, tierLevel(tier));
  return `${Math.floor(share * 100)}% XP at level ${cfg.value.level}.`;
});
</script>

<style lang="postcss" module>
.card {
  --tone: theme("colors.gray.400");
  @apply mb-3 rounded border border-gray-700 bg-gray-900 p-2;
  border-left: 3px solid var(--tone);

  &[data-tone="good"] {
    --tone: theme("colors.green.400");
  }
  &[data-tone="mid"] {
    --tone: theme("colors.ember.500");
  }
  &[data-tone="low"] {
    --tone: theme("colors.red.400");
  }
}
.title {
  color: var(--tone);
  font-family: Metamorphous, AlegreyaSC, serif;
  @apply text-xl leading-none;
}
</style>
