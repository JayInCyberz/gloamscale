<template>
  <div class="mt-2 flex items-start gap-2" data-test="copied-wait">
    <p class="flex-1 text-gray-300">
      {{
        says ||
        "Your poe.ninja page is open. Copy the Path of Building code there and come back here: it is read in by itself."
      }}
    </p>
    <button class="btn" data-test="copied-look" @click="$emit('look')">
      I copied it
    </button>
    <button class="btn" @click="$emit('stop')">Cancel</button>
  </div>
</template>

<script setup lang="ts">
defineProps<{ says: string }>();
defineEmits<{ look: []; stop: [] }>();
</script>
