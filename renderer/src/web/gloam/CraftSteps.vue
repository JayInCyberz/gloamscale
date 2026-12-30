<template>
  <ol
    class="tnum mt-2 rounded bg-gray-800 px-2 py-1"
    style="max-width: 44rem"
    data-test="steps"
  >
    <li
      v-for="(s, i) in steps"
      :key="i"
      class="flex gap-2 leading-snug"
      :class="{ 'py-0.5': roomy }"
    >
      <span class="w-3 text-gray-500">{{ i + 1 }}</span>
      <span class="min-w-0 flex-1 text-gray-100"
        >{{ s.use
        }}<span v-if="s.omen" class="text-ember-400"> with {{ s.omen }}</span
        ><span v-if="s.upTo > 1" class="text-gray-400">
          up to {{ s.upTo }}, one at a time</span
        ></span
      >
      <span class="whitespace-nowrap text-gray-400">{{ each(s) }}</span>
    </li>
  </ol>
  <why-box v-if="roomy" title="Why these steps, and how to do them">
    <p v-for="(s, i) in steps" :key="i">
      <b class="text-gray-100">{{ s.use }}</b>. {{ stepDoes(s) }}
    </p>
    <p v-if="steps.some((s) => s.omen)">
      Right-click an omen in your bag to switch it on, then use the orb. It is
      used up by that one orb. Hover the omen first and check that it names the
      orb you are about to use.
    </p>
    <p><slot /></p>
  </why-box>
</template>

<script setup lang="ts">
import type { Step } from "./bench";
import { stepDoes } from "./craft";
import { useMoney } from "./useMoney";
import WhyBox from "./WhyBox.vue";

/** What to use, in order, and what each costs */
defineProps<{ steps: Step[]; roomy?: boolean }>();

const { fmtEx, itemEx } = useMoney();
const priceOf = (name: string) =>
  name === "Exalted Orb" ? 1 : (itemEx(name) ?? 0);
function each(s: Step) {
  const ex = priceOf(s.use) + (s.omen ? priceOf(s.omen) : 0);
  return ex ? `${fmtEx(ex)}${s.upTo > 1 ? " each" : ""}` : "";
}
</script>
