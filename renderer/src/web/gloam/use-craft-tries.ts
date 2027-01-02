// A craft tried on every piece you wear: what the ones that work do for your whole
// build on average, and what it costs until one does.
import { computed, shallowRef, watch } from "vue";
import { createGlobalState } from "@vueuse/core";
import { AppConfig } from "../Config";
import { rankCrafts } from "./gains";
import { baseOf } from "./pieces";
import { typicalOf } from "./typical";
import { useCraft } from "./use-craft";
import { useCraftBase } from "./use-craft-base";

interface Plan {
  slot: string;
  base: string;
  ex: number;
  like: string[][];
}
/** what Craft a piece opens with */
export const USUAL = { level: 75, basePrice: 1 };

export const useCraftTries = createGlobalState(() => {
  const { ready, scratchLater } = useCraft();
  const { pieces, slots, openOn } = useCraftBase();
  const cfg = computed(() => AppConfig().gloam);

  /** a unique was chosen on purpose, so nothing is crafted in its place */
  const isUnique = (slot: string) =>
    cfg.value.worn.find((w) => w.slot === slot)?.rarity === "Unique";
  const able = computed(() => slots.value.filter((s) => !isUnique(s)));
  const uniques = computed(() => slots.value.some(isUnique));

  const asked = shallowRef(false);
  /** item level and price of the white base it was asked for */
  const on = shallowRef(USUAL);
  const plans = shallowRef<Plan[]>([]);
  const todo = shallowRef<string[]>([]);
  let timer: ReturnType<typeof setTimeout> | undefined;
  /** goes up when everything starts over, so an old answer is dropped */
  let round = 0;
  function stop() {
    clearTimeout(timer);
    round += 1;
    asked.value = false;
    plans.value = [];
    todo.value = [];
  }
  // one string: a list is a new one every time anything is saved
  watch(() => `${cfg.value.charId} ${JSON.stringify(cfg.value.worn)}`, stop);

  function start(from = USUAL) {
    const same =
      on.value.level === from.level && on.value.basePrice === from.basePrice;
    if (asked.value && same) return;
    stop();
    on.value = from;
    asked.value = true;
    todo.value = [...able.value];
    timer = setTimeout(next, 50);
  }
  /** one at a time, so the page keeps answering in between */
  async function next() {
    const [slot, ...rest] = todo.value;
    if (!slot) return;
    // undefined while its bases are tried
    const at = ready.value && pieces.value ? openOn(slot) : undefined;
    if (!at) {
      timer = setTimeout(next, 300);
      return;
    }
    const { base, itemClass } = at;
    const { level, basePrice } = on.value;
    const mine = round;
    const old = () => mine !== round;
    const plan = base
      ? await scratchLater([base, itemClass, level, slot, basePrice], old)
      : null;
    if (old()) return;
    if (plan && plan.ways.length)
      plans.value = [
        ...plans.value,
        { slot, base, ex: plan.ways[0].total, like: plan.like ?? [] },
      ];
    todo.value = rest;
    timer = setTimeout(next, 50);
  }

  const tried = computed(() =>
    plans.value.map((p) => ({
      ...p,
      typical: typicalOf(
        cfg.value,
        p.slot,
        p.base,
        baseOf(p.base)?.implicits ?? [],
        p.like,
      ),
    })),
  );
  const left = computed(
    () =>
      todo.value.length +
      tried.value.filter((t) => t.typical === undefined).length,
  );
  const rows = computed(() =>
    rankCrafts(
      tried.value.flatMap(({ typical, ...p }) =>
        typical ? [{ ...p, gain: typical.mean, text: typical.text }] : [],
      ),
    ),
  );
  return { able, uniques, asked, on, start, stop, left, rows };
});
