<template>
  <div
    :class="[$style.titlebar, { [$style.movable]: movable }]"
    :title="movable ? 'Drag to move' : undefined"
    @pointerdown="emit('grab', $event)"
  >
    <slot />
    <button @click="emit('click')" class="truncate">{{ title }}</button>
    <button
      @click.stop="emit('close')"
      tabindex="-1"
      :class="[$style.button, $style.close]"
      title="Close"
    >
      <i class="fas fa-times"></i>
    </button>
  </div>
</template>

<script setup lang="ts">
defineProps<{
  title?: string;
  movable?: boolean;
}>();

const emit = defineEmits<{
  (e: "click" | "close"): void;
  (e: "grab", ev: PointerEvent): void;
}>();
</script>

<style lang="postcss" module>
.movable {
  cursor: move;
  touch-action: none;
}
.titlebar {
  @apply border-b border-gray-700 bg-gray-900 text-gray-400;
  display: flex;
  justify-content: space-between;
  align-items: center;
  height: 2rem;
  flex-shrink: 0;
  line-height: 2rem;

  button {
    @apply px-2 pt-px;

    &:hover {
      @apply bg-gray-800 text-gray-100;
    }

    &.close:hover {
      @apply text-red-200;
      background: theme("colors.red.500");
    }
  }
}
</style>
