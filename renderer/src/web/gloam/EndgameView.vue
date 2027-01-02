<template>
  <div ref="root" class="flex flex-col gap-5">
    <p v-if="stale" class="rounded bg-ember-900 p-2 text-gray-100">
      These guides are more than three weeks old. Check a source for patch
      changes before you make a choice you can't take back.
    </p>

    <section data-test="focus">
      <h3 class="font-poe-sc mb-1 text-lg text-gray-100">Focus on this now</h3>
      <div :class="$style.now">
        <div
          v-for="f in fronts"
          :key="f.path.id"
          :class="$style.front"
          :data-front="f.path.id"
        >
          <p class="text-gray-400">{{ f.about }}</p>
          <p
            class="flex items-center gap-2 text-xl leading-tight text-gray-100"
          >
            <item-art :named="f.path.art" :size="2" quiet />{{ f.path.name }}
          </p>
          <p class="leading-snug text-gray-300">{{ f.path.why }}</p>
          <label v-if="f.next" :class="$style.step" data-test="focus-step">
            <input
              type="checkbox"
              :checked="false"
              @change="tick(f.path.steps, f.next!.step.id)"
            />
            <span class="min-w-0 flex-1">
              <span class="text-gray-100">{{ f.next.step.text }}</span>
              <span v-if="f.next.step.once" class="block text-ember-400"
                >One death ends it.</span
              >
              <span
                v-if="f.next.missing.length"
                class="tnum block text-ember-400"
                >First: {{ list(f.next.missing) }}</span
              >
            </span>
          </label>
          <p v-else class="text-gray-300">Every step is done.</p>
          <template v-if="f.points.length">
            <p class="text-gray-400">
              Points to take next{{
                f.path.tree === "main"
                  ? ""
                  : `, in the ${TREES[f.path.tree!]} tree`
              }}
            </p>
            <ol class="flex flex-col gap-1">
              <li
                v-for="p in f.points"
                :key="p.name"
                class="leading-snug"
                data-test="focus-point"
              >
                <span class="text-gray-100">{{ p.name }}</span><span
                  v-if="p.pick"
                  class="text-ember-400"
                  >, choose {{ p.pick }}</span
                >
                <span v-if="p.cost > 1" class="tnum ml-2 text-gray-500">
                  {{ p.cost }} points</span
                >
                <span class="block text-gray-400">{{ p.why }}</span>
              </li>
            </ol>
            <button class="btn self-start" @click="toTree(f.path)">
              Open it on the tree
            </button>
          </template>
        </div>
      </div>
      <p class="mt-2 leading-snug text-gray-400" data-test="focus-why">
        <template v-if="cfg.atlas.path">
          You chose this path.
          <button :class="$style.link" @click="follow(null)">
            Let the app pick
          </button>
        </template>
        <template v-else-if="frail">
          Picked for low resistances and tier {{ standing.tier || 1 }} maps:
          cheap and safe steps first.
          <template v-if="standing.need.length"
            >It moves on once you have
            {{ list(standing.need.map((n) => `${n.to}% ${n.el}`)) }}.</template
          >
        </template>
        <template v-else>
          {{
            standing.tier
              ? `Picked for your resistances and tier ${standing.tier} maps.`
              : "Picked for a character at the start of the atlas. Set your highest waystone tier under Where to farm once you run maps."
          }}
        </template>
        <template v-if="later.length">
          After that:
          {{ later.map((f) => f.path.name).join(", then ") }}.</template
        >
        Several guides advise one league path at a time, because each tree takes
        24 to 36 points to fill. The order and the resistances it asks for are
        this app's rule of thumb.
      </p>
    </section>

    <section data-test="masters">
      <h3 class="font-poe-sc text-lg text-gray-100">Doryani, Hilda or Jado</h3>
      <p class="mb-2 leading-snug text-gray-300">
        You can earn all three, and switch for free before every map, so there
        is no wrong choice here. Only one works at a time. Choose by what you
        are about to do:
      </p>
      <div class="mb-2 flex flex-wrap gap-1.5">
        <button
          v-for="j in jobs"
          :key="j.id"
          :aria-pressed="j.id === job.id"
          :class="[$style.chip, { [$style.on]: j.id === job.id }]"
          :data-job="j.id"
          @click="picked = j.id"
        >
          {{ j.name }}
        </button>
      </div>
      <div :class="$style.front" data-test="job">
        <p class="text-xl leading-tight text-gray-100">
          {{ master.name }}
          <span v-if="job.id === auto.id" class="text-base text-gray-500"
            >fits you now</span
          >
        </p>
        <p class="leading-snug text-gray-300">{{ job.why }}</p>
        <ul class="flex flex-col gap-1">
          <li
            v-for="p in job.picks"
            :key="p"
            class="flex items-baseline gap-3 leading-snug"
          >
            <span class="w-44 shrink-0 text-gray-100">{{ p }}</span>
            <span class="min-w-0 flex-1 text-gray-400"
              >{{ master.options[p].does
              }}<span class="tnum text-gray-500"
                >, row {{ master.options[p].row }}</span
              ></span
            >
            <span
              class="w-24 shrink-0 text-right"
              :class="open.includes(p) ? 'text-green-400' : 'text-gray-500'"
              >{{ open.includes(p) ? "open to you" : "not yet" }}</span
            >
          </li>
        </ul>
      </div>

      <h4 class="mt-3 text-gray-100">Unlock them</h4>
      <p class="mb-1 leading-snug text-gray-400">
        Each quest step gives one point and opens the next row. You can take
        several options from one row.
        <template v-if="unlock"
          >Next for you:
          <span class="text-gray-100"
            >{{ unlock.next.step.text }} ({{ unlock.master.name }})</span
          >.</template
        >
      </p>
      <div :class="$style.three">
        <div
          v-for="m in MASTERS"
          :key="m.id"
          class="min-w-0"
          :data-master="m.id"
        >
          <p class="text-gray-100">
            {{ m.name }}
            <span class="tnum text-gray-500"
              >{{ pointsWith(m, standing.done) }} of 4</span
            >
          </p>
          <p class="leading-snug text-gray-300">{{ m.gives }}</p>
          <p class="leading-snug text-gray-300"><b>When.</b> {{ m.when }}</p>
          <p class="leading-snug text-gray-300"><b>Where.</b> {{ m.where }}</p>
          <label v-for="s in m.steps" :key="s.id" :class="$style.step">
            <input
              type="checkbox"
              :checked="isDone(s.id)"
              :data-step="s.id"
              @change="tick(m.steps, s.id)"
            />
            <span
              class="min-w-0 flex-1"
              :class="{ 'text-gray-500': isDone(s.id) }"
              >{{ s.text
              }}<span v-if="s.tier" class="tnum text-gray-500"
                >, tier {{ s.tier }}</span
              ></span
            >
          </label>
          <p class="leading-snug text-gray-500">{{ m.doubt }}</p>
        </div>
      </div>
      <p :class="$style.sources" class="mt-2">
        <a
          v-for="id in masterSources"
          :key="id"
          :href="PATH_SOURCES[id].url"
          target="_blank"
          >{{ PATH_SOURCES[id].name }}
          <span class="text-gray-500">{{
            ageText(PATH_SOURCES[id].date)
          }}</span></a
        >
      </p>
    </section>

    <section data-test="paths">
      <h3 class="font-poe-sc text-lg text-gray-100">Every path</h3>
      <p class="mb-1 leading-snug text-gray-400">
        Which to choose, when, where and why. Tick a step once you have done it.
      </p>
      <article
        v-for="p in PATHS"
        :key="p.id"
        :class="$style.path"
        :data-path="p.id"
      >
        <button
          :class="$style.head"
          :aria-expanded="shown === p.id"
          @click="shown = shown === p.id ? '' : p.id"
        >
          <item-art :named="p.art" :size="2.75" quiet />
          <span class="min-w-0 flex-1">
            <span class="block text-gray-100">{{ p.name }}</span>
            <span class="block text-gray-400">{{ p.pays }}</span>
          </span>
          <span class="tnum w-28 shrink-0 text-right">
            <span class="block text-gray-100"
              >{{ doneOf(p) }} of {{ p.steps.length }}</span
            >
            <span class="block text-gray-500">{{
              p.id === focus.path.id || p.id === "fortress"
                ? "your focus"
                : "steps"
            }}</span>
          </span>
          <i
            class="fas fa-chevron-down text-xs text-gray-500"
            :class="{ 'rotate-180': shown === p.id }"
          />
        </button>
        <div v-if="shown === p.id" :class="$style.more">
          <p><b>Why.</b> {{ p.why }}</p>
          <p><b>When to wait.</b> {{ p.wait }}</p>
          <p><b>Where.</b> {{ p.where }}</p>
          <p class="tnum"><b>Atlas points.</b> {{ p.points }}</p>
          <div>
            <label
              v-for="s in p.steps"
              :key="s.id"
              :class="$style.step"
              :data-step="s.id"
            >
              <input
                type="checkbox"
                :checked="isDone(s.id)"
                @change="tick(p.steps, s.id)"
              />
              <span class="tnum min-w-0 flex-1">
                <span
                  :class="isDone(s.id) ? 'text-gray-500' : 'text-gray-100'"
                  >{{ s.text }}</span
                >
                <span
                  v-if="!isDone(s.id) && needs(s)"
                  class="ml-2 text-ember-400"
                >
                  {{ needs(s) }}</span
                >
              </span>
              <button
                v-if="s.boss"
                class="btn shrink-0"
                @click.prevent="show({ tab: 'farm', view: 'bosses' }, s.boss)"
              >
                How to fight it
              </button>
            </label>
          </div>
          <div
            v-for="c in choicesOf(p)"
            :key="c.ask"
            :class="$style.choice"
            data-test="choice"
          >
            <p class="flex flex-wrap items-baseline gap-x-3">
              <span class="text-gray-100">{{ c.ask }}</span>
              <span
                :class="c.undo === 'free' ? 'text-gray-500' : 'text-ember-400'"
                >{{ UNDO[c.undo] }}</span
              >
            </p>
            <p v-for="o in c.options" :key="o.n" class="text-gray-400">
              <span class="text-gray-200">{{ o.n }}.</span> {{ o.why }}
            </p>
            <p class="text-gray-100">{{ c.pick }}</p>
          </div>
          <p v-if="p.doubt" class="text-gray-400">{{ p.doubt }}</p>
          <war-plan v-if="p.id === 'war'" />
          <temple-plan v-if="p.id === 'temple'" />
          <p class="flex flex-wrap gap-2">
            <button
              v-if="p.tree && p.tree !== 'main' && cfg.atlas.path !== p.id"
              class="btn"
              data-test="follow"
              @click="choose(p)"
            >
              Make this my focus
            </button>
            <button v-if="p.tree" class="btn" @click="toTree(p)">
              Its atlas points
            </button>
            <button
              v-if="p.farm"
              class="btn"
              @click="show({ tab: 'farm', view: 'where' }, p.farm)"
            >
              How to farm it
            </button>
          </p>
          <p :class="$style.sources">
            <a
              v-for="id in p.sources"
              :key="id"
              :href="PATH_SOURCES[id].url"
              target="_blank"
              >{{ PATH_SOURCES[id].name }}
              <span class="text-gray-500">{{
                ageText(PATH_SOURCES[id].date)
              }}</span></a
            >
          </p>
        </div>
      </article>
    </section>

    <league-challenges />

    <section data-test="for-good">
      <h3 class="font-poe-sc mb-1 text-lg text-gray-100">
        What you can't take back
      </h3>
      <ul class="list-disc pl-5 leading-snug text-gray-300">
        <li v-for="x in FOR_GOOD" :key="x">{{ x }}</li>
      </ul>
      <p class="mt-1 text-gray-400">
        Everything else here can be changed: masters, their options, the Genesis
        Tree, and every atlas point that offers a choice.
      </p>
    </section>
  </div>
