<template>
  <section v-if="rows.length && known" data-test="jewel-lines">
    <h2>What each mod does for you</h2>
    <p v-if="code && engine.error && left" class="text-gray-400">
      {{ sayTrouble() }}
    </p>
    <p v-else-if="left" class="text-gray-400">Trying them on your build.</p>
    <table v-else class="tnum w-full">
      <tr v-for="r in rows" :key="r.line">
        <td class="py-1 pr-3 text-gray-100">{{ r.line }}</td>
        <td
          class="py-1 text-right"
          :class="r.does ? 'text-green-400' : 'text-gray-400'"
        >
          {{
            r.does
              ? sayGain(r.gain!)
              : code
                ? "nothing the numbers show"
                : "no number without your build's code"
          }}
        </td>
      </tr>
    </table>
    <p v-if="!left && !code && rows.some((r) => !r.does)" class="text-gray-400">
      A mod such as increased damage adds to all the others you have, and those
      aren't on your panel.
    </p>
  </section>
</template>

<script setup lang="ts">
import { computed } from "vue";
import type { ParsedItem } from "@/parser";
import { AppConfig } from "../Config";
import { engine, sayTrouble } from "./full-damage";
import { both, sayGain } from "./gains";
import { linesOf, linesWorth, SEEN } from "./line-gains";

const props = defineProps<{ item: ParsedItem }>();
const cfg = computed(() => AppConfig().gloam);
const code = computed(() => Boolean(cfg.value.character?.code));
/** without a code it goes by your weapon and your resistances */
const known = computed(() => code.value || cfg.value.worn.length > 0);
const rows = computed(() =>
  linesOf(props.item.rawText).map((line) => {
    const gain = linesWorth(cfg.value, [line]);
    return { line, gain, does: gain != null && Math.abs(both(gain)) > SEEN };
  }),
);
const left = computed(() => rows.value.some((r) => r.gain === undefined));
</script>
