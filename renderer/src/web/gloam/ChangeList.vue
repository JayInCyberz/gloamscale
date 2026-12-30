<template>
  <ul v-if="changes.length">
    <li
      v-for="c in changes"
      :key="c.id"
      class="border-t border-gray-700 py-2 leading-snug"
      data-test="change"
    >
      <p>
        <span class="text-base text-gray-100">{{ c.name }}</span><span
          v-if="c.where"
          class="ml-3 text-gray-500"
          >{{ c.where }}</span
        >
      </p>
      <p v-for="(l, i) in c.lines" :key="i" class="tnum text-gray-300">
        <template v-if="l.was != null && l.now != null">
          <span class="text-gray-500">{{ l.was }}</span>{{ " "
          }}<i
            class="fas fa-arrow-right mx-1 text-xs text-gray-600"
            aria-label="now"
          />{{ " " }}{{ l.now }}
        </template>
        <template v-else-if="l.now != null">New: {{ l.now }}</template>
        <span v-else class="text-gray-500">Gone: {{ l.was }}</span>
      </p>
    </li>
  </ul>
</template>

<script setup lang="ts">
import type { Change } from "./patch";

defineProps<{ changes: Change[] }>();
</script>
