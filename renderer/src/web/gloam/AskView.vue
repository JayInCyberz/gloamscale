<template>
  <div class="flex flex-col gap-4" data-test="ask-view">
    <ask-box :said="wanted.ask" @ask="ask">
      <p v-if="!wanted.ask || !now" class="mt-2 text-gray-400">
        <template v-if="wanted.ask"
          >The app didn't catch what that is about. Try it with other words, or
          pick one of these.</template
        >
        <template v-else>In your own words, or pick one of these.</template>
      </p>
      <p v-if="!now" class="mt-2 flex flex-wrap gap-2" data-test="ask-examples">
        <button
          v-for="t in TROUBLES"
          :key="t.id"
          type="button"
          :class="$style.pick"
          @click="ask(t.ask)"
        >
          {{ t.ask }}
        </button>
      </p>
    </ask-box>

    <template v-if="now">
      <section>
        <h3 class="font-poe-sc text-xl text-gray-100" data-test="ask-name">
          {{ nameOfTrouble(now.trouble, now.ailment) }}
        </h3>
        <p v-if="others.length" class="mt-1 text-gray-400">
          Or did you mean
          <button
            v-for="o in others"
            :key="o.trouble.id"
            :class="$style.pick"
            class="ml-1"
            @click="picked = o.trouble.id"
          >
            {{ nameOfTrouble(o.trouble, o.ailment) }}
          </button>
        </p>
        <div class="tnum mt-2 max-w-2xl text-gray-300" data-test="ask-now">
          <p v-for="l in answer.now" :key="l">{{ l }}</p>
          <p v-if="!cfg.character" class="text-gray-400">
            This is general advice. Read in your character under
            <button class="text-ember-400 hover:underline" @click="toFix">
              What to fix</button
            >, and every tip is tried on your own build.
          </p>
          <p v-else-if="!cfg.character.code" class="text-gray-400">
            Your character was read in by an older version. Read it in once more
            under
            <button class="text-ember-400 hover:underline" @click="toFix">
              What to fix</button
            >, and every tip is tried on your own build.
          </p>
          <p v-else-if="!opened && engine.error" class="text-gray-400">
            {{ sayTrouble() }} Until then this is general advice.
          </p>
          <p
            v-else-if="!opened || answer.waiting"
            class="text-gray-400"
            data-test="ask-wait"
          >
            Trying things on your build. This takes some seconds.
          </p>
        </div>
      </section>

      <section v-if="first.length && !answer.waiting" data-test="ask-first">
        <h3 class="font-poe-sc text-lg text-gray-100">Do this first</h3>
        <ol>
          <li v-for="(r, i) in first" :key="r.id" :class="$style.row">
            <span class="w-4 shrink-0 text-right text-ember-400">{{
              i + 1
            }}</span>
            <span class="min-w-0 flex-1 text-gray-100">{{ r.title }}</span>
            <span class="tnum w-28 shrink-0 text-right sm:w-56">
              <span class="block text-green-400">{{ r.effect }}</span>
              <span v-if="r.costs" class="block text-gray-400">{{
                r.costs
              }}</span>
            </span>
          </li>
        </ol>
      </section>

      <section v-for="g in groups" :key="g.where" data-test="ask-group">
        <h3 class="font-poe-sc text-lg text-gray-100">{{ g.where }}</h3>
        <ul>
          <li
            v-for="r in g.shown"
            :key="r.id"
            :class="$style.row"
            data-test="ask-row"
          >
            <item-art v-if="r.art" :named="r.art" category="Gem" :size="1.75" />
            <div class="min-w-0 flex-1">
              <p class="text-gray-100">{{ r.title }}</p>
              <p v-if="r.why" class="text-gray-400">{{ r.why }}</p>
              <p
                v-if="r.buy && priceOf(r.buy) != null"
                class="tnum text-gray-500"
              >
                {{ buyOf(r.buy) }}, about {{ fmtEx(priceOf(r.buy)!) }}
              </p>
              <template v-if="r.find && found[key(r)]">
                <p v-if="found[key(r)].error" class="text-red-400">
                  {{ found[key(r)].error }}
                </p>
                <template v-else-if="found[key(r)].result">
                  <p
                    v-if="!found[key(r)].result!.offers.length"
                    class="text-gray-300"
                  >
                    Nothing under {{ cfg.budgetEx }} exalted right now.
                  </p>
                  <p
                    v-for="o in found[key(r)].result!.offers.slice(0, 3)"
                    :key="o.id"
                    class="tnum mt-1 flex gap-2"
                    data-test="ask-offer"
                  >
                    <span class="w-20 shrink-0 text-gray-100"
                      >{{ num(o.priceAmount) }} {{ o.priceCurrency }}</span
                    >
                    <span class="min-w-0 flex-1 text-gray-400">{{
                      o.mods.join(", ")
                    }}</span>
                    <span
                      class="w-40 shrink-0 text-right"
                      :class="
                        both(o.brings) > 0 ? 'text-green-400' : 'text-gray-500'
                      "
                      >{{ sayGain(o.brings) }}</span
                    >
                  </p>
                  <button
                    class="btn mt-1"
                    @click="open(found[key(r)].result!.link)"
                  >
                    See all {{ found[key(r)].result!.total }} on the trade site
                    <i class="fas fa-external-link-alt text-xs" />
                  </button>
                </template>
              </template>
            </div>
            <span v-if="r.effect" class="tnum w-28 shrink-0 text-right sm:w-56">
              <span class="block text-green-400">{{ r.effect }}</span>
              <span v-if="r.costs" class="block text-gray-400">{{
                r.costs
              }}</span>
            </span>
            <button
              v-if="r.find && !ssf"
              class="btn shrink-0 self-start"
              :disabled="searching"
              :title="`For your ${inText(r.find.slot)}, within your budget`"
              data-test="ask-find"
              @click="look(r)"
            >
              {{ found[key(r)]?.busy ? "Looking…" : "Find one" }}
            </button>
          </li>
        </ul>
        <button
          v-if="g.rest"
          class="mt-1 text-gray-400 underline hover:text-gray-100"
          @click="wide.add(g.where)"
        >
          Show {{ g.rest }} more
        </button>
        <p
          v-if="g.where === 'Passive tree' && g.shown.some((r) => r.effect)"
          class="mt-1 text-gray-500"
        >
          No points left? Points to move, on the Passive tree page, finds some
          that do little where they are.
        </p>
      </section>

      <section v-if="fixes.length" data-test="ask-steps">
        <h3 class="font-poe-sc text-lg text-gray-100">
          Already on your list under What to fix
        </h3>
        <p v-for="s in fixes" :key="s.id" class="text-gray-300">
          {{ s.title
          }}<template v-if="s.does >= 0.005"
            >, {{ signed(s.does) }} survival</template
          >
        </p>
      </section>

      <p class="flex flex-wrap gap-2">
        <button
          v-for="[name, to] in now.trouble.links"
          :key="name"
          class="btn"
          @click="go(to)"
        >
          {{ name }}
        </button>
        <button class="btn" data-test="ask-again" @click="ask('')">
          Something else
        </button>
      </p>

      <why-box v-if="opened" title="How this is worked out">
        <p>
          Each change is tried by itself on your whole build, with the rules of
          Path of Building, while you keep using
          {{ skill ? nameOf(skill) : "your main skill" }}. Two together do less
          or more than their numbers added up.
        </p>
        <p>
          Mods are counted at an ordinary roll for your level, as if one more
          were on your gear. What a fight brings, such as kills, flasks and
          charges, is only in it where your build code says so.
        </p>
      </why-box>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed, reactive, shallowReactive, shallowRef, watch } from "vue";
