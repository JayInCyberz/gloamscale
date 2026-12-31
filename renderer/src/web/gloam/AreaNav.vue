<template>
  <div v-if="spot" class="flex flex-wrap items-center gap-2">
    <div class="flex flex-wrap gap-2" role="tablist" data-test="groups">
      <button
        v-for="g in groups"
        :key="g.name"
        role="tab"
        :aria-selected="g === group"
        :title="g.pages.map((p) => `${p.name}: ${p.hint}`).join('\n')"
        :class="[$style.view, { [$style.on]: g === group }]"
        @click="openGroup(g)"
      >
        {{ g.name
        }}<span v-if="badgeOf(g.pages)" class="tnum ml-1 text-ember-400">
          {{ badgeOf(g.pages) }}</span
        >
      </button>
    </div>
    <div class="flex-1" />
    <slot />
    <button
      :class="[$style.pin, { [$style.pinned]: isPinned(here) }]"
      :aria-pressed="isPinned(here)"
      data-test="pin"
      @click="pin(here)"
    >
      <i class="fas fa-thumbtack mr-1 text-xs" />{{
        isPinned(here)
          ? `${spot.page.name} is on Home`
          : `Pin ${spot.page.name} to Home`
      }}
    </button>
  </div>
</template>

<script setup lang="ts">
// The second row of the menu: the parts of the area you are in
import { useNav } from "./use-nav";

const { spot, here, groups, group, openGroup, badgeOf, isPinned, pin } =
  useNav();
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
.pin {
  @apply px-1 leading-none text-gray-500;
  &:hover {
    @apply text-gray-100;
  }
}
.pinned {
  @apply text-ember-400;
}
</style>
