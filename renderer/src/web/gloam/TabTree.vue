<template>
  <div :class="$style.tab">
    <p v-if="failed" class="text-red-400">
      The passive tree did not load.
      <button class="btn" @click="open">Try again</button>
    </p>

    <section v-if="editing || !target" class="mb-3">
      <h3 class="font-poe-sc mb-1 text-lg text-gray-100">
        {{ target ? "Change trees" : "Pick a build to follow" }}
      </h3>
      <div v-if="shadow" class="mb-3 flex items-center gap-3">
        <button
          class="btn-main"
          :disabled="busy"
          data-test="tree-guide"
          @click="load(GUIDE.link, 'target', GUIDE.name)"
        >
          Load SiahZ's build
        </button>
        <span class="text-gray-400">Their code from 22 December, pobb.in</span>
      </div>
      <p class="mb-1 text-gray-400">
        Paste a poe.ninja character, a guide page, or a Path of Building (PoE2)
        code or share link:
      </p>
      <textarea
        v-model="code"
        rows="2"
        spellcheck="false"
        :class="$style.code"
        data-test="tree-code"
      />
      <div class="mt-1 flex items-center gap-2">
        <button
          class="btn"
          :disabled="busy || !code.trim()"
          data-test="tree-target"
          @click="load(code, 'target')"
        >
          Follow this build
        </button>
        <button
          class="btn"
          :disabled="busy || !code.trim()"
          data-test="tree-mine"
          @click="load(code, 'mine')"
        >
          This is my tree
        </button>
        <button v-if="target" class="btn" @click="editing = false">
          Cancel
        </button>
        <span v-if="busy" class="text-gray-400">Reading…</span>
      </div>
      <copied-wait :copying="copying" />
      <p v-if="error" class="mt-1 text-red-400">{{ error }}</p>
    </section>

    <template v-if="data && (target || mine)">
      <header class="mb-2 flex items-center gap-3">
        <template v-if="cfg.targetTree && target">
          <span class="truncate text-gray-100">{{ cfg.targetTree.name }}</span>
          <select
            v-if="cfg.targetTree.specs.length > 1"
            v-model.number="cfg.targetTree.pick"
            :class="$style.pick"
            aria-label="Stage of the build"
            @change="saveConfig()"
          >
            <option v-for="(s, i) in cfg.targetTree.specs" :key="i" :value="i">
              {{ s.title }}
            </option>
          </select>
        </template>
        <button v-if="!editing" class="btn" @click="editing = true">
          Change
        </button>
        <span class="tnum flex-1 text-right text-gray-400">{{ counts }}</span>
      </header>
      <p v-if="otherClass" class="mb-2 text-red-400">
        Your tree is for another class, so this shows the build from the start.
      </p>
      <p v-if="oldTree" class="mb-2 text-red-400">{{ oldTree }}</p>

      <div :class="$style.split">
        <div class="flex min-w-0 flex-1 flex-col gap-2">
          <div class="flex items-center gap-2">
            <div :class="$style.lanes" role="group" aria-label="Weapon set">
              <button
                v-for="l in laneTabs"
                :key="l.id"
                :aria-pressed="lane === l.id"
                :class="{ [$style.on]: lane === l.id }"
                @click="lane = l.id"
              >
                {{ l.name }}
              </button>
            </div>
            <input
              v-model="query"
              :class="$style.find"
              placeholder="Find a stat"
              spellcheck="false"
              data-test="tree-find"
            />
            <button class="btn" title="Zoom in" @click="map?.zoomBy(1.4)">
              <i class="fas fa-plus" />
            </button>
            <button class="btn" title="Zoom out" @click="map?.zoomBy(1 / 1.4)">
              <i class="fas fa-minus" />
            </button>
            <button
              class="btn"
              title="Show the whole build"
              @click="map?.fit()"
            >
              <i class="fas fa-expand" />
            </button>
          </div>
          <div class="min-h-0 flex-1">
            <TreeMap
              ref="map"
              :data="data"
              :mine="otherClass ? null : mine"
              :target="target"
              :lane="lane"
              :route="route"
              :hits="hits"
              @pick="toggle"
            />
          </div>
        </div>

        <aside :class="$style.list">
          <tree-found
            v-if="query.trim().length > 2 && counted"
            class="mb-4"
            :data="data"
            :hits="hits"
            :tree="counted"
            :lent="ownTree(cfg) ? undefined : cfg.level"
            :lit="lit"
            :bring="real ? bring : undefined"
            @show="light"
          />
          <template v-if="plan">
            <p v-if="!mine" class="mb-1 text-gray-400">
              No tree of yours yet, so this starts at level 1. Import your
              character, or press Took it as you go.
              <template v-if="cfg.level > 5 && target">
                Following this build already?
                <button
                  class="text-ember-400 hover:underline"
                  data-test="tree-first"
                  @click="markFirst"
                >
                  Mark the points you'd have at level {{ cfg.level }}</button
                >, then click on the map what is different.
              </template>
            </p>
            <p
              v-else-if="cfg.myTree?.first"
              class="mb-1 text-gray-400"
              data-test="tree-marked"
            >
              Marked as this build would have it at level {{ cfg.level }}. Click
              a point on the map to change it.
              <button class="text-ember-400 hover:underline" @click="unmark">
                Take them all off
              </button>
            </p>
            <p v-if="!steps.length" class="text-gray-300">
              You have every point of this build{{
                lane ? " for this weapon set" : ""
              }}.
            </p>
            <template v-for="list in lists" :key="list.name">
              <div class="mt-3 flex items-baseline gap-2 first:mt-0">
                <h3
                  class="font-poe-sc flex-1 whitespace-nowrap text-lg text-gray-100"
                >
                  {{ list.name }}
                </h3>
                <select
                  v-if="list.name === 'Take next' && real"
                  v-model="by"
                  :class="$style.pick"
                  aria-label="Order by"
                  data-test="tree-by"
                >
                  <option value="both">most damage and survival first</option>
                  <option value="damage">most damage first</option>
                  <option value="priorities">by your priorities</option>
                </select>
              </div>
              <div
                v-for="s in list.steps"
                :key="keyOf(s)"
                :class="[$style.step, { [$style.lit]: lit === keyOf(s) }]"
                data-test="tree-step"
                @click="light(keyOf(s), ids(s))"
              >
                <div class="flex items-center gap-2">
                  <passive-art :node="s.goal" :size="1.9" />
                  <b class="min-w-0 flex-1 font-semibold text-gray-100">{{
                    about(s.goal).name
                  }}</b>
                  <span class="tnum whitespace-nowrap text-gray-300">{{
                    pointsOf(s.cost)
                  }}</span>
                </div>
                <p class="leading-snug text-gray-400">
                  <template v-if="laneName(s)">{{ laneName(s) }}. </template
                  ><template v-if="whyOf(s)"
                    >{{ sentence(whyOf(s)) }}. </template
                  ><span
                    v-if="adds(s)"
                    class="tnum"
                    :class="
                      both(adds(s)!) > 0.0005
                        ? 'text-green-400'
                        : 'text-gray-500'
                    "
                    data-test="tree-damage"
                    >{{ sentence(sayGain(adds(s)!)) }}</span
                  ><span v-else class="tnum text-gray-500"
                    >Value {{ s.rate.toFixed(1) }} a point</span
                  >
                </p>
                <template v-if="lit === keyOf(s)">
                  <p
                    v-for="line in about(s.goal).stats"
                    :key="line"
                    class="leading-snug text-gray-300"
                  >
                    {{ line }}
                  </p>
                  <p v-if="s.shortcut" class="mt-1 leading-snug text-ember-400">
                    Shortcut off the build's path:
                    {{ pointsOf(s.shortcut.path.length) }}, saves
                    {{ s.shortcut.saves }} now. You would refund
                    {{ s.shortcut.refundLater }} later.
                    <button
                      class="btn"
                      @click.stop="light(keyOf(s), s.shortcut.path)"
                    >
                      Show it
                    </button>
                  </p>
                  <button
                    v-if="!otherClass"
                    class="btn mt-1"
                    data-test="tree-took"
                    @click.stop="took(s)"
                  >
                    Took it
                  </button>
                </template>
              </div>
              <button
                v-if="list.name === 'Take next' && steps.length > 5"
                class="btn mt-1"
                @click="more = !more"
              >
                {{ more ? "Show fewer" : `Show all ${steps.length}` }}
              </button>
            </template>
          </template>

          <template v-if="strong.length">
            <h3 class="font-poe-sc mt-4 text-lg text-gray-100">
              {{
                by === "damage" ? "Most damage near you" : "Strongest near you"
              }}
            </h3>
            <p class="leading-snug text-gray-400">
              Within five points of your tree, best for each point first.
            </p>
            <div
              v-for="p in strong"
              :key="p.goal"
              :class="[$style.step, { [$style.lit]: lit === `hit${p.goal}` }]"
              data-test="tree-strong"
              @click="light(`hit${p.goal}`, p.path)"
            >
              <div class="flex items-baseline gap-2">
                <b class="min-w-0 flex-1 font-semibold text-gray-100">{{
                  about(p.goal).name
                }}</b>
                <span class="tnum whitespace-nowrap text-gray-300">{{
                  pointsOf(p.path.length)
                }}</span>
              </div>
              <p class="leading-snug text-gray-400">
                <span class="tnum text-green-400">{{
                  sentence(sayGain(p.gain))
                }}</span>{{
                  inBuildText({ path: p.path, inBuild: inBuild(p.path) })
                }}
              </p>
              <template v-if="lit === `hit${p.goal}`">
                <p
                  v-for="line in about(p.goal).stats"
                  :key="line"
                  class="leading-snug text-gray-300"
                >
                  {{ line }}
                </p>
              </template>
            </div>
          </template>

          <template v-if="near.length && !otherClass">
            <h3 class="font-poe-sc mt-4 text-lg text-gray-100">
              Resistance near you
            </h3>
            <div
              v-for="r in near"
              :key="r.goal"
              :class="[$style.step, { [$style.lit]: lit === `res${r.goal}` }]"
              @click="light(`res${r.goal}`, r.path)"
            >
              <div class="flex items-baseline gap-2">
                <b class="min-w-0 flex-1 font-semibold text-gray-100">{{
                  gainText(r.gain)
                }}</b>
                <span class="tnum whitespace-nowrap text-gray-300">{{
                  pointsOf(r.path.length)
                }}</span>
              </div>
              <p class="leading-snug text-gray-400">
                {{ about(r.goal).name }}{{ inBuildText(r) }}
              </p>
            </div>
          </template>

          <tree-moves
            v-if="real && data && mine && !otherClass"
            :data="data"
            :mine="mine"
            :target="target"
            :lit="lit"
            @show="light"
            @done="moved"
          />

          <template v-if="plan && mine && !otherClass">
            <template v-if="plan.refund.length">
              <h3 class="font-poe-sc mt-4 text-lg text-gray-100">
                Not in the build
                <span class="tnum text-gray-500">{{
                  plan.refund.length + plan.keep.length
                }}</span>
              </h3>
              <p class="leading-snug text-gray-400">
                Refund in this order and nothing gets cut off:
              </p>
              <ol :class="$style.refund">
                <li
                  v-for="id in plan.refund.slice(0, 8)"
                  :key="id"
                  @click="light(`off${id}`, [id])"
                >
                  {{ about(id).name
                  }}<span v-if="loss(id)" class="tnum text-red-400"
                    >, {{ sayGain(loss(id)!) }}</span
                  >
                </li>
              </ol>
              <p v-if="plan.refund.length > 8" class="text-gray-500">
                and {{ plan.refund.length - 8 }} more
              </p>
            </template>
            <p v-if="plan.keep.length" class="mt-2 leading-snug text-gray-400">
              Keep {{ pointsOf(plan.keep.length) }} outside the build for now.
              Your other points hang on
              {{ plan.keep.length === 1 ? "it" : "them" }}.
            </p>
            <p v-if="plan.move.length" class="mt-2 leading-snug text-gray-400">
              {{ pointsOf(plan.move.length) }} sit in another weapon set than in
              the build:
              {{
                plan.move
                  .slice(0, 4)
                  .map((m) => `${about(m.id).name} to ${LANE[m.to]}`)
                  .join(", ")
              }}.
            </p>
          </template>
          <p v-if="plan?.loose.length" class="mt-2 leading-snug text-gray-400">
            {{ pointsOf(plan.loose.length) }} of the build connect to nothing. A
            jewel or an item gives them:
            {{
              plan.loose
                .slice(0, 4)
                .map((id) => about(id).name)
                .join(", ")
            }}.
          </p>
          <p class="mt-4 leading-snug text-gray-500">
            <template v-if="real"
              >Damage is what {{ real }} gains from all points of a step
              together, and survival how much more it takes to kill you, worked
              out with Path of Building's rules. Points that only count in some
              moments can show less than they give. "Value" is a rule of thumb
              from your Priorities.</template
            ><template v-else
              >Values are a rule of thumb from your Priorities, not a damage
              simulation.</template
            >
            Click a point on the map to mark it as yours or not.
          </p>
        </aside>
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
import { ownTree } from "./own-tree";
import PassiveArt from "@/web/ui/PassiveArt.vue";
import { computed, shallowRef, watch } from "vue";
import { AppConfig, saveConfig } from "../Config";
import type { Lane } from "./config";
import {
  bestNear,
  describe,
  inOrder,
  laneOf,
  nearPoints,
  ResSource,
  Step,
  TreeNode,
} from "./tree";
import { nameOf, pickSkill, pointsAdd, skillsOf } from "./full-damage";
import type { PointSwap } from "@ipc/engine";
import { both, type Gain, sayGain } from "./gains";
import { classNow } from "./profiles";
import { playOf } from "./style";
import { CopyFirst } from "./pob";
import { useCopied } from "./use-copied";
import CopiedWait from "./CopiedWait.vue";
import { GUIDE, useTree } from "./use-tree";
import { wanted } from "./nav";
import TreeMap from "./TreeMap.vue";
import TreeFound from "./TreeFound.vue";
import TreeMoves from "./TreeMoves.vue";

