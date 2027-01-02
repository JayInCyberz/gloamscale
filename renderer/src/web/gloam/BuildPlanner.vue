<template>
  <div class="flex flex-col gap-4" data-test="planner">
    <p v-if="failed" class="text-red-400">
      The item tables could not be loaded.
      <button class="btn ml-1" @click="open">Try again</button>
    </p>
    <p v-else-if="!ready" class="text-gray-400">Loading the item tables.</p>

    <template v-else>
      <build-pick v-if="!starting" @opened="slotName = ''" />
      <header
        v-if="guide && !starting"
        class="flex flex-wrap items-center gap-x-4 gap-y-2"
      >
        <input
          :value="guide.name"
          :size="Math.max(8, guide.name.length)"
          class="font-poe-sc min-w-0 bg-transparent text-xl text-gray-100"
          aria-label="Name of the build"
          @change="rename(valueOf($event))"
        />
        <span class="text-gray-400">
          {{ guide.ascendancy || guide.className }}, level
          <input
            :value="level"
            type="number"
            min="1"
            max="100"
            class="w-16"
            :class="$style.field"
            aria-label="Level of the build"
            @change="setLevel(Number(valueOf($event)))"
          />
        </span>
        <label v-if="guide.gearSets.length > 1" class="text-gray-400"
          >Gear
          <select
            v-model.number="guide.gearPick"
            :class="$style.field"
            @change="saveConfig()"
          >
            <option v-for="(s, i) in guide.gearSets" :key="i" :value="i">
              {{ s.title }}
            </option>
          </select></label
        >
        <label v-if="guide.skillSets.length > 1" class="text-gray-400"
          >Skills
          <select
            v-model.number="guide.skillPick"
            :class="$style.field"
            @change="saveConfig()"
          >
            <option v-for="(s, i) in guide.skillSets" :key="i" :value="i">
              {{ s.title }}
            </option>
          </select></label
        >
        <span class="flex-1" />
        <button class="btn" data-test="planner-why" @click="explain">
          Why it works
        </button>
        <button class="btn" data-test="planner-export" @click="copyCode">
          {{ copied || "Copy as Path of Building code" }}
        </button>
        <button class="btn" data-test="planner-other" @click="starting = true">
          New build
        </button>
      </header>

      <section v-else :class="$style.starts" data-test="planner-start">
        <div>
          <h3>Paste a build</h3>
          <p>
            A Path of Building code, a pobb.in or poe.ninja link, or a guide
            page on maxroll or poebuilds.cc.
          </p>
          <textarea
            v-model="text"
            rows="2"
            spellcheck="false"
            class="w-full"
            :class="$style.field"
            aria-label="Build code or link"
            data-test="planner-code"
          />
          <div class="mt-1 flex flex-wrap gap-2">
            <button
              class="btn-main"
              :disabled="busy || full || !text.trim()"
              data-test="planner-read"
              @click="paste(text)"
            >
              {{ busy ? "Reading" : "Open it" }}
            </button>
            <button
              v-if="shadow"
              class="btn"
              :disabled="busy || full"
              @click="paste(GUIDE.link, GUIDE.name)"
            >
              SiahZ's Eclipse build
            </button>
          </div>
          <copied-wait :copying="copying" />
          <p v-if="error" class="text-red-400">{{ error }}</p>
        </div>
        <div>
          <h3>Start from your character</h3>
          <template v-if="cfg.character?.code">
            <p>
              A copy of what you wear and use now. Change it piece by piece into
              what you want.
            </p>
            <button
              class="btn-main"
              :disabled="busy || full"
              data-test="planner-mine"
              @click="run(fromMine)"
            >
              Copy my {{ cfg.character.ascendancy || cfg.character.className }}
            </button>
          </template>
          <p v-else>
            Read in your character first, under
            <button
              class="text-ember-400 hover:underline"
              @click="go({ tab: 'character', view: 'fix' })"
            >
              What to fix</button
            >.
          </p>
        </div>
        <div>
          <h3>Start from nothing</h3>
          <div class="flex flex-wrap gap-2">
            <select
              v-model="cls"
              :class="$style.field"
              aria-label="Class"
              data-test="planner-class"
            >
              <option v-for="c in CLASSES" :key="c">{{ c }}</option>
            </select>
            <select v-model="asc" :class="$style.field" aria-label="Ascendancy">
              <option value="">No ascendancy yet</option>
              <option v-for="a in KITS[cls].ascendancies" :key="a">
                {{ a }}
              </option>
            </select>
          </div>
          <label class="mt-1 flex items-center gap-2 text-gray-300">
            <input v-model="filled" type="checkbox" />
            Fill the gear with the best rares for the class
          </label>
          <button
            class="btn-main mt-1"
            :disabled="busy || full"
            data-test="planner-new"
            @click="run(blank)"
          >
            Make a build
          </button>
        </div>
        <div v-if="shelf.length">
          <h3>Your other builds</h3>
          <ul>
            <li
              v-for="p in shelf"
              :key="buildId(p.guide)"
              class="flex items-center gap-2 py-0.5"
            >
              <span class="min-w-0 flex-1 truncate text-gray-300">
                {{ fullName(p.guide) }}
              </span>
              <button
                class="btn"
                :aria-label="`Delete ${p.guide.name}`"
                data-test="build-drop"
                @click="drop(p)"
              >
                {{
                  sure === buildId(p.guide) ? "Press again to delete" : "Delete"
                }}
              </button>
            </li>
          </ul>
        </div>
        <p v-if="full" class="text-ember-400" :class="$style.wide">
          {{ SHELF + 1 }} builds is the most a character can have. Delete one to
          make room.
        </p>
        <p v-if="guide" class="text-gray-400" :class="$style.wide">
          {{ guide.name }} stays saved, with its passive tree and its loot
          filter.
          <button class="btn ml-1" @click="starting = false">Cancel</button>
        </p>
      </section>

      <template v-if="guide && !starting">
        <p v-if="old" class="text-ember-400" data-test="planner-old">
          This build was read by an older version, which kept no item mods.
          <button
            v-if="cfg.follow"
            class="btn ml-1"
            :disabled="busy"
            @click="reload"
          >
            {{ busy ? "Reading" : "Read it again" }}
          </button>
          <template v-else>Paste its code again to see them.</template>
          <span v-if="error" class="block text-red-400">{{ error }}</span>
        </p>
        <copied-wait :copying="copying" />
        <p class="text-gray-400" data-test="planner-filter">
          {{ filterText }}
          <button
            class="text-ember-400 hover:underline"
            @click="go({ tab: 'loot' })"
          >
            Loot filter
          </button>
        </p>
        <nav class="flex gap-2" role="tablist">
          <button
            v-for="t in TABS"
            :key="t.id"
            role="tab"
            :aria-selected="tab === t.id"
            :class="[$style.tab, { [$style.on]: tab === t.id }]"
            :data-test="`planner-${t.id}`"
            @click="tab = t.id"
          >
            {{ t.name }}
          </button>
        </nav>

        <div v-if="tab === 'gear'" :class="$style.gear">
          <div class="flex flex-col gap-3">
            <div class="flex gap-2">
              <button
                v-for="s in STAGES"
                :key="s.id"
                :class="[$style.stage, { [$style.on]: stage === s.id }]"
                :aria-pressed="stage === s.id"
                :title="s.hint"
                :data-test="`stage-${s.id}`"
                @click="stage = s.id"
              >
                {{ s.name }}
              </button>
            </div>
            <paper-doll
              :cards="cards"
              :marks="marks"
              :selected="slotName"
              :hands="hands"
              :sets="sets"
              @pick="slotName = $event"
              @hands="hands = $event"
            />
            <section v-if="totals" data-test="totals">
              <h4 class="font-poe-sc text-lg text-gray-100">
                With all of it on, against now
              </h4>
              <table class="tnum w-full">
                <tr v-for="t in totals" :key="t.name">
                  <td class="text-gray-400">{{ t.name }}</td>
                  <td class="text-right" :class="t.tone">{{ t.value }}</td>
                </tr>
              </table>
              <p v-if="rough" class="text-gray-400" data-test="totals-rough">
                The damage is a rough guess for a few seconds, until the app has
                worked it out on your whole build.
              </p>
            </section>
            <p
              v-else-if="stage !== 'now' && !comparable"
              class="max-w-md text-gray-400"
            >
              {{
                cfg.worn.length
                  ? "Your character is another class, so the two aren't compared."
                  : "Read in your character under What to fix, and this shows what the gear would change for you."
              }}
            </p>
            <p
              v-if="plannedHit"
              class="tnum text-gray-300"
              data-test="planned-hit"
            >
              The whole build does {{ num(Math.round(plannedHit.total)) }}
              {{ plannedHit.once ? "a use" : "a second" }} with
              {{ plannedHit.name
              }}<template v-if="yourHit && comparable"
                >. You do {{ num(Math.round(yourHit.total)) }} with
                {{ yourHit.name }}</template
              >.
            </p>
            <p
              v-if="plannedShort.length"
              class="max-w-xl text-ember-400"
              data-test="planned-short"
            >
              At level {{ level }}: {{ plannedShort.join(" ") }} The damage
              above counts it as working. Filling slots with the best rares
              rolls the missing attribute on them first.
            </p>
            <p
              v-if="plannedHolds.length"
              class="tnum max-w-xl text-gray-300"
              data-test="planned-holds"
            >
              {{ plannedHolds.join(" ") }}
            </p>
          </div>

          <slot-plan
            v-if="slotName"
            :slot-name="slotName"
            @close="slotName = ''"
          />
          <section v-else class="flex flex-col gap-3" data-test="road">
            <div class="flex flex-wrap items-center gap-3">
              <h3 class="font-poe-sc mr-auto text-xl text-gray-100">
                What to get next
              </h3>
              <button class="btn" data-test="fill-empty" @click="fillBest()">
                Fill empty slots with the best rares
              </button>
            </div>
            <p v-if="!road.length" class="text-gray-300">
              {{
                gear.length
                  ? "You wear everything this build asks for."
                  : "No gear in this build yet. Fill it, or press a slot to choose."
              }}
            </p>
            <template v-else>
              <p class="text-gray-400">
                {{
                  comparable
                    ? "The piece that helps you most comes first. Press one to see what to pay, how to craft it and when to stop."
                    : "Press a piece to see what to pay, how to craft it and when to stop."
                }}
              </p>
              <ol>
                <li v-for="r in road" :key="r.slot">
                  <button
                    :class="$style.road"
                    data-test="road-step"
                    @click="slotName = r.slot"
                  >
                    <item-art
                      :named="
                        r.card.rarity === 'Unique' ? r.card.name : r.card.base
                      "
                      :rarity="r.card.rarity"
                      :size="2.6"
                    />
                    <span class="min-w-0 flex-1">
                      <span class="block text-gray-100"
                        >{{ r.slot }}: {{ r.name
                        }}<span v-if="r.needs" class="text-gray-400"
                          >, from level {{ r.needs }}</span
                        ><span
                          v-if="r.lacks"
                          class="text-ember-400"
                          data-test="road-lacks"
                          >, needs {{ r.lacks }}</span
                        ></span
                      >
                      <span class="block text-gray-400">{{ r.about }}</span>
                    </span>
                    <span class="tnum shrink-0 text-right">
                      <span
                        v-if="r.gain"
                        class="block"
                        :class="
                          both(r.gain) > 0 ? 'text-green-400' : 'text-gray-400'
                        "
                        >{{ sayGain(r.gain) }}</span
                      >
                      <span v-if="r.ex" class="text-gray-400"
                        >about {{ fmtEx(r.ex) }}</span
                      >
                    </span>
                  </button>
                </li>
              </ol>
              <p
                v-if="road.some((r) => r.gain && both(r.gain) < 0)"
                class="mt-1 text-gray-400"
              >
                A minus means it makes you weaker on its own today. Such a piece
                pays once the skills and gear it is made for are in, so get it
                last.
              </p>
            </template>
            <p v-if="gearSet?.unread.length" class="text-ember-400">
              Could not read from the build: {{ gearSet.unread.join(", ") }}.
            </p>
          </section>
        </div>
        <skill-plan v-else-if="tab === 'skills'" />
        <tree-plan v-else />
      </template>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, shallowRef, watch } from "vue";
