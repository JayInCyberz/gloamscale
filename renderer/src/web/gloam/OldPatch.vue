<template>
  <p v-if="old" class="text-red-400" data-test="old-patch">
    This build was made for patch {{ old }}. Gear, gems and the passive tree
    have changed since, so parts of it may be gone from the game and its damage
    can't be worked out. Look for one made for {{ now }}.
  </p>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { olderPatch, TREE_NOW } from "@ipc/engine";

const props = defineProps<{ version: string | undefined }>();
const old = computed(() => olderPatch(props.version));
const now = TREE_NOW.replace("_", ".");
</script>