const {
  open,
  data,
  failed,
  mine,
  target,
  className,
  otherClass,
  plan,
  near,
  shared,
  targetCount,
  about,
  counted,
  pointsOf,
  whyOf,
  read,
  setMine,
  markFirst,
  unmark,
  take,
  PobError,
} = useTree();
open();
const cfg = computed(() => AppConfig().gloam);
const shadow = computed(() => ["", "Shadow"].includes(classNow(cfg.value)));
const map = shallowRef<InstanceType<typeof TreeMap>>();
const LANE = ["both sets", "set I", "set II", "set III"];

// ---------------------------------------------------------------- loading
const code = shallowRef("");
const editing = shallowRef(false);
const busy = shallowRef(false);
const error = shallowRef("");
const copying = useCopied();
async function load(
  text: string,
  as: "target" | "mine",
  name?: string,
  from?: string,
): Promise<void> {
  copying.stop();
  busy.value = true;
  error.value = "";
  try {
    await read(text, as, name, from);
    code.value = "";
    editing.value = false;
    light("", []);
    setTimeout(() => map.value?.fit());
  } catch (e) {
    if (e instanceof CopyFirst) {
      return copying.start(e.link, (code) => load(code, as, name, text));
    }
    if (!(e instanceof PobError)) console.error(e);
    error.value =
      e instanceof PobError ? e.message : "This tree could not be read.";
  } finally {
    busy.value = false;
  }
}

