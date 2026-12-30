<template>
  <div v-if="on" :class="$style.pill" role="status" data-test="check-pill">
    <span :class="$style.dot" />
    <b class="text-gray-100">Check mode</b>
    <span v-for="k in keys" :key="k.key" class="text-gray-400"
      ><kbd :class="$style.key">{{ k.key }}</kbd> {{ k.does }}</span
    >
    <b v-if="into" class="tnum text-green-400" data-test="counting">{{
      into
    }}</b>
    <span v-else-if="checked.length" class="tnum text-gray-200">
      {{ checked.length }} checked<template v-if="worth.count"
        >, {{ worth.count }} to sell for about {{ fmtEx(worth.ex) }}</template
      >
    </span>
  </div>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { AppConfig, getConfigForHost } from "@/web/Config";
import { checked, worth } from "./checked";
import { useLedger } from "./use-ledger";
import { useLive } from "./live";
import { useMoney } from "./useMoney";

const { fmtEx } = useMoney();
const { checkMode } = useLive();
// the full price check has its title bar there, for moving and closing it
const covers = computed(() =>
  AppConfig().widgets.some(
    (w) => w.wmType === "price-check" && w.wmWants === "show",
  ),
);
const on = computed(() => checkMode.value && !covers.value);

const { book, tabs, loot, favours } = useLedger();
const into = computed(() => {
  const to = book.value.countTo;
  if (!to) return "";
  if (to.to === "loot") {
    return `Counting loot: ${fmtEx(loot.value.ex)}`;
  }
  if (to.to === "ritual") return `Ritual board: ${favours.value.length}`;
  const t = tabs.value.find((x) => x.id === to.id);
  return t ? `Counting ${t.name}: ${t.list.length}, ${fmtEx(t.ex)}` : "";
});

const SIGN: Record<string, string> = { Equal: "=", Minus: "-" };
const BUTTON: Record<number, string> = {
  3: "Middle click",
  4: "Back button",
  5: "Forward button",
};
const keys = computed(() => {
  // eslint-disable-next-line @typescript-eslint/no-unused-expressions
  AppConfig().gloam;
  const check = on.value ? getConfigForHost().check : null;
  if (!check) return [];
  const { fullKey, tagKey, button } = check;
  const tag = [
    tagKey && (SIGN[tagKey] ?? tagKey),
    button && BUTTON[button],
  ].filter(Boolean);
  return [
    ...(tag.length ? [{ key: tag.join(" or "), does: "price" }] : []),
    ...(fullKey ? [{ key: SIGN[fullKey] ?? fullKey, does: "full check" }] : []),
    { key: "Esc", does: "off" },
  ];
});
</script>

<style lang="postcss" module>
.pill {
  position: absolute;
  z-index: 1000;
  left: 50%;
  top: 0.5rem;
  transform: translateX(-50%);
  pointer-events: none;
  @apply flex items-center gap-3 whitespace-nowrap rounded border border-ember-600 bg-gray-900 px-3 py-1.5 leading-none;
}
.dot {
  @apply h-2 w-2 rounded-full bg-ember-500;
}
.key {
  @apply rounded bg-gray-700 px-1.5 py-0.5 text-gray-100;
}
</style>