import ItemArt from "@/web/ui/ItemArt.vue";
import { AppConfig, saveConfig } from "../Config";
import { hitsIn } from "./aim";
import { attrsShort } from "./build";
import { statsNow } from "./char-sheet";
import type { GuideBuild, SavedPlan } from "./config";
import { engine, meOf } from "./full-damage";
import { both, gainOf, sayGain, signed } from "./gains";
import { CLASSES, KITS } from "./kit";
import { go } from "./nav";
import PaperDoll from "./PaperDoll.vue";
import {
  asWorn,
  type Card,
  cardOfPiece,
  cardOfWorn,
  type Hands,
  SLOTS,
  spotsFor,
} from "./planner";
import { baseOf, uniqueNamed } from "./pieces";
import { classNow } from "./profiles";
import BuildPick from "./BuildPick.vue";
import { buildId, buildNow, SHELF } from "./builds";
import SkillPlan from "./SkillPlan.vue";
import SlotPlan from "./SlotPlan.vue";
import TreePlan from "./TreePlan.vue";
import { num, useMoney } from "./useMoney";
import { type Stage, usePlanner } from "./use-planner";
import { CopyFirst } from "./pob";
import { useCopied } from "./use-copied";
import CopiedWait from "./CopiedWait.vue";
import { GUIDE, useTree } from "./use-tree";
import { whose } from "./why-whose";