const counts = computed(() => {
  const a = otherClass.value ? null : shared.value;
  const b = targetCount.value;
  const part = (x: number | undefined, y: number | undefined, what: string) =>
    !x && !y ? "" : `${y == null ? x : `${x ?? 0} of ${y}`} ${what}`;
  const c = a ?? b;
  if (!c) return "";
  return [
    part(a?.main, b?.main, "points"),
    ...[1, 2, 3].map((n) => part(a?.sets[n], b?.sets[n], LANE[n])),
    part(a?.ascendancy, b?.ascendancy, "ascendancy"),
  ]
    .filter(Boolean)
    .join(", ");
});
const oldTree = computed(() => {
  const spec = target.value;
  const now = data.value?.version;
  if (!spec || !now) return "";
  const gone = targetCount.value?.unknown ?? 0;
  if (gone) {
    return `${pointsOf(gone)} of this build are not on the ${now.replace("_", ".")} tree and are left out.`;
  }
  return spec.version && spec.version.replace(/\W.*/, "") !== now
    ? `This build was made for the ${spec.version.replace("_", ".")} tree.`
    : "";
});

// ------------------------------------------------------------------ steps
const lane = shallowRef<Lane>(0);
const laneTabs = computed(() => [
  { id: 0 as Lane, name: "All" },
  ...([1, 2, 3] as const)
    .filter(
      (n) => n < 3 || target.value?.sets[n] != null || mine.value?.sets[n],
    )
    .map((n) => ({ id: n as Lane, name: `Set ${"I".repeat(n)}` })),
]);
const more = shallowRef(false);

