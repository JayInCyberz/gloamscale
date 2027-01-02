<template>
  <section v-if="gems.length || opens.length" data-test="gem-orb-fit">
    <h2>On your skill gems</h2>
    <table v-if="gems.length" class="tnum w-full">
      <tr v-for="r in gems" :key="r.name" data-test="gem-orb-row">
        <td class="py-0.5 pr-3 align-top">
          <span class="text-gray-100">{{ r.name }}</span>
          <span class="block text-gray-400">{{ r.adds.join(", ") }}</span>
        </td>
        <td class="whitespace-nowrap py-0.5 text-right align-top">
          <span v-if="sayWorth(r)" class="block text-green-400">{{
            sayWorth(r)
          }}</span>
          <span class="text-gray-400">{{ r.prisms }} to 20%</span>
        </td>
      </tr>
    </table>
    <template v-else>
      <p class="text-gray-100">
        It opens socket {{ sockets }} on {{ listed(opens) }}.
      </p>
      <p v-if="next.left" class="text-gray-400">
        Trying what would go in there.
      </p>
      <p v-else-if="next.best" class="text-gray-300">
        Best for {{ next.best.skill }}: {{ next.best.name }},
        <span class="tnum text-green-400">{{ sayGain(next.best.gain) }}</span>.
        {{ textOf(next.best.name) }}
      </p>
    </template>
    <p class="mt-1 text-gray-400">
      {{
        gems.length
          ? "What each gains on top at 20% quality. Gems and jewels has all of yours."
          : "It goes by the supports you have. If a skill has an empty socket already, fill that first."
      }}
    </p>
  </section>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { AppConfig } from "../Config";
import { type GemQuality, PRISM, rankQuality } from "./gem-quality";
import { sayGain, signed } from "./gains";
import { ORB, textOf } from "./gems";
import { mySkills } from "./style";
import { listed } from "./suggest";
import { nextSupport } from "./support-next";
import { useMoney } from "./useMoney";

const props = defineProps<{ name: string }>();
const FEW = 4;
const { itemEx } = useMoney();
const cfg = computed(() => AppConfig().gloam);
const gems = computed(() =>
  props.name === PRISM ? rankQuality(cfg.value, itemEx).rows.slice(0, FEW) : [],
);
/** "Greater Jeweller's Orb" is for a gem with three */
const has = computed(() =>
  Number(Object.keys(ORB).find((n) => ORB[Number(n)] === props.name) ?? 0),
);
const sockets = computed(() => has.value + 1);
const opens = computed(() =>
  has.value
    ? [
        ...new Set(
          mySkills(cfg.value)
            .filter((s) => s.supports.length === has.value)
            .map((s) => s.name),
        ),
      ]
    : [],
);
const next = computed(() => {
  if (!opens.value.length) return { left: 0 };
  // whatever it costs: the orb is yours already
  const found = nextSupport(cfg.value, (n) => itemEx(n) ?? 0, Infinity);
  return found.best?.orb === props.name || found.left ? found : { left: 0 };
});
const SEEN = 0.0005;
const sayWorth = (r: GemQuality) =>
  r.main && Math.abs(r.main) >= SEEN
    ? `${signed(r.main)} damage`
    : r.spirit
      ? `frees ${r.spirit} Spirit`
      : r.own && Math.abs(r.own) >= SEEN
        ? `${signed(r.own)} to its own damage`
        : "";
</script>
