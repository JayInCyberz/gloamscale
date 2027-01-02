<template>
  <form :class="$style.form" data-test="sale-form" @submit.prevent="save">
    <label :class="$style.field" class="min-w-0 flex-1"
      >Item
      <input
        ref="first"
        v-model.trim="name"
        maxlength="80"
        :list="id"
        placeholder="Such as Sapphire Ring"
        class="w-full"
        style="min-width: 12rem"
        data-test="sale-name"
        @change="guess"
      />
    </label>
    <datalist :id="id">
      <option v-for="n in names" :key="n" :value="n" />
    </datalist>
    <label :class="$style.field"
      >Type
      <select v-model="kind" @change="picked = true">
        <option v-for="(says, k) in KIND" :key="k" :value="k">
          {{ says }}
        </option>
      </select>
    </label>
    <label :class="$style.field"
      >{{ sold ? "You got" : "Price" }}
      <span class="flex gap-1"
        ><input
          v-model.number="amount"
          type="number"
          min="0"
          step="any"
          class="tnum w-20 text-right"
          data-test="sale-amount"
        /><select v-model="currency" aria-label="Currency">
          <option v-for="c in coins" :key="c">{{ c }}</option>
        </select></span
      >
    </label>
    <label :class="$style.field"
      >{{ sold ? "Sold on" : "Listed on" }}
      <input v-model="date" type="date" :max="today" data-test="sale-date" />
    </label>
    <span class="flex gap-2">
      <button class="btn-main" :disabled="!ok" data-test="sale-save">
        {{ sale ? "Save" : "Add" }}
      </button>
      <button type="button" class="btn" @click="emit('done')">Cancel</button>
    </span>
    <p v-if="ex == null && amount" class="w-full text-red-400">
      There is no rate for {{ currency }} right now, so it can't be added up.
    </p>
  </form>
</template>

<script setup lang="ts">
// One line about a listing or a sale, typed in or put right
import { computed, onMounted, shallowRef } from "vue";
import { ITEM_BY_REF } from "@/assets/data";
import { usePoeninja } from "../background/Prices";
import { checked } from "./checked";
import { COINS } from "./own";
import { hash } from "./history";
import { Kind, KIND, kindOf } from "./learn";
import { guessKind, Sale, Typed, typeOf } from "./sales";
import { useSales } from "./use-sales";
import { useMoney } from "./useMoney";

const props = defineProps<{ sold?: boolean; sale?: Sale }>();
const emit = defineEmits<(e: "done") => void>();
const { write, correct } = useSales();
const { toEx } = useMoney();
const { listPriced, listExchange, dbVersion } = usePoeninja();

const id = `sale-${Math.random().toString(36).slice(2)}`;
const dayOf = (at: number) => {
  const d = new Date(at);
  const two = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
};
const today = dayOf(Date.now());
const was = props.sale
  ? props.sold
    ? props.sale.soldAt!
    : props.sale.at
  : Date.now();

const name = shallowRef(props.sale?.name ?? "");
const kind = shallowRef<Kind>(props.sale ? typeOf(props.sale) : "other");
/** you chose the type yourself */
const picked = shallowRef(props.sale != null);
const amount = shallowRef<number | "">(props.sale?.amount ?? "");
const currency = shallowRef(props.sale?.currency ?? "exalted");
const coins = computed(() => [...new Set<string>([...COINS, currency.value])]);
const date = shallowRef(dayOf(was));

const first = shallowRef<HTMLInputElement | null>(null);
onMounted(() => first.value?.focus());

/** the app has priced this one, so its sale can teach something */
const known = computed(() =>
  props.sale
    ? undefined
    : checked.value.find(
        (c) => c.name.toLowerCase() === name.value.toLowerCase(),
      ),
);
const names = computed(() => {
  const q = name.value.toLowerCase();
  if (q.length < 2) return [];
  const all = [
    ...checked.value.map((c) => c.name),
    ...(dbVersion.value
      ? [...listExchange(), ...listPriced()].map((p) => p.name)
      : []),
  ];
  return [...new Set(all)]
    .filter((n) => n.toLowerCase().includes(q))
    .slice(0, 12);
});
function guess() {
  if (picked.value) return;
  const unique = ITEM_BY_REF("UNIQUE", name.value)?.[0];
  const category =
    unique?.unique &&
    ITEM_BY_REF("ITEM", unique.unique.base)?.[0]?.craftable?.category;
  kind.value = known.value
    ? kindOf(known.value.item)
    : category
      ? kindOf({ category })
      : guessKind(name.value);
}

const ex = computed(() => {
  const n = Number(amount.value);
  const { sale } = props;
  // what it was worth back then stays, only the number changed
  if (sale && sale.currency === currency.value && sale.amount > 0)
    return (sale.ex * n) / sale.amount;
  return toEx(n, currency.value);
});
const ok = computed(
  () =>
    name.value && Number(amount.value) > 0 && ex.value != null && date.value,
);
function save() {
  if (!ok.value) return;
  if (!picked.value) guess();
  // the same day keeps its hour; another day counts from noon
  const at =
    date.value === dayOf(was) ? was : new Date(`${date.value}T12:00`).getTime();
  const t: Typed = {
    name: name.value,
    kind: kind.value,
    amount: Number(amount.value),
    currency: currency.value,
    ex: ex.value!,
    ...(props.sold ? { soldAt: at } : { at }),
  };
  if (props.sale) correct(props.sale.key, props.sale.soldAt, t);
  else {
    const c = known.value;
    write(t, {
      ...(c && !props.sold && { key: hash(c.key) }),
      ...(c && { mods: c.mods }),
      ...(c?.est && { est: c.est, thin: c.thin }),
    });
  }
  emit("done");
}
</script>

<style lang="postcss" module>
.form {
  @apply flex flex-wrap items-end gap-3 rounded border border-gray-700 p-3;
}
.field {
  @apply flex flex-col gap-1 text-gray-400;

  input,
  select {
    @apply rounded border border-gray-700 bg-gray-900 px-2 py-1 text-gray-100;
  }
  input[type="date"] {
    color-scheme: dark;
  }
}
</style>