</template>

<script setup lang="ts">
// Which endgame path to take, when, where and why
import { whole } from "./words";
import ItemArt from "@/web/ui/ItemArt.vue";
import LeagueChallenges from "./LeagueChallenges.vue";
import WarPlan from "./WarPlan.vue";
import TemplePlan from "./TemplePlan.vue";
import { computed, nextTick, shallowRef, toRef, watch } from "vue";
import { AppConfig } from "../Config";
import { type AtlasStep, pickFor, planFor, TREES } from "./atlas";
import {
  FOR_GOOD,
  JOBS,
  masterOf,
  MASTERS,
  missing,
  type Next,
  openPicks,
  type Path,
  PATH_SOURCES,
  PATHS,
  pathNamed,
  pathsStale,
  type PathStep,
  pointsWith,
  UNDO,
  whyOf,
} from "./endgame";
import { ageText } from "./farms";
import { go, show, wanted } from "./nav";
import { playOf } from "./style";
import { useEndgame } from "./use-endgame";

const {
  standing,
  frail,
  focus,
  later,
  spine,
  job: auto,
  unlock,
  isDone,
  tick,
  follow,
  farmFor,
  pointsOf,
  atlas,
} = useEndgame();
atlas.open();
const cfg = computed(() => AppConfig().gloam);
const stale = pathsStale();
const root = shallowRef<HTMLElement | null>(null);

