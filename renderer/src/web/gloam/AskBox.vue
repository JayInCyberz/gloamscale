<template>
  <form :class="$style.ask" data-test="ask-box" @submit.prevent="send()">
    <label class="font-poe-sc text-lg text-gray-100" :for="id"
      >What goes wrong?</label
    >
    <div class="mt-1 flex gap-2">
      <input
        :id="id"
        v-model="text"
        :class="$style.field"
        placeholder="My mana runs out too fast"
        spellcheck="false"
        autocomplete="off"
        maxlength="200"
        data-test="ask-text"
      />
      <button class="btn" :disabled="!text.trim()" data-test="ask-send">
        What helps?
      </button>
    </div>
    <slot />
  </form>
</template>

<script setup lang="ts">
// Type what goes wrong. Used on Home and on its own page.
import { shallowRef, watch } from "vue";

const props = defineProps<{ said?: string }>();
const emit = defineEmits<{ (e: "ask", text: string): void }>();
const id = `ask-${Math.random().toString(36).slice(2, 8)}`;
const text = shallowRef(props.said ?? "");
watch(
  () => props.said,
  (t) => (text.value = t ?? ""),
);
function send() {
  if (text.value.trim()) emit("ask", text.value.trim());
}
</script>

<style lang="postcss" module>
.ask {
  max-width: 44rem;
}
.field {
  @apply min-w-0 flex-1 rounded border border-gray-700 bg-gray-900 px-2 py-1 text-base text-gray-100;
  &:focus {
    @apply border-ember-500 outline-none;
  }
}
</style>
