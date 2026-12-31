<template>
  <div class="flex flex-col gap-2" data-test="tree-plan">
    <p v-if="!spec || !tree.data.value" class="text-gray-300">
      {{
        tree.failed.value
          ? "The passive tree could not be loaded."
          : spec
            ? "Loading the passive tree."
            : "This build has no passive tree. Paste one under Passive tree, or start a new build."
      }}
    </p>
    <template v-else>
      <div class="flex flex-wrap items-center gap-x-4 gap-y-2">
        <span class="tnum text-gray-100" data-test="tree-count">{{
          counted
        }}</span>
        <label class="text-gray-400"
          >New points count for
          <select v-model.number="lane" :class="$style.field">
            <option :value="0">both weapon sets</option>
            <option :value="1">weapon set I</option>
            <option :value="2">weapon set II</option>
          </select></label
        >
        <label class="text-gray-400"
          >Attribute points give
          <select v-model="attr" :class="$style.field">
            <option v-for="a in ATTRS" :key="a">{{ a }}</option>
          </select></label
        >
        <input
          v-model="find"
          :class="$style.field"
          placeholder="Search the tree"
          aria-label="Search the tree"
          @keydown.enter="map?.look([...hits], 900)"
        />
        <span v-if="find.trim()" class="tnum text-gray-400"
          >{{ hits.size }} found</span
        >
        <button class="btn ml-auto" @click="map?.fit()">Whole tree</button>
      </div>
      <p class="text-gray-400">
        Press a point to take the shortest way there. Press one you have to give
        it back, with everything behind it.
      </p>
      <div :class="$style.map">
        <tree-map
          ref="map"
          :data="tree.data.value"
          :mine="spec"
          :target="null"
          :lane="0"
          :route="[]"
          :hits="hits"
          @pick="clickPoint($event.id, lane, attr)"
        />
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed, shallowRef } from "vue";
import type { Lane, TreeSpec } from "./config";
import { countPoints, describe } from "./tree";
import TreeMap from "./TreeMap.vue";
import { usePlanner } from "./use-planner";
import { useTree } from "./use-tree";

/** The passive tree of the build, to change by hand */
const tree = useTree();
const { clickPoint, level } = usePlanner();
const spec = computed(() => tree.target.value);
const lane = shallowRef<Lane>(0);
const ATTRS: Array<TreeSpec["attrs"][number]> = [
  "Strength",
  "Dexterity",
  "Intelligence",
];
const attr = shallowRef<TreeSpec["attrs"][number]>("Dexterity");
const map = shallowRef<InstanceType<typeof TreeMap>>();
const find = shallowRef("");
const hits = computed(() => {
  const words = find.value.trim().toLowerCase();
  const data = tree.data.value;
  if (words.length < 2 || !data) return new Set<number>();
  return new Set(
    [...data.nodes.values()]
      .filter((n) => {
        const { name, stats } = describe(n, tree.className.value);
        return `${name} ${stats.join(" ")}`.toLowerCase().includes(words);
      })
      .map((n) => n.id),
  );
});
const counted = computed(() => {
  const n = countPoints(tree.data.value!, spec.value!);
  return [
    `${n.main} points`,
    n.sets[1] && `${n.sets[1]} for set I`,
    n.sets[2] && `${n.sets[2]} for set II`,
    `${n.ascendancy} ascendancy`,
    `${level.value - 1} come from level ${level.value}, the rest from quests`,
  ]
    .filter(Boolean)
    .join(", ");
});
</script>

<style lang="postcss" module>
.map {
  height: min(70vh, 48rem);
  @apply overflow-hidden rounded border border-gray-700;
  > * {
    height: 100%;
  }
}
.field {
  @apply rounded border border-gray-700 bg-gray-900 px-2 py-1 text-gray-100;
}
</style>
