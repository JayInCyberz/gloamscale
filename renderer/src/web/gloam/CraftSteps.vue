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
      <span class="flex shrink-0 gap-1">
        <item-art :named="s.use" :size="1.5" quiet />
        <item-art v-if="s.omen" :named="s.omen" :size="1.5" quiet />
      </span>
      <span class="min-w-0 flex-1 text-gray-100"
        >{{ s.use
        }}<span v-if="s.omen" class="text-ember-400"> with {{ s.omen }}</span
        ><span v-if="s.upTo > 1" class="text-gray-400">
          up to {{ s.upTo }}, one at a time</span
        >
        <span
          v-if="roomy && route"
          class="block text-gray-400"
          data-test="branch"
        >
          <span v-if="landsAt(i)" class="block">
            <span class="text-green-400">Lands</span>
            {{ roughly(route.branches[i].lands) }}: {{ done }}
          </span>
          <span v-if="route.branches[i].lands < 0.99" class="block">
            <span class="text-ember-400">{{
              landsAt(i) ? "Misses" : "Then"
            }}</span>: {{ onMiss(route, i, fmtEx) }}
          </span>
        </span></span
      >
      <span class="whitespace-nowrap text-gray-400">{{ each(s) }}</span>
    </li>
  </ol>
  <why-box v-if="roomy" title="Why these steps, and how to do them">
    <p v-for="(s, i) in steps" :key="i">
      <b class="text-gray-100">{{ s.use }}</b>. {{ stepDoes(s) }}
    </p>
    <p v-for="(s, i) in next" :key="`next-${i}`">
      <b class="text-gray-100">{{ s.use }}</b>, if the steps above miss.
      {{ stepDoes(s) }}
    </p>
    <p v-if="[...steps, ...next].some((s) => s.omen)">
      Right-click an omen in your bag to switch it on, then use the orb. It is
      used up by that one orb. Hover the omen first and check that it names the
      orb you are about to use.
    </p>
    <p v-if="plan && route?.plain">
      {{ omenLine(plan, route.plain, fmtEx) }}
    </p>
    <p><slot /></p>
  </why-box>
</template>

<script setup lang="ts">
import ItemArt from "@/web/ui/ItemArt.vue";
import { computed } from "vue";
import type { Step } from "./bench";
import { CraftPlan, omenLine, onMiss, roughly, Route, stepDoes } from "./craft";
import { useMoney } from "./useMoney";
import WhyBox from "./WhyBox.vue";

/** What to use, in order, and what each costs */
const props = defineProps<{
  steps: Step[];
  roomy?: boolean;
  /** what to do after each step */
  route?: Route | null;
  plan?: CraftPlan;
}>();
/** what to try after a miss that isn't explained yet */
const next = computed(() =>
  (props.route?.after?.plan.steps ?? []).filter(
    (s) => !props.steps.some((o) => o.use === s.use && o.omen === s.omen),
  ),
);
const landsAt = (i: number) => {
  const b = props.route!.branches[i];
  return !b.early && b.lands >= 0.01;
};
const done = computed(
  () =>
    ({ sell: "Stop and list it.", own: "Stop there." })[
      props.route?.kind as string
    ] ?? "Stop and wear it.",
);

const { fmtEx, itemEx } = useMoney();
const priceOf = (name: string) =>
  name === "Exalted Orb" ? 1 : (itemEx(name) ?? 0);
function each(s: Step) {
  const ex = priceOf(s.use) + (s.omen ? priceOf(s.omen) : 0);
  return ex ? `${fmtEx(ex)}${s.upTo > 1 ? " each" : ""}` : "";
}
</script>
