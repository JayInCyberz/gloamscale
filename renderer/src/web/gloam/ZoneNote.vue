<template>
  <section
    v-if="at"
    class="border-l-2 border-ember-500 pl-3 leading-tight"
    data-test="zone"
  >
    <h3 class="font-poe-sc text-lg text-gray-100">
      While it lasts: the corrupted maps
    </h3>
    <p class="text-gray-300">
      Around the ruins of Weylin Acropolis monsters have 100% more
      effectiveness: harder to kill, and they give more loot and experience. On
      the atlas it lies at <span class="tnum">{{ at }}</span>. Look for the
      crater and the red markers. You don't need to fight for a castle.
    </p>
    <p class="text-gray-400">
      {{
        weak
          ? `With ${weak} resistance as low as yours, begin with a waystone a few tiers under your highest.`
          : "Begin with a plain waystone, and add tablets once the packs die fast enough."
      }}
      Read the map first: some there don't show the bonus.
    </p>
    <p class="text-gray-500">
      Still there on December 30. No end is announced.
      <a
        class="underline"
        :href="ZONE_SOURCE.url"
        target="_blank"
        rel="noreferrer"
        >{{ ZONE_SOURCE.name }}</a
      >
    </p>
  </section>
</template>

<script setup lang="ts">
// Something that pays now and may be gone next week.
import { computed } from "vue";
import { AppConfig } from "../Config";
import { useLeagues } from "../background/Leagues";
import { ELEMENTS } from "./config";
import { needRes } from "./style";
import { ZONE_SOURCE, zoneIn } from "./zone";

const { selectedId } = useLeagues();
const at = computed(() => zoneIn(selectedId.value, Date.now()));
/** the lowest one, when it is far under what high maps ask for */
const weak = computed(() => {
  const res = needRes(AppConfig().gloam);
  const [low] = ELEMENTS.filter(
    (el) => res[el] != null && res[el]! < (el === "chaos" ? 0 : 60),
  ).sort((a, b) => res[a]! - res[b]!);
  return low;
});
</script>