import { whyFailed } from "@/web/price-check/trade/common";
import ItemArt from "../ui/ItemArt.vue";
import { AppConfig } from "../Config";
import { useLeagues } from "../background/Leagues";
import AskBox from "./AskBox.vue";
import {
  aboutOf,
  answerFor,
  firstOf,
  type Near,
  type Row,
  skillFor,
} from "./answer";
import { loadCraftData, type RawMod, rawMods } from "./craft";
import {
  engine,
  nameOf,
  pickSkill,
  sayTrouble,
  skillsOf,
  safeOnes,
  supportsFor,
  vitalsOf,
} from "./full-damage";
import { both, sayGain, signed } from "./gains";
import { buyOf, worthHaving } from "./gems";
import { go, wanted } from "./nav";
import { shop } from "./shop";
import { playOf } from "./style";
import { inText } from "./suggest";
import { nearPoints } from "./tree";
import { hear, nameOfTrouble, TROUBLES, WHERE, type Where } from "./troubles";
import { type Found, useOffers } from "./use-offers";
import { useTree } from "./use-tree";
import { num, useMoney } from "./useMoney";
import WhyBox from "./WhyBox.vue";

const cfg = computed(() => AppConfig().gloam);
const { fmtEx, itemEx } = useMoney();
const { steps, lives } = useOffers();
const priceOf = (support: string) => itemEx(buyOf(support));
const open = (link: string) => window.open(link);
const toFix = () => go({ tab: "character", view: "fix" });

// ------------------------------------------------------------ the question
const picked = shallowRef("");
const wide = reactive(new Set<Where>());
function ask(text: string) {
  wanted.ask = text;
}
watch(
  () => wanted.ask,
  () => {
    picked.value = "";
    wide.clear();
  },
);
const heard = computed(() => hear(wanted.ask));
const now = computed(
  () =>
    heard.value.find((h) => h.trouble.id === picked.value) ?? heard.value[0],
);
const others = computed(() =>
  heard.value.filter((h) => h !== now.value).slice(0, 3),
);