function explain() {
  whose.value = "guide";
  go({ tab: "character", view: "why" });
}

/** Make a build or paste one, see it as in the game, and get it piece by piece */
const cfg = computed(() => AppConfig().gloam);
const { fmtEx } = useMoney();
const { read, fillIn, PobError } = useTree();
const {
  ready,
  failed,
  open,
  guide,
  gear,
  gearSet,
  level,
  old,
  plannedHit,
  plannedShort,
  plannedHolds,
  plannedRes,
  yourHit,
  pieceIn,
  wornIn,
  usesHands,
  aims,
  pieceAt,
  comparable,
  wearing,
  fillBest,
  setLevel,
  fromMine,
  fromNothing,
  forget,
  rename,
  exportCode,
  uniqueEx,
} = usePlanner();
onMounted(open);

const valueOf = (e: Event) => (e.target as HTMLInputElement).value;
const shelf = computed(() => cfg.value.planner.shelf);
const shadow = computed(() => ["", "Shadow"].includes(classNow(cfg.value)));

// ------------------------------------------------------------ whole builds
/** a build named by the app has its class in the name already */
const fullName = (g: GuideBuild) => {
  const cls = g.ascendancy || g.className;
  return g.name.includes(cls) ? g.name : `${g.name}, ${cls}`;
};
const starting = shallowRef(false);
const text = shallowRef("");
const busy = shallowRef(false);
const error = shallowRef("");
const cls = shallowRef(classNow(cfg.value) || "Shadow");
const asc = shallowRef("");
watch(cls, () => (asc.value = ""));
const filled = shallowRef(true);
const copying = useCopied();
/** `withCode`: the same with the code you copied, for a build on poe.ninja */
async function run(
  what: () => Promise<unknown>,
  withCode?: (code: string) => Promise<unknown>,
): Promise<void> {
  copying.stop();
  busy.value = true;
  error.value = "";
  try {
    await what();
    starting.value = false;
    slotName.value = "";
    text.value = "";
  } catch (e) {
    if (e instanceof CopyFirst && withCode) {
      return copying.start(e.link, (code) => run(() => withCode(code)));
    }
    error.value =
      e instanceof PobError ? e.message : "This build could not be read.";
  } finally {
    busy.value = false;
  }
}
const paste = (code: string, name?: string) =>
  run(
    () => read(code, "guide", name),
    (copied) => read(copied, "guide", name, code),
  );
