<template>
  <section :class="$style.box" data-test="sheet-box">
    <div class="flex flex-wrap items-center gap-x-3 gap-y-1">
      <span class="text-gray-100">Update from the game</span>
      <span class="flex-1 text-gray-400">
        Open your character panel in the game and press
        <kbd v-if="cfg.sheetKey">{{ cfg.sheetKey }}</kbd><template v-else
          >the key you set in Settings</template
        >. Or paste a screenshot of it here with Ctrl + V.
      </span>
      <label class="btn cursor-pointer">
        {{ busy ? "Reading…" : "Choose a picture" }}
        <input
          type="file"
          accept="image/png,image/jpeg"
          class="hidden"
          :disabled="busy"
          data-test="sheet-file"
          @change="chosen"
        />
      </label>
    </div>
    <p v-if="error" class="mt-1 text-red-400" data-test="sheet-error">
      {{ error }}
    </p>
    <p v-else-if="last" class="tnum mt-1" data-test="sheet-last">
      <span class="text-gray-400">{{ when }}: </span>
      <span class="text-gray-100"
        >{{
          last.changes.length
            ? last.changes.map(changeText).join(", ")
            : "nothing had changed"
        }}.</span
      >
      {{ " "
      }}<span v-if="last.unclear.length" class="text-ember-400">
        Could not read {{ last.unclear.join(" or ") }}, so type it under
        Priorities.</span
      >
      <button v-if="last.changes.length" class="btn ml-2" @click="undo">
        Undo
      </button>
    </p>
  </section>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { useEventListener } from "@vueuse/core";
import { AppConfig } from "../Config";
import { Host } from "../background/IPC";
import { panelCounts } from "./char-sheet";
import { changeText, useSheet } from "./use-sheet";

const cfg = computed(() => AppConfig().gloam);
const { busy, error, readPicture, paste, undo } = useSheet();
// the browser page listens everywhere, the overlay only while this is open
if (!Host.isBrowserTab) useEventListener(window, "paste", paste);
const last = computed(() => {
  const s = cfg.value.sheet;
  return s && s.char === cfg.value.charId && panelCounts(cfg.value) ? s : null;
});
const when = computed(() =>
  new Date(last.value!.at).toLocaleString([], {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  }),
);
function chosen(e: Event) {
  const input = e.target as HTMLInputElement;
  if (input.files?.[0]) readPicture(input.files[0]);
  input.value = "";
}
</script>

<style lang="postcss" module>
.box {
  @apply rounded border border-gray-700 bg-gray-900 px-3 py-2 leading-snug;
  kbd {
    @apply rounded border border-gray-600 px-1 text-gray-200;
  }
}
</style>