// ---------------------------------------------------- what it is worked out on
const mods = shallowRef<RawMod[]>([]);
const tree = useTree();
watch(
  now,
  (h) => {
    if (!h) return;
    tree.open().catch((e) => console.warn("No tree", e));
    loadCraftData()
      .then(() => (mods.value = rawMods()))
      .catch((e) => console.warn("No list of mods", e));
  },
  { immediate: true },
);
/** the engine starts only for a question */
const opened = computed(() =>
  now.value && cfg.value.character ? skillsOf(cfg.value) : undefined,
);
const main = computed(() => pickSkill(opened.value?.skills ?? [], cfg.value));
/** what a skill uses up, for questions about that; undefined: not known yet */
const spending = computed(() => {
  const id = now.value?.trouble.id;
  const key = { mana: "spend", cooldown: "cooldown", lasts: "lasts" } as const;
  return id && id in key ? key[id as keyof typeof key] : null;
});
const skill = computed(() => {
  const key = spending.value;
  return skillFor(
    wanted.ask,
    opened.value?.skills ?? [],
    cfg.value,
    main.value,
    (s) => (key ? (vitalsOf(cfg.value, s)?.[key] ?? undefined) : 1),
    key === "cooldown",
  );
});
const supports = computed(() => {
  if (!now.value?.trouble.allSupports || !skill.value) return undefined;
  const all = supportsFor(cfg.value, skill.value);
  return all === undefined
    ? undefined
    : worthHaving(safeOnes(cfg.value, skill.value, all ?? []))
        .filter((s) => !s.lineage)
        .slice(0, 5)
        .map((s) => s.name);
});
/** so many points are tried, the closest first */
const MOST = 16;
const near = computed((): Near[] => {
  const data = tree.data.value;
  const mine = cfg.value.myTree?.spec;
  const h = now.value;
  const fits = h?.trouble.tree?.(aboutOf(cfg.value, h));
  if (!data || !mine || !fits) return [];
  return nearPoints(data, mine, 6, 400)
    .filter((p) => data.nodes.get(p.goal)!.kind !== "k")
    .map((p) => ({ ...p, ...tree.about(p.goal) }))
    .filter((p) => p.stats.some((l) => fits.test(l)))
    .slice(0, MOST);
});
const answer = computed(() =>
  now.value
    ? answerFor({
        cfg: cfg.value,
        heard: now.value,
        opened: opened.value,
        skill: skill.value,
        vitals: (what) =>
          skill.value ? vitalsOf(cfg.value, skill.value, what) : undefined,
        near: near.value,
        mods: mods.value,
        supports: supports.value,
        steps: steps.value,
        aside: !!spending.value && skill.value?.name !== main.value?.name,
      })
    : { now: [], rows: [], waiting: 0 },
);
const first = computed(() => firstOf(answer.value.rows));
/** rows of each kind before the rest unfolds */
const FEW = 5;
const groups = computed(() =>
  WHERE.flatMap((where) => {
    const rows = answer.value.rows.filter((r) => r.where === where);
    if (!rows.length) return [];
    const all = wide.has(where) || rows.length <= FEW + 1;
    const shown = all ? rows : rows.slice(0, FEW);
    return [{ where, shown, rest: rows.length - shown.length }];
  }),
);
const fixes = computed(() => {
  const about = now.value?.trouble.steps;
  if (!about) return [];
  const said = new Set(answer.value.rows.map((r) => r.id));
  return (
    steps.value
      .filter((s) => about.test(s.id) && !said.has(s.id))
      // one the engine found no damage in
      .filter((s) => !now.value!.trouble.damageMods || s.more === undefined)
      .slice(0, 4)
      .map((s) => ({ ...s, does: lives.value[s.id] ?? 0 }))
  );
});

// ------------------------------------------------ a search, on a press only
const ssf = computed(() => playOf(cfg.value).ssf);
const leagues = useLeagues();
const found = shallowReactive<Record<string, Found>>({});
const key = (r: Row) => `${cfg.value.charId}/${r.id}`;
const searching = computed(() => Object.values(found).some((f) => f.busy));
async function look(r: Row) {
  const at = key(r);
  const league = leagues.selectedId.value;
  if (!league) {
    found[at] = {
      busy: false,
      error: "The league list has not loaded. Check your connection.",
    };
    return;
  }
  found[at] = { busy: true };
  try {
    found[at] = { busy: false, result: await shop(r.find!, cfg.value, league) };
  } catch (e) {
    found[at] = { busy: false, error: whyFailed(e) };
  }
}
</script>

<style lang="postcss" module>
.pick {
  @apply rounded border border-gray-700 px-2 py-0.5 text-gray-300;
  &:hover {
    @apply border-ember-600 text-gray-100;
  }
}
.row {
  @apply flex gap-3 border-t border-gray-700 py-2;
}
</style>
