<template>
  <div class="flex flex-col gap-3" data-test="aim-editor">
    <div
      class="flex flex-wrap items-end gap-x-4 gap-y-2"
      :class="$style.fields"
    >
      <label v-if="kinds.length > 1"
        >Kind
        <select v-model="kind" data-test="aim-kind">
          <option v-for="k in kinds" :key="k">{{ k }}</option>
        </select></label
      >
      <label
        >Base
        <select v-model="base" data-test="aim-base">
          <option v-for="b in bases" :key="b.name" :value="b.name">
            {{ b.name }}, level {{ b.level }}
          </option>
        </select></label
      >
      <button
        v-if="choices.length"
        class="btn"
        title="Goes by your priorities, and counts what your other planned pieces give"
        data-test="aim-best"
        @click="fill"
      >
        Pick the best mods for me
      </button>
    </div>
    <p v-if="suitless" class="text-ember-400">{{ suitless }}</p>

    <div v-if="choices.length" :class="$style.sides">
      <section v-for="side in SIDES" :key="side.id">
        <h4 class="text-gray-400">{{ side.name }}</h4>
        <div v-for="n in 3" :key="n" class="mt-1 flex gap-2">
          <select
            :value="picks[side.id][n - 1]?.id ?? ''"
            class="min-w-0 flex-1"
            :aria-label="`${side.name} ${n}`"
            :data-test="`aim-${side.id}${n}`"
            @change="pick(side.id, n - 1, $event)"
          >
            <option value="">Anything</option>
            <option
              v-for="c in options(side.id, n - 1)"
              :key="c.id"
              :value="c.id"
            >
              {{ c.label }}
            </option>
          </select>
          <select
            v-if="picks[side.id][n - 1]"
            :value="picks[side.id][n - 1]!.level"
            class="w-52"
            :aria-label="`${side.name} ${n}, tier`"
            @change="tier(side.id, n - 1, $event)"
          >
            <option
              v-for="(t, i) in tiersOf(picks[side.id][n - 1]!)"
              :key="t.level"
              :value="t.level"
            >
              T{{ i + 1 }}: {{ t.shown.join(", ") }}
            </option>
          </select>
        </div>
      </section>
    </div>
    <label v-if="boneChoices.length" :class="$style.fields"
      ><span class="text-gray-400">One that only an Abyss bone brings</span>
      <select v-model="bone" data-test="aim-bone-pick">
        <option value="">None</option>
        <option v-for="b in boneChoices" :key="b.id" :value="b.id">
          {{ b.lines.join(", ") }} ({{ b.side === "p" ? "prefix" : "suffix" }},
          {{ b.lord }})
        </option>
      </select></label
    >
    <p v-else-if="bonesHere" class="text-gray-400" data-test="aim-bone-full">
      Leave a prefix or a suffix on Anything to also aim for a mod that only an
      Abyss bone brings.
    </p>
    <p v-if="!choices.length" class="text-gray-400">
      The app has no list of the mods for this kind of item. Paste one below.
    </p>
    <div class="flex flex-wrap gap-2">
      <button
        class="btn-main"
        :disabled="!mods.length && !bone"
        data-test="aim-save"
        @click="save"
      >
        Aim for this
      </button>
      <button class="btn" @click="emit('done')">Cancel</button>
    </div>

    <details>
      <summary class="cursor-pointer text-gray-400">
        Aim for a unique, or for an item you copied
      </summary>
      <div class="mt-2 flex flex-col gap-2" :class="$style.fields">
        <label
          >Unique
          <select v-model="unique" data-test="aim-unique" @change="takeUnique">
            <option value="">Pick one</option>
            <option v-for="u in uniques" :key="u.name">{{ u.name }}</option>
          </select></label
        >
        <textarea
          v-model="text"
          rows="2"
          spellcheck="false"
          placeholder="Hover an item in the game, press Ctrl + C, and paste it here"
          aria-label="An item you copied"
          data-test="aim-paste"
        />
        <button class="btn self-start" :disabled="!text.trim()" @click="paste">
          Aim for the pasted item
        </button>
        <p v-if="error" class="text-red-400">{{ error }}</p>
      </div>
    </details>
  </div>
</template>

<script setup lang="ts">
import { computed, reactive, shallowRef, watch } from "vue";
import { type AimMod, bestFor, choicesFor, fromBones, groupOf } from "./aim";
import { clash } from "./families";
import type { GuidePiece } from "./config";
import { boneMods } from "./craft";
import {
  baseOf,
  basesFor,
  bestBase,
  itemClassOf,
  kindsIn,
  suits,
  uniqueNamed,
  uniquesFor,
} from "./pieces";
import {
  aimOf,
  builtIn,
  capsFirst,
  kindIn,
  pieceFrom,
  rarePiece,
  readItem,
  resBeside,
  uniquePiece,
} from "./planner";
import { withHeadings } from "./pob";
import { usePlanner } from "./use-planner";
import { aOrAn } from "./words";

/** Which base and which mods to go for in one slot */
const props = defineProps<{ slotName: string }>();
const emit = defineEmits<{
  (e: "set", piece: GuidePiece): void;
  (e: "done"): void;
}>();
const { build, pieceIn, gear, fit } = usePlanner();
type SideId = "p" | "s";
const SIDES = [
  { id: "p" as SideId, name: "Prefixes" },
  { id: "s" as SideId, name: "Suffixes" },
];

