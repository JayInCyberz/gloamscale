<template>
  <div
    v-if="text"
    class="flex items-center gap-3 border-b border-gray-700 bg-gray-800 px-3 py-1.5"
    data-test="update"
    role="status"
  >
    <span class="tnum min-w-0 flex-1 text-gray-100">{{ text }}</span>
    <button
      v-if="info.state === 'ready'"
      class="btn"
      @click="askUpdate('install')"
    >
      Update
    </button>
    <button
      v-if="info.state === 'failed'"
      class="btn"
      @click="askUpdate('page')"
    >
      Get it by hand
    </button>
  </div>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { Host } from "@/web/background/IPC";
import { askUpdate, updateText } from "./update";

const info = Host.updateInfo;
const text = computed(() => updateText(info.value));
</script>
