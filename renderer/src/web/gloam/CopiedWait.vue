<template>
  <div
    v-if="copying.waiting()"
    class="mt-2 flex flex-wrap items-start gap-2"
    data-test="copied-wait"
  >
    <p class="min-w-64 flex-1 text-gray-300">
      {{
        copying.says.value ||
        "The poe.ninja page is open. Copy the Path of Building code there and come back here: it is read in by itself."
      }}
    </p>
    <button class="btn" data-test="copied-look" @click="copying.look(true)">
      I copied it
    </button>
    <button class="btn" @click="again">Open the page again</button>
    <button class="btn" @click="copying.stop()">Cancel</button>
  </div>
</template>

<script setup lang="ts">
import type { Copying } from "./use-copied";

const props = defineProps<{ copying: Copying }>();
const again = () => window.open(props.copying.link());
</script>
