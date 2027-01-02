<template>
  <button
    class="btn shrink-0 self-start"
    data-test="step-craft"
    @click="show({ tab: 'character', view: 'craft' }, piece)"
  >
    Craft it
    <span v-if="plan" class="tnum block text-gray-400"
      >about {{ fmtEx(plan) }}</span
    >
  </button>
</template>

<script setup lang="ts">
// "Craft it" beside "Find one", with what it costs until one works
import { computed, onUnmounted, shallowRef, watch } from "vue";
import { AppConfig } from "../Config";
import { show } from "./nav";
import { useCraft } from "./use-craft";
import { useCraftBase } from "./use-craft-base";
import { useMoney } from "./useMoney";

const props = defineProps<{
  piece: string;
  /** seconds to wait, so several of them don't work at once */
  after: number;
}>();
const { fmtEx } = useMoney();
const { ready, scratchLater } = useCraft();
const { pieces, slots, openOn } = useCraftBase();
const plan = shallowRef<number | null>(null);
/** goes up with every new question, so an old answer is dropped */
let asked = 0;
let timer: ReturnType<typeof setTimeout> | undefined;

/** the same piece and the same price as Craft a piece opens with */
const worn = computed(() => JSON.stringify(AppConfig().gloam.worn));
async function work() {
  const can = ready.value && pieces.value && slots.value.includes(props.piece);
  const at = can ? openOn(props.piece) : undefined;
  if (!at) {
    // still loading, or the bases are being tried
    if (tries++ < 40) timer = setTimeout(work, 1000);
    return;
  }
  if (!at.base) return;
  const mine = asked;
  const old = () => mine !== asked;
  const made = await scratchLater(
    [at.base, at.itemClass, 75, props.piece, 1],
    old,
  );
  if (!old()) plan.value = made?.ways[0]?.total ?? null;
}
let tries = 0;
watch(
  [worn, () => props.piece],
  () => {
    clearTimeout(timer);
    asked += 1;
    plan.value = null;
    tries = 0;
    timer = setTimeout(work, props.after * 1000);
  },
  { immediate: true },
);
onUnmounted(() => {
  clearTimeout(timer);
  asked += 1;
});
</script>
