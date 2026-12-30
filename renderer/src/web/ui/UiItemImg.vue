<template>
  <img
    :src="src"
    referrerpolicy="no-referrer"
    class="mx-auto max-h-full max-w-full"
    :class="{ 'overflow-hidden': overflowHidden }"
    @error="failed = icon"
  />
</template>

<script setup lang="ts">
import { computed, shallowRef } from "vue";
import { hasArt, MISSING, pictures } from "./art";

const props = defineProps<{ icon: string; overflowHidden?: boolean }>();

const failed = shallowRef("");
const src = computed(() =>
  (pictures.value || props.icon.startsWith("/")) &&
  hasArt(props.icon) &&
  failed.value !== props.icon
    ? props.icon
    : MISSING,
);
</script>