/** the skill the damage is about; empty while it isn't known */
const real = computed(() => {
  const skills = otherClass.value ? undefined : skillsOf(cfg.value)?.skills;
  const skill = skills && pickSkill(skills, cfg.value);
  return skill ? nameOf(skill) : "";
});
const by = computed({
  get: () => playOf(cfg.value).treeBy ?? "both",
  set: (to) => {
    cfg.value.play = {
      ...playOf(cfg.value),
      treeBy: to === "both" ? undefined : to,
    };
    saveConfig();
  },
});
/** what points bring; survival only when it counts, since it takes as long again */
function bring(swap: PointSwap, second = false): Gain | undefined {
  const damage = pointsAdd(cfg.value, swap, second);
  const survival =
    by.value === "damage"
      ? null
      : pointsAdd(cfg.value, swap, second, "pointsGuard");
  return damage === undefined || survival === undefined
    ? undefined
    : { damage, survival, whole: true };
}
const turned = (g: Gain) => {
  const back = (n: number | null) =>
    n == null || n <= -1 ? n : 1 / (1 + n) - 1;
  return { damage: back(g.damage), survival: back(g.survival) };
};
function adds(s: Step) {
  if (!real.value || s.lane === 3) return undefined;
  const second = s.lane === 2;
  const on = () => bring({ on: s.path.map((p) => [p.id, p.lane]) }, second);
  if (cfg.value.character?.made == null || ownTree(cfg.value)) return on();
  // the character has the guide's points already: what it loses without them
  const less = bring({ off: s.path.map((p) => p.id) }, second);
  if (!less) return undefined;
  return both(less) ? { ...less, ...turned(less) } : on();
}
/** by what it adds; what adds nothing keeps the order of your priorities behind it */
const ranked = (list: Step[]) => {
  if (by.value === "priorities" || !real.value) return inOrder(list);
  const known = list.map((s) => ({ s, more: adds(s) }));
  if (known.some((k) => k.more === undefined && k.s.lane !== 3))
    return inOrder(list);
  const old = new Map(list.map((s) => [s, s.value]));
  return inOrder(
    known.map(({ s, more }) => ({
      ...s,
      value: Math.max(0, more ? both(more) : 0) * 100 + old.get(s)! * 0.001,
    })),
  );
};
const around = computed(() =>
  data.value && mine.value && real.value
    ? nearPoints(data.value, mine.value)
    : [],
);
const strong = computed(() =>
  bestNear(
    around.value.flatMap((p) => {
      const gain = bring({ on: p.path.map((id) => [id, 0]) });
      return gain ? [{ ...p, gain, more: both(gain) }] : [];
    }),
  ),
);
const loss = (id: number) => {
  const n = real.value ? bring({ off: [id] }) : undefined;
  return n && both(n) < -0.0005 ? n : undefined;
};
const inBuild = (path: number[]) =>
  path.filter((id) => target.value?.nodes.includes(id)).length;