const now = pieceIn(props.slotName);
const start = now && aimOf(now, fit.value.weights);
const kinds = kindsIn(props.slotName);
const kind = shallowRef(kindIn(props.slotName, build.value) ?? kinds[0]);
const bases = computed(() => basesFor(kind.value));
const base = shallowRef("");
watch(
  kind,
  () => {
    const own = start && baseOf(start.base);
    base.value =
      own?.kind === kind.value && bases.value.some((b) => b.name === own.name)
        ? own.name
        : (bestBase(kind.value, build.value.className, build.value.level)
            ?.name ?? "");
  },
  { immediate: true },
);
const itemClass = computed(() => itemClassOf(base.value));
const choices = computed(() => choicesFor(base.value, itemClass.value));
const suitless = computed(() => {
  const b = baseOf(base.value);
  if (!b) return "";
  if (b.level > build.value.level)
    return `It needs level ${b.level}, and the build is level ${build.value.level}.`;
  return suits(b, build.value.className)
    ? ""
    : `It needs attributes ${aOrAn(build.value.className)} has little of.`;
});

const picks = reactive<Record<SideId, Array<AimMod | null>>>({
  p: [null, null, null],
  s: [null, null, null],
});
function put(all: AimMod[]) {
  // one aimed for before the app knew which mods keep each other off
  const list = all.filter(
    (m, i) => !all.slice(0, i).some((o) => clash(groupOf(o), groupOf(m))),
  );
  for (const { id } of SIDES) {
    const own = list.filter((m) => m.side === id);
    picks[id] = [0, 1, 2].map((i) => own[i] ?? null);
  }
}
if (start) put(start.mods);
// another base can't have every mod
watch(choices, (all) => {
  for (const { id } of SIDES)
    picks[id] = picks[id].map((m) =>
      m && all.some((c) => c.id === m.id) ? m : null,
    );
});
const mods = computed(() => [...picks.p, ...picks.s].filter((m) => m != null));
/** a bone adds one mod, and it takes one of the three places on its side */
const boneChoices = computed(() =>
  choices.value.length
    ? boneMods(base.value, 100)
        .map((m) => ({ ...m, id: m.lines.join("\n") }))
        .filter(
          (m) =>
            picks[m.side].filter((x) => x).length < 3 &&
            !mods.value.some((x) => clash(groupOf(x), m.group)),
        )
    : [],
);
const bonesHere = computed(() => boneMods(base.value, 100).length > 0);
const old = start ? fromBones(start.base, start.rest) : null;
const bone = shallowRef(old?.bones[0]?.mod ?? "");
/** the lines no orb brings: the bone's, and what was there before on the same base */
const extra = () => [
  ...(bone.value
    ? bone.value === old?.bones[0]?.mod
      ? old.bones.filter((b) => b.mod === bone.value).map((b) => b.line)
      : bone.value.split("\n")
    : []),
  ...(start?.base === base.value ? old!.none : []),
];
watch(boneChoices, (all) => {
  if (!all.some((b) => b.id === bone.value)) bone.value = "";
});
const options = (side: SideId, at: number) =>
  choices.value.filter(
    (c) =>
      c.side === side &&
      !SIDES.some((s) =>
        picks[s.id].some(
          (m, i) =>
            m && !(s.id === side && i === at) && clash(groupOf(m), groupOf(c)),
        ),
      ),
  );
const tiersOf = (m: AimMod) =>
  choices.value.find((c) => c.id === m.id)?.tiers ?? [m];
const valueOf = (e: Event) => (e.target as HTMLSelectElement).value;
function pick(side: SideId, at: number, e: Event) {
  const c = choices.value.find((x) => x.id === valueOf(e));
  picks[side][at] = c?.tiers[0] ?? null;
}
function tier(side: SideId, at: number, e: Event) {
  const m = picks[side][at]!;
  picks[side][at] = tiersOf(m).find((t) => t.level === Number(valueOf(e))) ?? m;
}
function fill() {
  const res = resBeside(props.slotName, gear.value);
  const b = baseOf(base.value);
  if (b)
    for (const [el, n] of Object.entries(builtIn(b)))
      res[el as keyof typeof res] += n;
  put(bestFor(base.value, itemClass.value, 82, capsFirst(fit.value), res));
}

const error = shallowRef("");
function give(p: GuidePiece | null) {
  if (p) {
    emit("set", p);
    emit("done");
  } else error.value = "The app doesn't know this item.";
}
const save = () =>
  give(rarePiece(props.slotName, base.value, mods.value, extra()));

const uniques = computed(() =>
  uniquesFor(props.slotName, build.value.className, build.value.level).sort(
    (a, b) => a.name.localeCompare(b.name),
  ),
);
const unique = shallowRef("");
function takeUnique() {
  const u = uniqueNamed(unique.value);
  if (u) give(uniquePiece(props.slotName, u));
}
const text = shallowRef("");
function paste() {
  const item = readItem(withHeadings(text.value));
  if (!item) {
    error.value =
      "This is not an item. Hover one in the game and press Ctrl + C.";
    return;
  }
  const b = baseOf(item.info.unique?.base ?? item.info.refName);
  if (b && !kinds.includes(b.kind)) {
    error.value = `${aOrAn(b.kind.toLowerCase()).replace(/^a/, "A")} doesn't go in this slot.`;
    return;
  }
  give(pieceFrom(item, props.slotName));
}
</script>

<style lang="postcss" module>
.fields label {
  @apply flex flex-col text-gray-400;
}
.fields select,
.fields textarea,
.sides select {
  @apply rounded border border-gray-700 bg-gray-900 px-2 py-1 text-gray-100;
  max-width: 100%;
}
.sides {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 19rem), 1fr));
  @apply gap-x-6 gap-y-3;
}
</style>
