<template>
  <form
    class="flex flex-wrap items-center gap-2 text-gray-400"
    data-test="stack-form"
    @submit.prevent="add"
  >
    <input
      v-model.number="count"
      type="number"
      min="1"
      step="1"
      class="tnum w-16 text-right"
      :class="$style.input"
      aria-label="How many"
      data-test="stack-count"
    />
    <input
      v-model.trim="name"
      :list="id"
      maxlength="80"
      placeholder="Such as Chaos Orb"
      class="min-w-0 flex-1"
      :class="$style.input"
      aria-label="What it is"
      data-test="stack-name"
    />
    <datalist :id="id">
      <option v-for="n in names" :key="n" :value="n" />
    </datalist>
    <span v-if="live" class="tnum">{{ fmtEx(live.ex) }} each</span>
    <label v-else class="flex items-center gap-1"
      ><input
        v-model.number="each"
        type="number"
        min="0"
        step="any"
        class="tnum w-20 text-right"
        :class="$style.input"
        aria-label="Worth in exalted, for one"
        data-test="stack-each"
      />
      ex each</label
    >
    <button
      class="btn"
      :disabled="!name || !(count > 0) || !(live || each)"
      data-test="stack-add"
    >
      Add
    </button>
  </form>
</template>

<script setup lang="ts">
// Loot or a stack in the stash, typed in. What poe.ninja knows is priced by it.
import { computed, shallowRef } from "vue";
import { usePoeninja } from "../background/Prices";
import type { Row } from "./ledger";
import { useMoney } from "./useMoney";

const emit = defineEmits<(e: "add", row: Row) => void>();
const id = `stack-${Math.random().toString(36).slice(2)}`;
const { listExchange, dbVersion } = usePoeninja();
const { fmtEx, itemEx } = useMoney();
const count = shallowRef(1);
const name = shallowRef("");
const each = shallowRef<number | "">("");

const all = computed(() =>
  (dbVersion.value ? listExchange() : []).map((r) => r.name),
);
const names = computed(() => {
  const q = name.value.toLowerCase();
  return q.length < 2
    ? []
    : all.value.filter((n) => n.toLowerCase().includes(q)).slice(0, 12);
});
const live = computed(() => {
  const q = name.value.toLowerCase();
  const hit = all.value.find((n) => n.toLowerCase() === q);
  const ex = hit && (hit === "Exalted Orb" ? 1 : itemEx(hit));
  return hit && ex ? { name: hit, ex } : null;
});
function add() {
  const at = Date.now();
  emit("add", {
    key: live.value?.name ?? `typed-${at.toString(36)}`,
    name: live.value?.name ?? name.value,
    count: count.value,
    ex: live.value?.ex ?? (Number(each.value) || null),
    at,
    ...(live.value && { live: true as const, art: live.value.name }),
  });
  name.value = "";
  each.value = "";
  count.value = 1;
}
</script>

<style lang="postcss" module>
.input {
  @apply rounded border border-gray-700 bg-gray-900 px-2 py-0.5 text-gray-100;
}
</style>
