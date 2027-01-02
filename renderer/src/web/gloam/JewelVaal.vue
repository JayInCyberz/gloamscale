<template>
  <section
    v-if="!item.isMirrored && !item.isSanctified"
    class="tnum mt-3 leading-snug"
    data-test="jewel-vaal"
  >
    <template v-if="item.isCorrupted && item.rarity === ItemRarity.Rare">
      <h3 class="text-gray-100">It is corrupted, and this still works on it</h3>
      <p v-if="yugul.left" class="text-gray-400">
        {{ engine.error ? sayTrouble() : "Trying it on your build." }}
      </p>
      <p v-else-if="!yugul.rows.length" class="text-gray-300">
        {{ YUGUL }} raises an enchantment from a Vaal Orb on a rare jewel, and
        this one has none it can raise.
      </p>
      <p
        v-for="r in yugul.left ? [] : yugul.rows"
        :key="r.line"
        class="text-gray-300"
        data-test="yugul-row"
      >
        <b class="text-gray-100">{{ YUGUL }}</b>{{ orb }}: {{ r.line }} becomes
        {{ r.to }}, and one of {{ r.of }} mods goes.
        <span :class="r.mean > 0 ? 'text-green-400' : 'text-red-400'"
          >{{ percent(r.mean) }} on average</span
        >, damage and survival added up.
        {{
          r.better === 1
            ? "Better whichever mod goes."
            : `Better ${roughly(r.better)} times.`
        }}
        <template v-if="r.worst.sum < -0.005"
          >At worst it takes {{ r.worst.mod }}:
          {{ percent(r.worst.sum) }}.</template
        >
      </p>
    </template>
    <template v-else-if="!item.isCorrupted">
      <button
        class="flex items-baseline gap-2 text-left"
        :aria-expanded="open"
        data-test="jewel-vaal-open"
        @click="open = !open"
      >
        <i
          class="fas fa-chevron-right text-xs text-gray-500"
          :class="{ 'rotate-90': open }"
        />
        <b class="text-gray-100">A Vaal Orb on it?</b>
        <span class="text-gray-400">Only when everything else is done</span>
      </button>
      <div v-if="open" class="mt-1 flex flex-col gap-2 text-gray-300">
        <p>
          It can't be undone, and ordinary orbs don't work on the jewel after
          that. One of these happens, and the game doesn't say how often:
        </p>
        <ul class="list-disc pl-5">
          <li>Nothing.</li>
          <li>One to three of its mods turn into others at random.</li>
          <li>
            It gets or loses a mod. One more can go past the usual limit, so
            that is the good one on a full jewel.
          </li>
          <li>It gets one of these enchantments.</li>
        </ul>
        <p v-if="vaal.left" class="text-gray-400">
          {{ engine.error ? sayTrouble() : "Trying them on your build." }}
        </p>
        <table v-else-if="vaal.rows.length" class="w-full">
          <tr
            v-for="r in vaal.rows"
            :key="r.line"
            class="border-t border-gray-700"
            data-test="jewel-vaal-row"
          >
            <td class="py-1 pr-3 text-gray-100">
              {{ r.line }}
              <span class="block text-gray-400"
                >then up to {{ r.to }}: {{ sayGain(r.then) }}</span
              >
            </td>
            <td
              class="whitespace-nowrap py-1 text-right align-top text-green-400"
            >
              {{ sayGain(r.gain) }}
            </td>
          </tr>
        </table>
        <p>Or one of these, which no number shows: {{ IMMUNE.join("; ") }}.</p>
        <p class="text-gray-400">
          {{ YUGUL }}{{ orb }} raises an attribute or resistance enchantment of
          a rare jewel once and takes out a random mod for it.
        </p>
      </div>
    </template>
  </section>
</template>

<script setup lang="ts">
import { computed, shallowRef, watch } from "vue";
import { ItemRarity, type ParsedItem } from "@/parser";
import { AppConfig } from "../Config";
import { roughly } from "./craft";
import { engine, sayTrouble } from "./full-damage";
import { sayGain } from "./gains";
import { IMMUNE, rankJewelVaal, tryYugul, YUGUL } from "./jewel-vaal";
import { useMoney } from "./useMoney";

const props = defineProps<{ item: ParsedItem }>();
const { itemEx, fmtEx } = useMoney();
const cfg = computed(() => AppConfig().gloam);
const open = shallowRef(false);
watch(
  () => props.item.rawText,
  () => (open.value = false),
);
const orb = computed(() => {
  const ex = itemEx(YUGUL);
  return ex ? ` (${fmtEx(ex)})` : "";
});
const vaal = computed(() =>
  open.value ? rankJewelVaal(cfg.value) : { rows: [], left: 0 },
);
const yugul = computed(() =>
  props.item.isCorrupted
    ? tryYugul(cfg.value, props.item)
    : { rows: [], left: 0 },
);
const percent = (n: number) =>
  `${n < 0 ? "−" : "+"}${Math.abs(Math.round(n * 1000) / 10)}%`;
</script>
