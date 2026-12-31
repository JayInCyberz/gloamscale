<template>
  <span v-if="!AppConfig().readClientLog" class="text-gray-400">
    <slot />
    <button class="btn ml-1" data-test="read-log" @click.prevent="turnOn">
      Read the game's log
    </button>
  </span>
</template>

<script setup lang="ts">
// One press where a page needs the game's log, in place of the way to Settings.
import { AppConfig, saveConfig } from "../Config";

function turnOn() {
  AppConfig().readClientLog = true;
  saveConfig();
}
</script>
