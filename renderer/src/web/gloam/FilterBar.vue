<template>
  <div v-if="by.worth" class="flex flex-col gap-2" data-test="filter">
    <div class="flex flex-wrap items-center gap-2">
      <input
        v-model="f.text"
        type="search"
        :placeholder="says"
        :aria-label="says"
        class="min-w-0 flex-1"
        style="min-width: 12rem"
        :class="$style.input"
        data-test="filter-text"
      />
      <select
        v-if="by.mods.length"
        v-model="f.mod"
        :class="$style.input"
        style="max-width: 16rem"
        aria-label="Mod"
        data-test="filter-mod"
        @change="f.least = null"
      >
        <option value="">Any mod</option>
        <option v-for="m in by.mods" :key="m.mod" :value="m.mod">
          {{ m.mod }} ({{ m.count }})
        </option>
      </select>
      <label v-if="f.mod" class="text-gray-400"
        >at least
        <input
          :value="f.least"
          type="number"
          min="0"
          class="tnum w-16 text-right"
          :class="$style.input"
          data-test="filter-least"
          @input="setLeast"
      /></label>
      <slot />
    </div>
    <div
      v-if="by.types.length > 1 || f.type"
      class="flex flex-wrap gap-1.5"
      role="group"
      aria-label="Type of item"
    >
      <button :class="$style.chip" :aria-pressed="!f.type" @click="f.type = ''">
        All
      </button>
      <button
        v-for="t in by.types"
        :key="t.type"
        :class="$style.chip"
        :aria-pressed="f.type === t.type"
        data-test="filter-type"
        @click="f.type = f.type === t.type ? '' : t.type"
      >
        {{ t.type }} <span class="tnum text-gray-500">{{ t.count }}</span>
      </button>
    </div>
    <p v-if="by.on && none" class="text-gray-400">
      Nothing here fits that.
      <button class="btn ml-1" @click="by.clear()">Show everything</button>
    </p>
  </div>
</template>

<script setup lang="ts">
// Words, a mod and the type of item. The same on every long list.
import { computed } from "vue";
import type { FilterState } from "./use-filter";

const props = withDefaults(
  defineProps<{ by: FilterState; says?: string; none?: boolean }>(),
  { says: "Search by name or mod" },
);
const f = computed(() => props.by.f);
function setLeast(e: Event) {
  const v = (e.target as HTMLInputElement).value;
  f.value.least = v === "" ? null : Number(v);
}
</script>

<style lang="postcss" module>
.input {
  @apply rounded border border-gray-700 bg-gray-900 px-2 py-1 text-gray-100;
}
.chip {
  @apply rounded-full border border-gray-700 px-2.5 py-1 leading-none text-gray-300;

  &:hover {
    @apply border-ember-600 text-gray-100;
  }
  &[aria-pressed="true"] {
    @apply border-ember-500 bg-ember-900 text-gray-100;
  }
}
</style>
