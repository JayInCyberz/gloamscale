<template>
  <div ref="box" class="relative" @pointerdown.stop>
    <button
      :class="$style.open"
      title="Look"
      aria-label="Look"
      :aria-expanded="open"
      data-test="look"
      @click="open = !open"
    >
      <i class="fas fa-palette" />
    </button>
    <div v-if="open" :class="$style.menu" data-test="look-menu">
      <button
        v-for="t in THEMES"
        :key="t.id"
        :class="[$style.theme, { [$style.on]: cfg.theme === t.id }]"
        :aria-pressed="cfg.theme === t.id"
        :data-theme-id="t.id"
        @click="pick(t.id)"
      >
        <span :class="$style.sample" class="gs-sample" :data-theme="t.id"
          ><i /><i /><i
        /></span>
        <span class="min-w-0 flex-1">
          <span class="block text-gray-100">{{ t.name }}</span>
          <span class="block text-gray-400">{{ t.hint }}</span>
        </span>
      </button>
      <label :class="$style.art">
        <input v-model="cfg.art" type="checkbox" @change="saveConfig()" />
        <span
          >Game pictures
          <span class="block text-gray-500"
            >They load from the game's own image server, and the few it doesn't
            have from GitHub.</span
          ></span
        >
      </label>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, shallowRef } from "vue";
import { onClickOutside } from "@vueuse/core";
import { AppConfig, saveConfig } from "../Config";
import { type Theme, THEMES } from "./themes";

const cfg = computed(() => AppConfig().gloam);
const open = shallowRef(false);
const box = shallowRef<HTMLElement | null>(null);
onClickOutside(box, () => {
  open.value = false;
});
function pick(id: Theme) {
  cfg.value.theme = id;
  saveConfig();
}
</script>

<style lang="postcss" module>
.open {
  @apply px-2 py-3 leading-none text-gray-500;
  &:hover,
  &[aria-expanded="true"] {
    @apply text-ember-400;
  }
}
.menu {
  position: absolute;
  right: 0;
  top: 100%;
  z-index: 20;
  width: 16rem;
  @apply rounded border border-gray-700 bg-gray-900 p-1;
  box-shadow: 0 0.75rem 2rem rgba(0, 0, 0, 0.7);
}
.theme {
  @apply flex w-full items-center gap-3 rounded border border-transparent p-2 text-left leading-tight;
  &:hover {
    @apply bg-gray-800;
  }
  &.on {
    @apply border-ember-600;
  }
}
.sample {
  display: flex;
  overflow: hidden;
  width: 3rem;
  height: 1.75rem;
  border-radius: 3px;
  border: 1px solid rgb(var(--g-600));

  i {
    flex: 1;
    background: rgb(var(--g-900));
  }
  i:nth-child(2) {
    background: rgb(var(--g-700));
  }
  i:nth-child(3) {
    background: rgb(var(--e-500));
  }
}
.art {
  @apply mt-1 flex items-start gap-2 border-t border-gray-700 p-2 leading-tight text-gray-300;
  input {
    margin-top: 0.15em;
    accent-color: theme("colors.ember.500");
  }
}
</style>