const list = (words: string[]) =>
  words.length < 2
    ? words.join("")
    : `${words.slice(0, -1).join(", ")} and ${words.at(-1)}`;

// ---- what to focus on
/** the next points a guide names, with the way to them counted in */
function nextPoints(path: Path) {
  const plan = planFor(farmFor(path), path.tree!);
  const goals = new Map<number, { step: AtlasStep; cost: number }>();
  for (const s of pointsOf(path)) {
    const g = goals.get(s.goal.i);
    if (g) goals.set(s.goal.i, { step: s, cost: g.cost + 1 });
    else goals.set(s.goal.i, { step: s, cost: 1 });
  }
  return [...goals.values()].slice(0, 3).map(({ step, cost }) => ({
    name: step.goal.n,
    cost,
    pick: pickFor(plan, step.goal, frail.value)?.n,
    why: whyOf(step.goal.n) || `${whole(step.goal.s ?? []).join(". ")}.`,
  }));
}
const fronts = computed(() => {
  const front = (about: string, path: Path, next: Next | null) => ({
    about,
    path,
    next,
    points: path.tree ? nextPoints(path) : [],
  });
  const fortress = pathNamed("fortress")!;
  return [
    front("For your main atlas points", fortress, spine.value),
    front("One league path beside it", focus.value.path, focus.value.next),
  ];
});
function toTree(path: Path) {
  cfg.value.atlas.farm = farmFor(path);
  wanted.tree = path.tree ?? "";
  go({ tab: "farm", view: "atlas" });
}

