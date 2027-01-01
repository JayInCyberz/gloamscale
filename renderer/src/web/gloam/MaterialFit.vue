<template>
  <section v-if="material" data-test="material-fit">
    <h2>On what you wear</h2>
    <p v-if="!material.yours.length" class="text-gray-300">
      {{
        cfg.worn.length
          ? "It works on nothing you wear."
          : "Read your gear in to see what it does for you."
      }}
    </p>
    <table v-else class="tnum w-full">
      <tbody v-for="y in material.yours" :key="y.kind">
        <tr v-for="(m, i) in y.mods" :key="m.join()">
          <td class="w-24 py-0.5 pr-3 align-top text-gray-400">
            {{ i ? "" : y.kind }}
          </td>
          <td class="py-0.5 pr-3 text-gray-200">{{ m.join(", ") }}</td>
          <td class="whitespace-nowrap py-0.5 text-right text-green-400">
            {{ gains.get(y.kind + m.join()) }}
          </td>
        </tr>
        <tr v-for="s in swaps.get(y.kind)" :key="s.slot">
          <td />
          <td class="pb-1 text-gray-400" colspan="2">
            {{ s.slot }}: {{ sayOdds(s) }}
          </td>
        </tr>
        <tr v-if="y.stop">
          <td />
          <td class="pb-1 text-gray-400" colspan="2">
            Not on the one you wear: it is {{ y.stop }}.
          </td>
        </tr>
      </tbody>
    </table>
    <p class="mt-1 text-gray-400">
      {{ HOW[material.type] }}
      <template v-if="gains.size">
        The gain is that of one more mod; what makes way for it is not taken
        off.</template
      >
      <template v-if="material.rest.length">
        Also works on {{ material.rest.join(", ").toLowerCase() }}.</template
      >
    </p>
  </section>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { AppConfig } from "../Config";
import { sayGain } from "./gains";
import { linesWorth, SEEN } from "./line-gains";
import { materialOf, ofThePiece } from "./material";
import { kindOf, roughly } from "./craft";
import { type Swapped, swapOn } from "./one-more";
import { useCraft } from "./use-craft";

const HOW = {
  vial: "On a rare item it takes the place of a suffix you choose, and the Reforging Bench turns it into one of these at random. Once per item, and it can't be undone.",
  essence:
    "It turns a magic item into a rare one with this mod on it, so it is for a new piece and not for the one you wear.",
  swap: "On a rare item it takes out a random mod and puts this one on, every time. An Omen of Sinistral Crystallisation makes it take a prefix, a Dextral one a suffix.",
};

const props = defineProps<{ name: string }>();
const { ready } = useCraft();
const cfg = computed(() => AppConfig().gloam);
const material = computed(() =>
  ready.value ? materialOf(props.name, cfg.value.worn) : null,
);
/** what it does to the rares you wear, by kind */
const swaps = computed(() => {
  const out = new Map<string, Swapped[]>();
  if (material.value?.type !== "swap") return out;
  for (const w of cfg.value.worn) {
    const s = swapOn(w, cfg.value, props.name);
    const kind = s && kindOf(w.base!);
    if (kind) out.set(kind, [...(out.get(kind) ?? []), s]);
  }
  return out;
});
function sayOdds(s: Swapped) {
  const one = `one of its ${s.of} mods goes`;
  if (s.chance == null) return `${one}. Look if you can spare any of them.`;
  const lose = s.risks.slice(0, 2).join(" or ");
  if (!s.chance) return `${one}, and you would miss any of them.`;
  return `${one}, and it comes out better ${roughly(s.chance)} times.${lose ? ` Not if it takes ${lose}.` : ""}`;
}
const gains = computed(() => {
  const out = new Map<string, string>();
  for (const { kind, mods } of material.value?.yours ?? [])
    for (const m of mods) {
      if (ofThePiece(kind, m)) continue;
      const g = linesWorth(cfg.value, m);
      if (g && ((g.damage ?? 0) > SEEN || (g.survival ?? 0) > SEEN))
        out.set(kind + m.join(), sayGain(g));
    }
  return out;
});
</script>
