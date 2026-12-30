<template>
  <div v-if="config.wmWants === 'show'" :class="$style.place" @keydown="again">
    <find-box ref="box" @close="close" @opened="opened" />
  </div>
</template>

<script lang="ts">
import type { Widget, WidgetSpec } from "../overlay/interfaces";

export default {
  widget: {
    type: "gloam-find",
    instances: "single",
    initInstance: (): Widget => ({
      wmId: 0,
      wmType: "gloam-find",
      wmTitle: "",
      wmWants: "hide",
      wmZorder: "exclusive",
      wmFlags: ["invisible-on-blur", "hide-on-blur", "menu::skip"],
    }),
  } satisfies WidgetSpec,
};
</script>

<script setup lang="ts">
import { inject, nextTick, shallowRef } from "vue";
import { AppConfig } from "../Config";
import { Host, MainProcess } from "../background/IPC";
import type { WidgetManager } from "../overlay/interfaces";
import FindBox from "./FindBox.vue";

const props = defineProps<{ config: Widget }>();
const wm = inject<WidgetManager>("wm")!;
const box = shallowRef<InstanceType<typeof FindBox> | null>(null);

Host.onEvent("MAIN->CLIENT::widget-action", ({ target }) => {
  if (target !== "gloam-find") return;
  if (props.config.wmWants === "show") {
    close();
    return;
  }
  wm.show(props.config.wmId);
  // the window gets the keyboard a moment after it is asked for
  for (const ms of [0, 60, 200]) setTimeout(() => box.value?.focus(), ms);
});

/** back to what was there before: the game */
function close() {
  wm.hide(props.config.wmId);
  MainProcess.sendEvent({
    name: "OVERLAY->MAIN::focus-game",
    payload: undefined,
  });
}
/** the same keys close it; the game's hotkeys are off while this has the keyboard */
function again(e: KeyboardEvent) {
  const pressed = [
    e.ctrlKey && "Ctrl",
    e.shiftKey && "Shift",
    e.altKey && "Alt",
    e.code.replace(/^(Key|Digit)/, ""),
  ]
    .filter(Boolean)
    .join(" + ");
  if (pressed !== AppConfig().gloam.findKey) return;
  e.preventDefault();
  close();
}
function opened() {
  wm.hide(props.config.wmId);
  const hub = AppConfig().widgets.find((w) => w.wmType === "gloam-hub");
  if (hub) wm.show(hub.wmId);
}

nextTick(() => {
  props.config.wmWants = "hide";
});
</script>

<style lang="postcss" module>
.place {
  position: absolute;
  left: 50%;
  top: 16%;
  max-width: 92vw;
  transform: translateX(-50%);
}
</style>
