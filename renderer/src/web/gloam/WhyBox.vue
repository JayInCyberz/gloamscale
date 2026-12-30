<template>
  <details :open="open" :class="$style.why" data-test="why">
    <summary>{{ title }}</summary>
    <div class="mt-1 leading-snug text-gray-300"><slot /></div>
  </details>
</template>

<script setup lang="ts">
/** A reason that stays out of the way until you want it */
defineProps<{ title: string; open?: boolean }>();
</script>

<style lang="postcss" module>
.why {
  @apply my-1;
  max-width: 44rem;

  summary {
    @apply cursor-pointer text-gray-400 underline decoration-gray-600 underline-offset-4;
    width: fit-content;

    &:hover {
      @apply text-gray-100;
    }
  }
  &[open] {
    @apply border-l border-gray-600 pl-3;
  }
  li + li,
  p + p {
    @apply mt-1;
  }
}
</style>
