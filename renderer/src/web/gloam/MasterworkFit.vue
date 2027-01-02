<template>
  <section v-if="held || cheaper" class="tnum" data-test="masterwork">
    <template v-if="held">
      <h2>On your runes</h2>
      <p class="text-gray-300">
        It lifts a rune that is in a piece already by one size: Lesser, plain,
        Greater, Perfect. On a Greater one it makes a Perfect one, which costs
        several times as much ready made. Not on named runes, soul cores or
        idols.
      </p>
      <template v-if="cfg.character?.code">
        <p v-if="found.left" class="text-gray-400">
          {{ engine.error ? sayTrouble() : "Trying it on what you wear." }}
        </p>
        <p v-else-if="!found.rows.length" class="mt-1 text-gray-300">
          You wear no rune it can lift.
        </p>
        <table v-else class="mt-1 w-full">
          <tr
            v-for="r in found.rows.slice(0, 8)"
            :key="r.slot + r.rune"
            data-test="lift-row"
          >
            <td class="py-0.5 pr-3 align-top">
              <span class="text-gray-100">{{ r.slot }}</span>
              <span class="block text-gray-400"
                >{{ r.rune }} becomes {{ r.to }}: {{ r.does }}</span
              >
            </td>
            <td
              class="whitespace-nowrap py-0.5 text-right align-top"
              :class="both(r.gain) > 0 ? 'text-green-400' : 'text-gray-400'"
            >
              {{ sayGain(r.gain) || "no change" }}
            </td>
          </tr>
        </table>
      </template>
    </template>
    <p v-else class="text-gray-100" data-test="rune-cheaper">
      Cheaper by {{ Math.round((1 - cheaper!.ex / ready!) * 100) }}%: put in a
      {{ cheaper!.buy![0] }}, then
      {{ cheaper!.buy![1].replace(/^Master/, "a Master") }} on it. That is about
      {{ fmtEx(cheaper!.ex) }} instead of {{ fmtEx(ready!) }}.
    </p>
  </section>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { AppConfig } from "../Config";
import { engine, sayTrouble } from "./full-damage";
import { both, sayGain } from "./gains";
import { MASTER, wayTo } from "./masterwork";
import { rankLifts } from "./rune-swaps";
import { useMoney } from "./useMoney";

const props = defineProps<{ name: string }>();
const { itemEx, fmtEx } = useMoney();
const cfg = computed(() => AppConfig().gloam);
const held = computed(() => props.name === MASTER);
const found = computed(() =>
  held.value ? rankLifts(cfg.value) : { rows: [], left: 0 },
);
const ready = computed(() => itemEx(props.name));
const cheaper = computed(() => {
  const way = /Rune$/.test(props.name) ? wayTo(props.name, itemEx) : null;
  return ready.value && way?.buy && way.ex < ready.value * 0.9 ? way : null;
});
</script>
