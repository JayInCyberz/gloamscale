<template>
  <div ref="root" class="flex flex-col gap-4">
    <div class="flex flex-wrap items-center gap-2">
      <div class="flex flex-wrap gap-2" role="tablist">
        <button
          v-for="g in groups"
          :key="g.name"
          role="tab"
          :aria-selected="g === group"
          :class="[$style.view, { [$style.on]: g === group }]"
          @click="pick(g)"
        >
          {{ g.name
          }}<span v-if="sum(g)" class="tnum ml-1 text-ember-400">
            {{ sum(g) }}</span
          >
        </button>
      </div>
      <div class="flex-1" />
      <slot name="actions" />
    </div>
    <div :class="{ [$style.two]: both }">
      <div v-for="(col, i) in columns" :key="i" :class="$style.col">
        <div
          v-if="col.choices.length > 1 || both"
          class="mb-3 flex flex-wrap gap-4 border-b border-gray-700"
          role="tablist"
        >
          <button
            v-for="p in col.choices"
            :key="p.id"
            role="tab"
            :aria-selected="p.id === col.shown"
            :class="[$style.part, { [$style.now]: p.id === col.shown }]"
            @click="open = p.id"
          >
            {{ p.name
            }}<span v-if="p.badge" class="tnum ml-1 text-ember-400">
              {{ p.badge }}</span
            >
          </button>
        </div>
        <div :key="col.shown" class="flex flex-col gap-3">
          <slot :name="col.shown" />
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
// The pages of a tab in a few groups. A wide window shows two of a group side
// by side, a narrow one lets you switch between them.
import { computed, reactive, shallowRef, watch } from "vue";
import { useElementSize } from "@vueuse/core";
import type { PaneGroup } from "./nav";

const props = defineProps<{ groups: PaneGroup[]; modelValue: string }>();
const emit = defineEmits<(e: "update:modelValue", id: string) => void>();
const open = computed({
  get: () => props.modelValue,
  set: (id) => emit("update:modelValue", id),
});

/** from here on both have room for their tables, in px */
const WIDE = 1200;
const root = shallowRef<HTMLElement | null>(null);
const { width } = useElementSize(root);

const has = (g: PaneGroup, id: string) => g.panes.some((p) => p.id === id);
const group = computed(
  () => props.groups.find((g) => has(g, open.value)) ?? props.groups[0],
);
/** the page last open in each group, and the last one at its side */
const last = reactive(new Map<string, string>());
const side = reactive(new Map<string, string>());
watch(
  [open, group],
  ([id, g]) => {
    if (!has(g, id)) return;
    last.set(g.name, id);
    if (id !== g.panes[0].id) side.set(g.name, id);
  },
  { immediate: true },
);
function pick(g: PaneGroup) {
  open.value = last.get(g.name) ?? g.panes[0].id;
}
const sum = (g: PaneGroup) => g.panes.reduce((n, p) => n + (p.badge ?? 0), 0);

const both = computed(
  () => width.value >= WIDE && group.value.panes.length > 1,
);
const columns = computed(() => {
  const { name, panes } = group.value;
  const [main, ...rest] = panes;
  if (!both.value) {
    const shown = has(group.value, open.value) ? open.value : main.id;
    return [{ choices: panes, shown }];
  }
  return [
    { choices: [main], shown: main.id },
    { choices: rest, shown: side.get(name) ?? rest[0].id },
  ];
});
</script>

<style lang="postcss" module>
.view {
  @apply rounded px-3 py-1.5 leading-none text-gray-400;
  &:hover {
    @apply text-gray-100;
  }
}
.on {
  @apply bg-gray-700 text-gray-100;
}
.two {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  gap: 2.5rem;
}
.col {
  min-width: 0;
  max-width: 64rem;
}
.part {
  @apply -mb-px border-b-2 border-transparent pb-1.5 leading-none text-gray-400;
  &:hover {
    @apply text-gray-100;
  }
}
.now {
  @apply border-ember-500 text-gray-100;
}
</style>
