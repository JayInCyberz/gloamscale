<template>
  <div v-if="fuels" class="mt-3 max-w-xl" data-test="eclipse-fuel">
    <p class="text-gray-100">What brings Eclipse back</p>
    <p>
      It takes 100 Glory, and none comes in while it runs.
      <template v-if="now.alone == null"
        >Nothing of yours fills it by itself.</template
      >
      <template v-else
        >Yours fills in about {{ secs(now.alone) }} by itself{{
          now.pressed! < now.alone - 0.3
            ? `, and in ${secs(now.pressed!)} with ${presses} pressed once, which is what the list goes by`
            : ""
        }}. Kills and Remnants come on top.</template
      >
    </p>
    <ul class="mt-1 flex flex-col gap-1">
      <li v-for="f in have" :key="f.id" class="flex gap-2">
        <i class="fas fa-check mt-1 text-xs text-green-400" />
        <span
          >{{ f.name }} <span class="text-gray-400">{{ f.gives }}</span></span
        >
      </li>
      <li v-for="f in steps" :key="f.id" class="flex gap-2" :data-fuel="f.id">
        <span class="w-3 shrink-0 text-center text-gray-500">–</span>
        <span class="flex-1">
          {{ f.name }} <span class="text-gray-400">{{ f.gives }}</span>
        </span>
        <span class="tnum shrink-0 text-right">
          <span v-if="saves(f)" class="block text-green-400"
            >then {{ saves(f) }}</span
          >
          <span v-if="priceOf(f)" class="block text-gray-400">{{
            priceOf(f)
          }}</span>
        </span>
      </li>
    </ul>
    <p class="mt-1 text-gray-400">
      {{
        tree
          ? ""
          : "Your passive tree isn't read in, so its points are not counted. "
      }}The seconds are worked out from the game's own numbers, and a fight
      never runs that evenly. No damage number counts any of this.
    </p>
  </div>
</template>

<script setup lang="ts">
// The sources of Glory of an Eclipse build, those you have and those you lack
import { computed } from "vue";
import { type Fuel, fuelSteps, refill } from "./eclipse-fuel";
import { playOf } from "./style";
import { useEclipse } from "./use-eclipse";
import { useMoney } from "./useMoney";

const { itemEx, uniqueEx, fmtEx } = useMoney();
const { cfg, tree, fuels } = useEclipse();
const have = computed(() => fuels.value!.filter((f) => f.have));
const now = computed(() => refill(fuels.value!));
const steps = computed(() => fuelSteps(fuels.value!));
const presses = computed(() =>
  have.value
    .filter((f) => f.press)
    .map((f) => f.name.replace("Conceal on ", ""))
    .join(" and "),
);
const secs = (n: number) => `${Math.round(n)} seconds`;
/** the best way to say how soon it is back with it, "" when that stays as it is */
function saves(f: ReturnType<typeof fuelSteps>[number]) {
  const was = now.value.pressed;
  const then = f.then.pressed;
  if (then == null || (was != null && was - then < 0.5)) return "";
  return secs(then);
}
function priceOf({ buy }: Fuel) {
  if (!buy || playOf(cfg.value).ssf) return "";
  const ex = buy.base ? uniqueEx(buy.name, buy.base) : itemEx(buy.name);
  return ex ? fmtEx(ex) : "";
}
</script>