const steps = computed(() => {
  const all = plan.value?.steps ?? [];
  return ranked(
    all.filter(
      (s) =>
        s.lane !== "asc" &&
        (!lane.value || s.lane === 0 || s.lane === lane.value),
    ),
  );
});
/** these cost another kind of point, so they get their own list */
const ascendancy = computed(() =>
  ranked((plan.value?.steps ?? []).filter((s) => s.lane === "asc")),
);
const lists = computed(() =>
  [
    { name: "Take next", steps: steps.value.slice(0, more.value ? 999 : 5) },
    { name: "Ascendancy", steps: ascendancy.value.slice(0, 2) },
  ].filter((l) => l.steps.length),
);
const keyOf = (s: Step) => `${s.lane}-${s.goal}`;
const ids = (s: Step) => s.path.map((p) => p.id);
function laneName(s: Step) {
  if (s.lane === "asc" || !s.lane) return "";
  const shared = s.path.filter((p) => p.lane === 0).length;
  const name = `Set ${"I".repeat(s.lane)}`;
  return shared ? `${name}, ${shared} of them for both sets` : name;
}
const sentence = (s: string) => s && s[0].toUpperCase() + s.slice(1);

const lit = shallowRef("");
const route = shallowRef<number[]>([]);
function light(key: string, path: number[]) {
  lit.value = key;
  route.value = path;
  if (path.length) map.value?.look(path, 3500);
}
function took(s: Step) {
  take(s);
  const next = steps.value[0];
  if (next) light(keyOf(next), ids(next));
  else light("", []);
}
function moved(off: number[], on: number[]) {
  setMine(off, null);
  setMine(on, 0);
  light("", []);
}
function toggle(node: TreeNode) {
  if (otherClass.value) return;
  const own = mine.value?.nodes.includes(node.id);
  const big = node.kind === "k" || node.kind === "j" || node.ascendancy;
  const to =
    target.value && target.value.nodes.includes(node.id)
      ? laneOf(target.value, node.id)
      : big
        ? 0
        : lane.value;
  setMine([node.id], own ? null : to);
}

