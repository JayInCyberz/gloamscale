<template>
  <div class="flex flex-col gap-4" data-test="trade-view">
    <p class="text-gray-300">
      When someone wants to buy from you, a small window over the game shows
      who, what, the price and where it is in your stash. One press sends one
      line to the game's chat. Nothing is sent by itself.
    </p>
    <p v-if="!AppConfig().readClientLog" class="flex items-center gap-3">
      <span class="text-gray-100"
        >It needs the game's log file, which is off now.</span
      >
      <button class="btn" @click="AppConfig().readClientLog = true">
        Read the log
      </button>
    </p>
    <div class="flex flex-col gap-2">
      <ui-checkbox v-model="cfg.popup">Show buyers over the game</ui-checkbox>
      <ui-checkbox v-model="cfg.others">Show other whispers too</ui-checkbox>
    </div>
    <div class="flex flex-wrap gap-4">
      <label class="flex items-center gap-2"
        >Quick thanks
        <input v-model="cfg.thanks" maxlength="100" :class="$style.words" />
      </label>
      <label class="flex items-center gap-2"
        >Please wait
        <input v-model="cfg.wait" maxlength="100" :class="$style.words" />
      </label>
    </div>
    <div>
      <p class="text-gray-100">To use it</p>
      <ul class="list-disc pl-5 text-gray-300">
        <li>Hold Ctrl, move onto the window and click. Then you're back.</li>
        <li>Drag it by its top line to where it suits you.</li>
        <li>
          Or give Invite, Trade, Thanks, Wait, Hideout and Close a key of their
          own under Settings, Hotkeys.
        </li>
        <li>
          If the item is under Selling, it warns when the offer is lower than
          your price, and Sold marks it.
        </li>
        <li>
          Finish what you type first: Enter sends whatever is in the chat box.
        </li>
      </ul>
    </div>
    <p class="text-gray-500">
      Items in merchant tabs are bought without a whisper, so they don't show up
      here.
    </p>
  </div>
</template>

<script setup lang="ts">
import { computed } from "vue";
import UiCheckbox from "@/web/ui/UiCheckbox.vue";
import { AppConfig } from "../Config";

const cfg = computed(() => AppConfig().gloam.trade);
</script>

<style lang="postcss" module>
.words {
  @apply w-40 rounded border border-gray-700 bg-gray-900 px-2 py-1 text-gray-100;
}
</style>
