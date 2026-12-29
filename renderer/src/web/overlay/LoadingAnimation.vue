<template>
  <transition
    enter-active-class="animate__animated animate__fadeIn"
    leave-active-class="animate__animated animate__backOutDown"
  >
    <div :class="$style.widget" v-if="show">
      <div :class="$style.box">
        <div class="px-4 py-2">
          <div class="font-poe-sc text-lg text-ember-400">Gloamscale</div>
          <p>
            Ready. {{ copyKey }} on an item, {{ AppConfig().overlayKey }} for
            the menu.
          </p>
        </div>
      </div>
    </div>
  </transition>
</template>

<script setup lang="ts">
import { computed, shallowRef } from "vue";
import type { PriceCheckWidget } from "./widgets";
import { Host } from "@/web/background/IPC";
import { AppConfig } from "@/web/Config";

const copyKey = computed(() => {
  const w = AppConfig<PriceCheckWidget>("price-check")!;
  return w.hotkey ? `${w.hotkeyHold} + ${w.hotkey}` : w.hotkeyLocked;
});

const show = shallowRef(false);

Host.onEvent("MAIN->OVERLAY::overlay-attached", () => {
  if (!show.value && AppConfig().showAttachNotification) {
    show.value = true;
    setTimeout(() => {
      show.value = false;
    }, 5000);
  }
});
</script>

<style lang="postcss" module>
.widget {
  position: absolute;
  display: flex;
  width: 100%;
  justify-content: center;
  bottom: 20%;
}

.box {
  position: relative;
  display: flex;
  @apply border border-ember-600 bg-gray-900 text-gray-100;
  @apply rounded;
}
</style>