const reload = () => run(() => fillIn(), fillIn);
async function blank() {
  await fromNothing(cls.value, asc.value, level.value);
  if (filled.value) fillBest();
}
const full = computed(() => shelf.value.length >= SHELF);
/** a build can be hours of work, so one press is not enough */
const sure = shallowRef("");
function drop(p: SavedPlan) {
  const id = buildId(p.guide);
  if (sure.value === id) forget(p);
  sure.value = sure.value === id ? "" : id;
}
const filterText = computed(() => {
  const { filterOf, autoLoot, loot, charId } = cfg.value;
  if (!filterOf)
    return "This build keeps its own loot filter settings. Save the filter once, and it follows the build you open.";
  if (filterOf.char === charId && filterOf.build === buildNow(cfg.value))
    return "The filter in your game's folder is the one for this build.";
  if (loot.failed) return "The filter for this build could not be written.";
  return autoLoot
    ? "The filter for this build is written as soon as the overlay runs and has prices."
    : "The filter in your game's folder is for another build. Save it again to change it.";
});
const copied = shallowRef("");
async function copyCode() {
  try {
    await navigator.clipboard.writeText(await exportCode());
    copied.value = "Copied";
  } catch {
    copied.value = "Could not copy it";
  }
  setTimeout(() => (copied.value = ""), 3000);
}

