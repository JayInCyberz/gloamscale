<template>
  <section v-if="found" data-test="tree-found">
    <h3 class="font-poe-sc text-lg text-gray-100">What you searched for</h3>
    <p v-if="!found.list.length" class="leading-snug text-gray-400">
      {{
        hits.size
          ? "Only points of another ascendancy have that."
          : "No point has that."
      }}
    </p>
    <p v-else-if="lent" class="leading-snug text-gray-400">
      Your own tree isn't read in, so the points the build has at level
      {{ lent }} count as yours here.
    </p>
    <div
      v-for="p in found.list"
      :key="p.id"
      :class="[$style.step, { [$style.lit]: lit === `found${p.id}` }]"
      data-test="tree-found-row"
      @click="$emit('show', `found${p.id}`, p.path.length ? p.path : [p.id])"
    >
      <div class="flex items-center gap-2">
        <passive-art :node="p.id" :size="1.9" />
        <b class="min-w-0 flex-1 font-semibold text-gray-100">{{
          about(p.id).name
        }}</b>
        <span class="tnum whitespace-nowrap text-gray-300">{{
          p.mine
            ? "yours"
            : p.path.length
              ? pointsOf(p.path.length)
              : "out of reach"
        }}</span>
      </div>
      <p
        v-for="line in whole(about(p.id).stats)"
        :key="line"
        class="leading-snug text-gray-400"
      >
        {{ line }}
      </p>
      <p
        v-if="gain(p)"
        class="tnum leading-snug"
        :class="both(gain(p)!) > 0.0005 ? 'text-green-400' : 'text-gray-500'"
      >
        {{ p.mine ? "Without it: " : p.path.length > 1 ? "All of them: " : ""
        }}{{ sayGain(gain(p)!) }}
      </p>
    </div>
    <p v-if="found.more" class="text-gray-500">
      and {{ found.more }} more, farther away
    </p>
  </section>
</template>

<script setup lang="ts">
import { computed } from "vue";
import type { PointSwap } from "@ipc/engine";
import PassiveArt from "@/web/ui/PassiveArt.vue";
import type { TreeSpec } from "./config";
import { both, type Gain, sayGain } from "./gains";
import type { TreeData } from "./tree";
import { type FoundPoint, foundPoints } from "./tree-found";
import { useTree } from "./use-tree";
import { whole } from "./words";

const props = defineProps<{
  data: TreeData;
  /** what the search lights up on the map */
  hits: Set<number>;
  /** the points your character counts with */
  tree: TreeSpec;
  /** the level, when those are the build's points and not read from yours */
  lent?: number;
  lit: string;
  /** what points taken or given back do; left out while nobody can say */
  bring?: (swap: PointSwap) => Gain | undefined;
}>();
defineEmits<{ (e: "show", key: string, path: number[]): void }>();
const { about, pointsOf } = useTree();

const found = computed(() => foundPoints(props.data, props.hits, props.tree));
const gain = (p: FoundPoint) =>
  p.mine
    ? props.bring?.({ off: [p.id] })
    : p.path.length
      ? props.bring?.({ on: p.path.map((id) => [id, 0]) })
      : undefined;
</script>

<style lang="postcss" module>
.step {
  cursor: pointer;
  border-left: 3px solid transparent;
  @apply border-t border-gray-700 px-2 py-1;
  border-left-color: transparent;
  &:hover {
    @apply bg-gray-700;
  }
  &.lit {
    @apply bg-gray-900;
    border-left-color: theme("colors.ember.500");
  }
}
</style>
