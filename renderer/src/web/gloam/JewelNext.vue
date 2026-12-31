<template>
  <div class="tnum" data-test="jewel-next">
    <p v-if="item.rarity === ItemRarity.Normal" class="text-gray-300">
      Roll it yourself or sell it white: Gems and jewels, under Character,
      Build, says which rolls help you and what that costs.
    </p>
    <p v-else-if="!next" class="text-gray-400">
      It is full, so there is nothing to add.
    </p>
    <template v-else>
      <p class="text-gray-100">
        {{ an }} {{ next.orb }}{{ cost ? ` (${fmtEx(cost)})` : "" }}
        {{
          next.orb === "Regal Orb"
            ? "makes it rare and adds a third mod"
            : "adds one more mod"
        }}. It takes nothing away.
      </p>
      <template v-if="cfg.character?.code">
        <button
          v-if="!trying"
          class="btn mt-2"
          data-test="jewel-next-try"
          @click="trying = true"
        >
          What would that do for my build?
        </button>
        <p v-else-if="engine.error && found.left" class="mt-1 text-gray-400">
          {{ sayTrouble() }}
        </p>
        <p v-else-if="found.left" class="mt-1 text-gray-400">
          Trying every roll on your build, {{ found.left }} to go.
        </p>
        <p v-else-if="brings && !brings.best" class="mt-1 text-gray-300">
          None of the {{ brings.of }} rolls it can still get adds damage or
          survival to your build, so leave it as it is.
        </p>
        <p v-else-if="brings" class="mt-1 text-gray-300">
          {{ brings.good }} of the {{ brings.of }} rolls it can get help you,
          and on average it adds
          <b class="text-gray-100">{{ percent(brings.mean) }}</b>, damage and
          survival added up.<template v-if="brings.best">
            The best one: {{ brings.best.line }},
            {{ sayGain(brings.best.gain) }}.
          </template>
          The game doesn't say how often each roll comes up, so this counts them
          as equally likely.
        </p>
      </template>
    </template>
  </div>
</template>

<script lang="ts">
import { shallowRef } from "vue";
/** asked for once: the answers are kept, so the next jewel is quick */
const trying = shallowRef(false);
</script>
<script setup lang="ts">
import { computed } from "vue";
import { ItemRarity, type ParsedItem } from "@/parser";
import { AppConfig } from "../Config";
import { engine, sayTrouble } from "./full-damage";
import { sayGain } from "./gains";
import { rankJewels } from "./jewel-gains";
import { nextOrb, orbBrings } from "./jewel-odds";
import type { JewelBase } from "./jewel-wish";
import { spots } from "./sheet";
import { useMoney } from "./useMoney";

const props = defineProps<{ item: ParsedItem }>();
const { itemEx, fmtEx } = useMoney();
const cfg = computed(() => AppConfig().gloam);
const next = computed(() => {
  const room = spots(props.item);
  return room && nextOrb(props.item.rarity === ItemRarity.Magic, room);
});
const an = computed(() => (/^[AEIOU]/.test(next.value!.orb) ? "An" : "A"));
const cost = computed(() => itemEx(next.value!.orb));
const found = computed(() =>
  trying.value ? rankJewels(cfg.value) : { rows: [], left: 1 },
);
const brings = computed(() =>
  found.value.left
    ? null
    : orbBrings(
        found.value.rows,
        props.item.info.refName as JewelBase,
        next.value!.sides,
        props.item.newMods.flatMap((m) => m.stats.map((s) => s.stat.ref)),
      ),
);
const percent = (n: number) => `${Math.round(n * 1000) / 10}%`;
</script>
