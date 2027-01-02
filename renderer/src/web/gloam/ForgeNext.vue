<template>
  <section v-if="forge" class="tnum mt-3 leading-snug" data-test="forge-next">
    <h3 class="text-gray-100">Runeforge it at the Verisium Anvil?</h3>
    <p class="text-gray-300">
      It keeps its mods and gets {{ forge.then[3] }} Runic Ward for
      {{ forge.amount }} {{ forge.metal
      }}{{ cost ? ` (about ${fmtEx(cost)})` : "" }}.
      {{
        forge.free
          ? "On this base it costs no armour, evasion or energy shield, so there is nothing to lose."
          : `Its base gives up some for that, before its mods: ${sayTrade(forge)}.`
      }}
      Ward only takes damage once your life is down to 1, and it comes back by
      itself. It can't be undone, and not done after a Vaal Orb.
    </p>
    <p v-if="gain === undefined" class="text-gray-400">
      {{ engine.error ? sayTrouble() : "Trying it on your build." }}
    </p>
    <p v-else-if="gain" data-test="forge-gain">
      <b :class="both(gain) > 0 ? 'text-green-400' : 'text-red-400'">{{
        sayGain(gain) || "No change"
      }}</b>
      <span class="text-gray-300">{{
        both(gain) > 0.005
          ? " for your build."
          : both(gain) < -0.005
            ? " for your build, so leave it as it is."
            : " for your build that the numbers can show."
      }}</span>
    </p>
  </section>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { ItemRarity, type ParsedItem } from "@/parser";
import { AppConfig } from "../Config";
import type { FitResult } from "./build";
import { forgeGain, forgeOf, sayTrade } from "./forge";
import { engine, sayTrouble } from "./full-damage";
import { both, sayGain } from "./gains";
import { useMoney } from "./useMoney";

const props = defineProps<{ item: ParsedItem; fit: FitResult }>();
const { itemEx, fmtEx } = useMoney();
const cfg = computed(() => AppConfig().gloam);
const forge = computed(() =>
  props.item.rarity === ItemRarity.Rare &&
  !props.item.isCorrupted &&
  !props.item.isMirrored &&
  !props.item.isSanctified
    ? forgeOf(props.item.info.refName)
    : null,
);
const cost = computed(() => {
  const ex = itemEx(forge.value!.metal);
  return ex ? ex * forge.value!.amount : null;
});
const gain = computed(() => {
  const worn = cfg.value.worn.find((w) => w.slot === props.fit.slot);
  return worn
    ? forgeGain(cfg.value, worn, props.item.rawText, props.item.info.refName)
    : null;
});
</script>
