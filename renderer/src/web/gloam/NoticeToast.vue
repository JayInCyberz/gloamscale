<template>
  <transition
    enter-active-class="animate__animated animate__fadeIn"
    leave-active-class="animate__animated animate__fadeOut"
  >
    <div v-if="notice" :class="$style.toast" role="status">
      <i class="fas" :class="[notice.icon, $style.icon]" />
      <div>
        <p class="font-semibold text-gray-100">{{ notice.title }}</p>
        <p class="text-gray-400">{{ notice.text }}</p>
      </div>
    </div>
  </transition>
</template>

<script setup lang="ts">
import { computed, shallowRef } from "vue";
import { Host } from "@/web/background/IPC";
import { said } from "./use-loot";

const own = shallowRef<{ icon: string; title: string; text: string }>();
const notice = computed(() => own.value ?? said.now);
let timer: ReturnType<typeof setTimeout> | undefined;

Host.onEvent("MAIN->CLIENT::notice", ({ kind, text }) => {
  switch (kind) {
    case "copy-failed":
      own.value = {
        icon: "fa-hand-pointer",
        title: "The game copied nothing",
        text: "Keep the cursor on the item until its tooltip shows, then press again.",
      };
      break;
    case "key-taken":
      own.value = {
        icon: "fa-keyboard",
        title: `${text} is used by another program`,
        text: "Close Exiled Exchange 2 if it is running, or pick another key in Settings.",
      };
      break;
    case "search-copied":
      own.value = {
        icon: "fa-clipboard",
        title: "Search copied",
        text: "Click the stash search box and press Ctrl + V.",
      };
      break;
  }
  clearTimeout(timer);
  timer = setTimeout(
    () => {
      own.value = undefined;
    },
    kind === "key-taken" ? 9000 : 4000,
  );
});
</script>

<style lang="postcss" module>
.toast {
  position: absolute;
  z-index: 1000;
  left: 50%;
  bottom: 22%;
  transform: translateX(-50%);
  max-width: 26rem;
  pointer-events: none;
  @apply flex items-center gap-3 rounded border border-ember-600 bg-gray-900 px-4 py-2;
}
.icon {
  @apply text-lg text-ember-500;
}
</style>