// ---- masters
const picked = shallowRef("");
const jobs = computed(() =>
  JOBS.filter((j) => j.id !== "safe" || standing.value.hard),
);
const job = computed(
  () => jobs.value.find((j) => j.id === picked.value) ?? auto.value,
);
const master = computed(() => masterOf(job.value.master));
const open = computed(() => openPicks(job.value, standing.value.done));
const masterSources = [
  ...new Set([...MASTERS, ...JOBS].flatMap((x) => x.sources)),
];

// ---- every path
const shown = toRef(wanted, "path");
const doneOf = (p: Path) => p.steps.filter((s) => isDone(s.id)).length;
function needs(s: PathStep) {
  const lack = missing(s, standing.value);
  const words = [
    ...(lack.length ? [`Needs ${list(lack)}.`] : []),
    ...(s.once ? ["One death ends it."] : []),
  ];
  return words.join(" ");
}
const choicesOf = (p: Path) =>
  p.choices.filter((c) => !c.trade || !playOf(cfg.value).ssf);
function choose(p: Path) {
  follow(p);
  root.value?.scrollIntoView({ block: "start" });
}
/** coming from a search or from Home: go to what was asked for */
watch(
  () => wanted.asked,
  async () => {
    await nextTick();
    if (shown.value)
      root.value
        ?.querySelector(
          `[data-path="${shown.value}"], [data-master="${shown.value}"]`,
        )
        ?.scrollIntoView({ block: "start" });
  },
  { immediate: true },
);
</script>

<style lang="postcss" module>
.now {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 22rem), 1fr));
  @apply gap-3;
}
.front {
  border-left: 3px solid theme("colors.ember.500");
  @apply flex min-w-0 flex-col gap-1.5 rounded bg-gray-900 px-3 py-2;
}
.three {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 16rem), 1fr));
  @apply gap-x-6 gap-y-4;
}
.step {
  @apply flex cursor-pointer items-baseline gap-2.5 py-0.5 leading-snug;
  input {
    accent-color: theme("colors.ember.500");
  }
}
.chip {
  @apply rounded border border-gray-700 px-2.5 py-1 leading-tight text-gray-400;
  &:hover {
    @apply text-gray-100;
  }
}
.on {
  @apply bg-gray-700 text-gray-100;
}
.path {
  @apply border-t border-gray-700;
}
.head {
  @apply flex w-full items-center gap-3 px-1 py-1.5 text-left leading-tight;
  &:hover {
    @apply bg-gray-900;
  }
}
.more {
  @apply flex flex-col gap-2 rounded bg-gray-900 p-2 leading-snug text-gray-300;
  margin-bottom: 0.5rem;
}
.choice {
  @apply flex flex-col gap-0.5 border-t border-gray-700 pt-1.5;
}
.link {
  @apply text-gray-300 underline;
  &:hover {
    @apply text-gray-100;
  }
}
.sources {
  @apply flex flex-wrap gap-x-4;
  a {
    @apply text-gray-300 underline;
    &:hover {
      @apply text-gray-100;
    }
  }
}
</style>
