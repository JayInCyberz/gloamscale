<template>
  <div class="mt-1" data-test="wrong">
    <form
      v-if="asking"
      class="flex flex-wrap items-center gap-2 text-gray-300"
      @submit.prevent="save"
    >
      <label class="flex items-center gap-2"
        >It sells for about
        <input
          ref="field"
          v-model.number="amount"
          type="number"
          min="0"
          step="any"
          :class="$style.input"
          class="tnum w-20 text-right"
          data-test="wrong-amount"
      /></label>
      <select v-model="coin" :class="$style.input" aria-label="Currency">
        <option v-for="c in COINS" :key="c">{{ c }}</option>
      </select>
      <button class="btn-main" data-test="wrong-save">Save</button>
      <button type="button" class="btn" @click="asking = false">Cancel</button>
      <span class="text-gray-500">Leave it empty if you don't know.</span>
    </form>
    <p v-else class="flex flex-wrap items-center gap-2 text-gray-400">
      <button v-if="state?.item" class="btn" data-test="wrong-ask" @click="ask">
        Price is wrong
      </button>
      <template v-if="list.length">
        {{ list.length }} saved.
        <button class="btn" data-test="wrong-show" @click="shown = !shown">
          {{ shown ? "Hide" : "Show and copy" }}
        </button>
      </template>
    </p>
    <div v-if="shown && list.length" class="mt-2">
      <p class="flex flex-wrap items-center gap-2 text-gray-300">
        <span class="min-w-0 flex-1"
          >Paste this in the chat with Claude and the prices get tuned on it.
          Sellers are left out, and nothing is sent until you paste it.</span
        >
        <button class="btn-main" data-test="wrong-copy" @click="copy">
          {{ copied ? "Copied" : "Copy all" }}
        </button>
        <button class="btn" @click="clear">Clear</button>
      </p>
      <pre :class="$style.report" data-test="wrong-text">{{ text }}</pre>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, shallowRef, watch } from "vue";
import type { PanelState } from "@ipc/panel";
import { AppConfig, saveConfig } from "../Config";
import { Host } from "../background/IPC";
import { useLeagues } from "../background/Leagues";
import { addWrong, makeWrong, wrongText } from "./wrong";

/** without a state it only shows what was saved */
const props = defineProps<{ state?: PanelState }>();

const COINS = ["exalted", "chaos", "divine"];
const leagues = useLeagues();
const cfg = computed(() => AppConfig().gloam);
const list = computed(() => cfg.value.wrong);
const text = computed(() =>
  wrongText(list.value, Host.version.value, [
    ...cfg.value.chars.map((c) => c.name),
    AppConfig().accountName ?? "",
  ]),
);

const asking = shallowRef(false);
const amount = shallowRef<number | "">("");
const coin = shallowRef("exalted");
const field = shallowRef<HTMLInputElement | null>(null);
function ask() {
  amount.value = "";
  asking.value = true;
  nextTick(() => field.value?.focus());
}
// another item came in while you were typing
watch(
  () => props.state?.item?.text,
  () => {
    asking.value = false;
  },
);
function save() {
  const said = amount.value ? `${amount.value} ${coin.value}` : "";
  cfg.value.wrong = addWrong(
    list.value,
    makeWrong(props.state!, said, leagues.selectedId.value ?? ""),
  );
  saveConfig();
  asking.value = false;
}

const shown = shallowRef(false);
const copied = shallowRef(false);
async function copy() {
  await navigator.clipboard.writeText(text.value);
  copied.value = true;
  setTimeout(() => (copied.value = false), 1500);
}
function clear() {
  cfg.value.wrong = [];
  shown.value = false;
  saveConfig();
}
</script>

<style lang="postcss" module>
.input {
  @apply rounded border border-gray-700 bg-gray-900 px-2 py-1 text-gray-100;
}
.report {
  max-height: 24rem;
  user-select: text;
  @apply mt-2 overflow-auto whitespace-pre-wrap break-words rounded border border-gray-700 bg-gray-900 p-3 text-xs leading-relaxed text-gray-200;
}
</style>