// ------------------------------------------------------------------- find
const query = shallowRef("");
const hits = computed(() => {
  const words = query.value.toLowerCase().trim().split(/\s+/).filter(Boolean);
  if (!data.value || query.value.trim().length < 3) return new Set<number>();
  const out = new Set<number>();
  for (const n of data.value.nodes.values()) {
    const d = describe(n, className.value);
    // all words in one line, so "cold res" does not match two unrelated stats
    if (
      [d.name, ...d.stats].some((l) => {
        const line = l.toLowerCase();
        return words.every((w) => line.includes(w));
      })
    ) {
      out.add(n.id);
    }
  }
  return out;
});

/** opened from the search with one point in mind */
watch(
  [() => wanted.asked, data],
  () => {
    if (!wanted.passive || !data.value) return;
    query.value = wanted.passive;
    wanted.passive = "";
    setTimeout(() => map.value?.look([...hits.value], 3500), 50);
  },
  { immediate: true },
);

const gainText = (g: ResSource["gain"]) =>
  sentence(
    Object.entries(g)
      .map(([el, v]) => `${el} +${v}%`)
      .join(", "),
  );
const inBuildText = (r: Pick<ResSource, "path" | "inBuild">) =>
  !target.value
    ? ""
    : r.inBuild === r.path.length
      ? ", all in the build"
      : r.inBuild
        ? `, ${r.inBuild} of ${r.path.length} in the build`
        : ", not in the build";

watch(
  () => `${cfg.value.targetTree?.importedAt} ${cfg.value.targetTree?.pick}`,
  () => light("", []),
);
</script>

<style lang="postcss" module>
.tab {
  @apply leading-normal;
}
.code {
  resize: none;
  @apply w-full rounded border border-gray-700 bg-gray-900 px-2 py-1 text-gray-200;
}
.split {
  height: calc(78vh - 9rem);
  min-height: 16rem;
  @apply flex gap-3;
}
.list {
  width: 18rem;
  @apply overflow-y-auto pr-1;
}
.pick {
  max-width: 14rem;
  @apply min-w-0 rounded border border-gray-700 bg-gray-900 px-1 py-0.5 text-gray-200;
}
.find {
  @apply min-w-0 flex-1 rounded border border-gray-700 bg-gray-900 px-2 py-0.5 text-gray-200;
}
.lanes {
  @apply flex overflow-hidden rounded border border-gray-700;
  button {
    @apply px-2 py-1 leading-none text-gray-400;
    &:hover {
      @apply text-gray-100;
    }
    &.on {
      @apply bg-gray-700 text-gray-100;
    }
  }
}
.step {
  cursor: pointer;
  border-left: 3px solid transparent;
  @apply border-t border-gray-700 px-2 py-1;
  border-left-color: transparent;
  &:hover {
    @apply bg-gray-700;
  }
  &.lit {
    @apply bg-gray-900;
    border-left-color: theme("colors.ember.500");
  }
}
.refund {
  @apply list-decimal pl-5 text-gray-300;
  li {
    cursor: pointer;
    &:hover {
      @apply text-gray-100;
    }
  }
}
</style>
