<template>
  <div v-if="broken" class="flex flex-col items-start gap-2" role="alert">
    <p class="text-lg text-gray-100">This page stumbled.</p>
    <p class="text-gray-400">
      The rest of the app still works. If it keeps happening, copy the report
      under Setup, Check-up and send it.
    </p>
    <p class="text-red-400">{{ broken }}</p>
    <button class="btn" data-test="tab-again" @click="broken = ''">
      Try again
    </button>
  </div>
  <component :is="tab" v-else />
</template>

<script setup lang="ts">
// Without this one bad value leaves an empty page and no word about why
import { onErrorCaptured, shallowRef, type Component } from "vue";

// handed over as a value: a kept page must not follow the tab that is open now
defineProps<{ tab: Component }>();

/** Vue's names while developing, its numbers in the built app */
const DRAWING = ["setup function", "render function", "0", "1"];

const broken = shallowRef("");
onErrorCaptured((e, _, info) => {
  // a button that failed is no reason to take the page away
  if (DRAWING.includes(String(info))) {
    broken.value = (e as Error)?.message || String(e);
  }
  // goes on to the report
  return true;
});
</script>