// ------------------------------------------------------------ the gear
type Tab = "gear" | "skills" | "tree";
const TABS: Array<{ id: Tab; name: string }> = [
  { id: "gear", name: "Gear" },
  { id: "skills", name: "Skills" },
  { id: "tree", name: "Passive tree" },
];
const tab = shallowRef<Tab>("gear");
const STAGES: Array<{ id: Stage; name: string; hint: string }> = [
  { id: "now", name: "On you now", hint: "What you wear" },
  {
    id: "way",
    name: "On the way",
    hint: "Fewer of the mods, at lower tiers: what to wear until the real ones",
  },
  { id: "goal", name: "The goal", hint: "The build with everything on" },
];
const stage = shallowRef<Stage>("goal");
const slotName = shallowRef("");
const hands = shallowRef<Hands>("I");
const sets = computed(() =>
  (["I", "II", "III"] as Hands[]).filter((n) => n === "I" || usesHands(n)),
);
watch(
  () => cfg.value.charId,
  () => {
    slotName.value = "";
    starting.value = false;
    hands.value = "I";
    error.value = "";
  },
);

const cardAt = (slot: string, at: Stage): Card | null => {
  if (at === "now") {
    const w = wornIn(slot);
    return w ? cardOfWorn(w) : null;
  }
  const p = pieceAt(slot, at);
  return p ? cardOfPiece(p) : null;
};
const cards = computed(() =>
  Object.fromEntries(
    spotsFor(hands.value).map(({ slot }) => [slot, cardAt(slot, stage.value)]),
  ),
);
/** how many of the mods of the goal are on what you wear */
function progress(slot: string) {
  const goal = pieceIn(slot);
  const worn = wornIn(slot);
  if (!goal || !worn) return null;
  if (goal.rarity === "Unique") {
    const done = worn.name === goal.name;
    return { has: done ? 1 : 0, of: 1, done };
  }
  const aim = aims.value.get(slot);
  if (!aim?.mods.length) return null;
  const rung = { id: "best" as const, need: aim.mods.length, share: 0.9 };
  const has = hitsIn(
    aim.mods,
    rung,
    worn.base ?? aim.base,
    aim.itemClass,
    cardOfWorn(worn).explicits,
  ).length;
  return { has, of: aim.mods.length, done: has >= aim.mods.length };
}
const marks = computed(() => {
  const out: Record<string, { text: string; done: boolean; say: string }> = {};
  for (const { slot } of spotsFor(hands.value)) {
    const p = progress(slot);
    if (!p || (p.of === 1 && !p.done)) continue;
    out[slot] = {
      text: p.done ? "✓" : `${p.has}/${p.of}`,
      done: p.done,
      say: p.done
        ? "you wear it"
        : `what you wear has ${p.has} of its ${p.of} mods`,
    };
  }
  return out;
});

