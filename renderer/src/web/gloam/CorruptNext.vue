<template>
  <section v-if="show" class="tnum mt-2 leading-snug" data-test="corrupt-next">
    <h3 v-if="!name" class="text-gray-100">
      It is corrupted, and these still work on it
    </h3>
    <h2 v-else>On corrupted pieces</h2>
    <p v-if="name === ARCHITECT" class="text-gray-300">
      {{ cap(ARCHITECT_SAYS) }}
    </p>
    <template v-else>
      <p v-if="name" class="text-gray-300">
        It raises the enchantment a Vaal Orb put on a rare
        {{ KINDS[name] }}, and takes out one of its mods at random. Each
        enchantment can be raised once.
      </p>
      <p v-if="left" class="text-gray-400">
        {{ engine.error ? sayTrouble() : "Trying it on your build." }}
      </p>
      <p v-else-if="!found.length" class="mt-1 text-gray-300">
        {{
          name
            ? "No corrupted rare you wear has an enchantment it can raise."
            : `${orb} finds no enchantment here that it can raise.`
        }}
      </p>
      <ul v-else class="flex flex-col gap-1">
        <li
          v-for="f in found"
          :key="f.slot + f.raw"
          class="text-gray-300"
          data-test="sacrifice-row"
        >
          <b class="text-gray-100">{{ name ? f.slot : orb }}</b><template
            v-if="!name && price"
          >
            ({{ price }})</template
          >: {{ f.line }} becomes {{ f.to }}, and one of {{ f.of }} mods goes.
          <span :class="both(f.gain) > 0 ? 'text-green-400' : 'text-gray-400'"
            >{{ sayGain(f.gain) || "No change" }} on average</span
          >, better
          {{
            f.better === 1 ? "whichever goes" : `${roughly(f.better)} times`
          }}.
          <template v-if="both(f.worst.gain) < -0.01"
            >At worst it takes {{ f.worst.mod }}:
            {{ sayGain(f.worst.gain) }}.</template
          >
        </li>
      </ul>
      <template v-if="!name">
        <p class="mt-1 text-gray-300">
          <b class="text-gray-100">{{ ARCHITECT }}</b>{{
            inBrackets(ARCHITECT)
          }}: {{ ARCHITECT_SAYS }}
        </p>
        <p v-if="isJewellery(item!.category)" class="mt-1 text-gray-300">
          <b class="text-gray-100">{{ SIPHONER }}</b>{{ inBrackets(SIPHONER) }}:
          after enough kills it takes out a random mod and raises the numbers of
          the others. No source says how many kills, or by how much.
        </p>
      </template>
    </template>
  </section>
</template>

<script setup lang="ts">
// What can still be done to a corrupted rare: for one you copied (`item`), or for
// an orb you hold (`name`), on the corrupted pieces you wear
import { computed, shallowRef, watch } from "vue";
import { ItemRarity, type ParsedItem } from "@/parser";
import { AppConfig } from "../Config";
import type { FitResult } from "./build";
import { roughly } from "./craft";
import { cap } from "./deaths";
import { engine, sayTrouble } from "./full-damage";
import { both, sayGain } from "./gains";
import { wornText } from "./open-item";
import {
  ARCHITECT,
  isJewellery,
  sacrificeFor,
  SACRIFICES,
  SIPHONER,
  trySacrifice,
} from "./sacrifice";
import { useMoney } from "./useMoney";

const ARCHITECT_SAYS =
  "half of the time it adds a second enchantment of another kind, and half of the time the piece is destroyed. Players counted 91 of 199 that lived. Only on one you can spare.";
const KINDS: Record<string, string> = {
  [SACRIFICES[0]]: "ring, amulet or belt",
  [SACRIFICES[1]]: "piece of armour, shield or focus",
  [SACRIFICES[2]]: "weapon or quiver",
};
const props = defineProps<{
  item?: ParsedItem;
  fit?: FitResult;
  name?: string;
}>();
const { itemEx, fmtEx } = useMoney();
const cfg = computed(() => AppConfig().gloam);
const show = computed(() =>
  props.item
    ? props.item.isCorrupted &&
      props.item.rarity === ItemRarity.Rare &&
      Boolean(props.fit?.slot)
    : props.name === ARCHITECT || (props.name ?? "") in KINDS,
);
const orb = computed(() => sacrificeFor(props.item?.category));
const inBrackets = (what: string) => {
  const ex = itemEx(what);
  return ex ? ` (${fmtEx(ex)})` : "";
};
const price = computed(() => {
  const ex = itemEx(orb.value);
  return ex ? fmtEx(ex) : "";
});
/** the pieces you wear that the orb in your hand works on */
const mine = shallowRef<Array<{ slot: string; text: string }>>([]);
watch(
  () => [props.name, cfg.value.worn] as const,
  async ([name, worn]) => {
    mine.value = [];
    if (!name || !(name in KINDS)) return;
    const on = worn.filter(
      (w) =>
        w.corrupted &&
        w.rarity === "Rare" &&
        sacrificeFor(w.category as never) === name,
    );
    const got = await Promise.all(
      on.map(async ({ slot }) => ({
        slot,
        text: (await wornText(cfg.value, slot).catch(() => null)) ?? "",
      })),
    );
    if (name === props.name) mine.value = got.filter((g) => g.text);
  },
  { immediate: true },
);
const tried = computed(() => {
  if (!show.value) return [];
  const on =
    props.item && props.fit?.slot
      ? [{ slot: props.fit.slot, text: props.item.rawText }]
      : mine.value;
  return on.flatMap(({ slot, text }) => {
    const worn = cfg.value.worn.find((w) => w.slot === slot);
    return worn ? [{ slot, ...trySacrifice(cfg.value, worn, text) }] : [];
  });
});
const left = computed(() => tried.value.reduce((a, t) => a + t.left, 0));
const found = computed(() =>
  tried.value.flatMap(({ slot, rows }) => rows.map((r) => ({ ...r, slot }))),
);
</script>
