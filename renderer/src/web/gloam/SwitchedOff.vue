<template>
  <p v-if="off" class="text-ember-400" data-test="switched-off">
    Something you use is switched off for want of {{ off }}, so these numbers
    are about a build without it. Fix that first, under What to fix.
  </p>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { AppConfig } from "../Config";
import { attributesOf } from "./full-damage";
import { shortOf } from "./suggest";

const off = computed(() => {
  const at = attributesOf(AppConfig().gloam);
  return at ? shortOf(at) : "";
});
</script>
