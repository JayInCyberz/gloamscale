<template>
  <div ref="root" class="flex flex-col gap-4">
    <area-nav><slot name="actions" /></area-nav>
    <div :class="{ [$style.two]: both }">
      <div
        v-for="(col, i) in columns"
        :key="i"
        :class="[$style.col, { [$style.whole]: wide(col.shown) }]"
      >
        <div
          v-if="col.choices.length > 1 || both"
          class="mb-3 flex flex-wrap gap-4 border-b border-gray-700"
          role="tablist"
        >
          <button
            v-for="p in col.choices"
            :key="p.key"
            role="tab"
            :aria-selected="p.key === col.shown"
            :class="[$style.part, { [$style.now]: p.key === col.shown }]"
            @click="open(p.key)"
            :title="p.hint"
          >
            {{ p.name
            }}<span v-if="badges[p.key]" class="tnum ml-1 text-ember-400">
              {{ badges[p.key] }}</span
            >
          </button>
        </div>
        <div :key="col.shown" class="flex flex-col gap-3">
          <slot :name="viewOf(col.shown)" />
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
// The pages of one group. A wide window shows two of them side by side, a
// narrow one lets you switch between them.
import { computed, reactive, shallowRef, watch } from "vue";
import { useElementSize } from "@vueuse/core";
import AreaNav from "./AreaNav.vue";
import type { Group, Page } from "./nav";
import { useNav } from "./use-nav";

const props = defineProps<{ tab: "character" | "farm" | "market" }>();
const { here, group: current, groups, open, badges } = useNav();

/** from here on both have room for their tables, in px */
const WIDE = 1200;
const root = shallowRef<HTMLElement | null>(null);
const { width } = useElementSize(root);

const viewOf = (key: string) => key.split("/")[1];
const mine = (g?: Group) => g?.pages[0]?.to.tab === props.tab;
/** stays as it was while another tab is open and this one is kept */
const group = shallowRef<Group>(
  mine(current.value) ? current.value! : groups.value.find(mine)!,
);
watch(current, (g) => {
  if (mine(g)) group.value = g!;
});
const shown = shallowRef(here.value);
/** needs the whole width, so nothing stands beside it */
const wide = (key: string) =>
  group.value.pages.some((p) => p.key === key && p.wide);
const mainOf = (pages: Page[]) => pages.find((p) => !p.wide) ?? pages[0];
/** the page last open at the side of each group */
const side = reactive(new Map<string, string>());
watch(
  here,
  (key) => {
    const { name, pages } = group.value;
    if (!pages.some((p) => p.key === key)) return;
    shown.value = key;
    if (key !== mainOf(pages).key && !wide(key)) side.set(name, key);
  },
  { immediate: true },
);

const both = computed(
  () =>
    width.value >= WIDE &&
    !wide(shown.value) &&
    group.value.pages.filter((p) => !p.wide).length > 1,
);
const columns = computed(() => {
  const { name, pages } = group.value;
  const main = mainOf(pages);
  const rest = pages.filter((p) => p !== main && !p.wide);
  if (!both.value) {
    const now = pages.find((p) => p.key === shown.value) ?? main;
    return [{ choices: pages, shown: now.key }];
  }
  return [
    {
      choices: pages.filter((p) => p === main || p.wide),
      shown: main.key,
    },
    { choices: rest, shown: side.get(name) ?? rest[0].key },
  ];
});
</script>

<style lang="postcss" module>
.two {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  gap: 2.5rem;
}
.col {
  min-width: 0;
  max-width: 64rem;
}
.whole {
  max-width: 110rem;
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
