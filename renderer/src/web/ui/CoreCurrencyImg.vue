<template>
  <div
    class="max-h-full max-w-full"
    :class="{ 'overflow-hidden': overflowHidden }"
  >
    <ui-item-img :icon="icon" />
  </div>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { currencyArt } from "./art";
import UiItemImg from "./UiItemImg.vue";

const props = defineProps<{ currency: string; overflowHidden?: boolean }>();

const REF: Record<string, string> = {
  d: "Divine Orb",
  c: "Chaos Orb",
  e: "Exalted Orb",
  a: "Orb of Annulment",
};
const icon = computed(() =>
  currencyArt(REF[props.currency.toLowerCase().charAt(0)] ?? ""),
);
</script>
