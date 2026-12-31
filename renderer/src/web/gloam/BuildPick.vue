<template>
  <div v-if="shelf.length" class="flex flex-wrap gap-2" data-test="build-pick">
    <button
      v-if="cfg.guide"
      class="text-gray-100"
      :class="[$style.one, $style.on]"
      aria-pressed="true"
    >
      {{ cfg.guide.name }}
    </button>
    <button
      v-for="p in shelf"
      :key="buildId(p.guide)"
      class="text-gray-400 hover:text-gray-100"
      :class="$style.one"
      aria-pressed="false"
      title="Open it. The checklist, the passive tree and the loot filter go with it."
      data-test="build-open"
      @click="open(buildId(p.guide))"
    >
      {{ p.guide.name }}
    </button>
  </div>
</template>

<script setup lang="ts">
// Your saved builds in a row; the lit one is what every page goes by.
import { computed } from "vue";
import { AppConfig, saveConfig } from "../Config";
import { buildId, openSaved } from "./builds";

const emit = defineEmits<{ (e: "opened"): void }>();
const cfg = computed(() => AppConfig().gloam);
/** by name, so a button stays about where it was */
const shelf = computed(() =>
  [...cfg.value.planner.shelf].sort((a, b) =>
    a.guide.name.localeCompare(b.guide.name),
  ),
);
function open(id: string) {
  if (!openSaved(cfg.value, id)) return;
  saveConfig();
  emit("opened");
}
</script>

<style lang="postcss" module>
.one {
  max-width: 16rem;
  @apply truncate rounded border border-gray-700 px-3 py-1;
}
.on {
  @apply border-ember-500 bg-gray-700;
}
</style>
