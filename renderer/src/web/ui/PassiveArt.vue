<template>
  <canvas
    v-show="art"
    ref="canvas"
    :class="$style.art"
    :style="{ width: `${size}rem`, height: `${size}rem` }"
    width="96"
    height="96"
    aria-hidden="true"
    data-test="passive-art"
  />
</template>

<script setup lang="ts">
import { computed, onMounted, shallowRef, watch } from "vue";
import { passiveArt } from "./tree-art";

/** The game's picture of a passive point; nothing until it has loaded */
const props = withDefaults(defineProps<{ node: number; size?: number }>(), {
  size: 2,
});
const canvas = shallowRef<HTMLCanvasElement>();
const art = computed(() => passiveArt(props.node));
function draw() {
  const c = canvas.value?.getContext("2d");
  if (!c || !art.value) return;
  c.clearRect(0, 0, 96, 96);
  c.drawImage(art.value, 0, 0, 96, 96);
}
onMounted(draw);
watch(art, draw);
</script>

<style lang="postcss" module>
.art {
  flex-shrink: 0;
  border-radius: 50%;
  @apply border border-gray-600;
}
</style>
