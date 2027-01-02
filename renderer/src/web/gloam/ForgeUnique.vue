<template>
  <section
    v-if="rows.length"
    class="tnum leading-snug"
    data-test="forge-unique"
  >
    <h2>Remake it at the Verisium Anvil?</h2>
    <p class="text-gray-300">
      {{ item.info.name }} keeps its own mods and gets a new base{{
        rows.length > 1 ? `, one of these ${rows.length}` : ""
      }}. The numbers are the base's, before mods and quality. It can't be
      undone, and not done after a Vaal Orb, so look at the anvil's preview
      first.
    </p>
    <ul class="mt-1 space-y-1">
      <li v-for="r in rows" :key="r.form.id">
        <span class="text-gray-100">{{ sayForm(r.form) }}</span>
        <div class="text-gray-400">
          {{ sayCosts(r.form)
          }}{{ r.ex == null ? "" : `: about ${fmtEx(r.ex)}` }}
        </div>
        <div v-if="r.gain === undefined" class="text-gray-400">
          {{ engine.error ? sayTrouble() : "Trying it on your build." }}
        </div>
        <div v-else-if="r.gain" data-test="forge-unique-gain">
          <b
            :class="both(r.gain) < -0.0005 ? 'text-red-400' : 'text-green-400'"
            >{{ sayGain(r.gain) || "No change" }}</b
          >
          for your build, next to how it is now.
        </div>
      </li>
    </ul>
  </section>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { ItemRarity, type ParsedItem } from "@/parser";
import { AppConfig } from "../Config";
import type { FitResult } from "./build";
import {
  baseIn,
  costOf,
  forgedUnique,
  sayCosts,
  sayForm,
  uniqueForges,
} from "./forge";
import { engine, sayTrouble } from "./full-damage";
import { both, sayGain, type Gain } from "./gains";
import { weigher } from "./sacrifice";
import { useMoney } from "./useMoney";

const props = defineProps<{ item: ParsedItem; fit: FitResult }>();
const { itemEx, fmtEx } = useMoney();
const cfg = computed(() => AppConfig().gloam);
const rows = computed(() => {
  const { item } = props;
  if (
    item.rarity !== ItemRarity.Unique ||
    item.isCorrupted ||
    item.isMirrored ||
    item.isUnidentified
  )
    return [];
  const text = item.rawText;
  const base = baseIn(text);
  const worn = cfg.value.worn.find((w) => w.slot === props.fit.slot);
  const weigh =
    worn && cfg.value.character?.code ? weigher(cfg.value, worn, text) : null;
  return uniqueForges(item.info.refName, base).map((form) => ({
    form,
    ex: costOf(form, itemEx),
    gain: (weigh ? weigh(forgedUnique(text, base, form)) : null) as
      Gain | null | undefined,
  }));
});
</script>