const allOn = computed(() => wearing(stage.value));
/** the engine is still at it, and what shows is the guess from the lines alone */
const rough = computed(
  () => engine.busy && allOn.value?.damage != null && !allOn.value.whole,
);
const totals = computed(() => {
  const w = allOn.value;
  if (!w) return null;
  const share = (name: string, n: number | null) =>
    n == null
      ? []
      : [
          {
            name,
            value: signed(n),
            tone:
              n > 0.0005
                ? "text-green-400"
                : n < -0.0005
                  ? "text-red-400"
                  : "text-gray-300",
          },
        ];
  return [
    ...share("Damage", w.damage),
    ...share("Survival", w.survival),
    ...w.res
      .map((r) => ({
        ...r,
        // the whole build has its own tree too, so its own numbers go first
        to:
          r.from != null && stage.value === "goal" && plannedRes.value
            ? plannedRes.value[r.el]
            : r.to,
      }))
      .filter((r) => r.to != null)
      .map((r) => ({
        name: `${r.el[0].toUpperCase()}${r.el.slice(1)} resistance`,
        value:
          Math.round(r.from!) === Math.round(r.to!)
            ? `${Math.round(r.to!)}%, the same`
            : `${Math.round(r.from!)}% to ${Math.round(r.to!)}%`,
        tone:
          Math.min(75, r.to!) >= Math.min(75, r.from!)
            ? "text-gray-100"
            : "text-red-400",
      })),
  ];
});

const road = computed(() => {
  const me = meOf(cfg.value);
  return SLOTS.flatMap((slot) => {
    const goal = pieceIn(slot);
    const p = progress(slot);
    if (!goal || p?.done) return [];
    const card = cardOfPiece(goal);
    const unique = goal.rarity === "Unique";
    const w = comparable.value ? asWorn(goal) : null;
    const aim = aims.value.get(slot);
    const found = Object.entries(cfg.value.planner.found).find(
      ([k, f]) => k === `${slot}|best` && Date.now() - f.at < 24 * 3600_000,
    )?.[1];
    const needs = (unique ? uniqueNamed(goal.name) : baseOf(card.base))?.level;
    const asks = baseOf(
      unique ? (uniqueNamed(goal.name)?.base ?? "") : card.base,
    )?.needs;
    const stats = statsNow(cfg.value);
    const lacks = asks
      ? attrsShort(
          { str: asks[0], dex: asks[1], int: asks[2] },
          stats,
          cfg.value.worn.find((x) => x.slot === slot)?.mods,
        )
      : [];
    return [
      {
        slot,
        card,
        name: unique ? card.name : card.base,
        about: unique
          ? card.base
          : aim
            ? `${[...new Set(aim.mods.map((m) => m.label))]
                .slice(0, 4)
                .join(", ")}${p ? `. You have ${p.has} of ${p.of}` : ""}`
            : "",
        gain: w && gainOf(me, slot, w.mods, null, goal.text),
        needs: needs && needs > cfg.value.level ? needs : null,
        lacks: lacks.length
          ? lacks.map((l) => `${l.more} more ${l.name}`).join(" and ")
          : null,
        ex: unique ? uniqueEx(goal.name) : (found?.ex ?? null),
      },
    ];
  }).sort((a, b) => (b.gain ? both(b.gain) : 0) - (a.gain ? both(a.gain) : 0));
});
</script>

<style lang="postcss" module>
.starts {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 20rem), 1fr));
  @apply gap-x-10 gap-y-6 leading-snug text-gray-300;

  h3 {
    @apply font-poe-sc mb-1 text-lg text-gray-100;
  }
  p {
    @apply mb-2;
  }
}
.wide {
  grid-column: 1 / -1;
}
.gear {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  @apply gap-x-10 gap-y-6;
}
@media (min-width: 1100px) {
  .gear {
    grid-template-columns: max-content minmax(0, 1fr);
  }
}
.tab,
.stage {
  @apply rounded border border-gray-700 bg-gray-800 px-3 py-1.5 leading-none text-gray-400;
  &:hover {
    @apply text-gray-100;
  }
}
.on {
  @apply border-ember-500 bg-gray-700 text-gray-100;
}
.field {
  @apply rounded border border-gray-700 bg-gray-900 px-2 py-1 text-gray-100;
}
.road {
  @apply flex w-full items-center gap-3 border-t border-gray-700 px-1 py-2 text-left leading-snug;
  &:hover {
    @apply bg-gray-800;
  }
}
</style>
