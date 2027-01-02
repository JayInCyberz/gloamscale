<template>
  <p v-if="says" class="tnum mt-1 text-gray-300" data-test="eclipse-swap">
    {{ says }}
  </p>
</template>

<script setup lang="ts">
// How much sooner or later Eclipse is back with this piece on
import { computed } from "vue";
import { sayRefill } from "./eclipse-fuel";
import { useEclipse } from "./use-eclipse";

const props = defineProps<{ slotName: string; name: string; text: string }>();
const { fuels, fuelsWith } = useEclipse();
const says = computed(() => {
  const now = fuels.value;
  const then = fuelsWith({
    slot: props.slotName,
    name: props.name,
    text: props.text,
  });
  return now && then && sayRefill(now, then);
});
</script>
