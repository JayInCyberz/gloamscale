<template>
  <div class="flex flex-col gap-4" data-test="slot-plan">
    <div class="flex flex-wrap items-center gap-2">
      <h3 class="font-poe-sc mr-auto text-xl text-gray-100">{{ slotName }}</h3>
      <button class="btn" @click="emit('close')">All pieces</button>
      <button class="btn" data-test="aim-edit" @click="editing = !editing">
        {{ goal ? "Change the aim" : "Choose what to aim for" }}
      </button>
      <button v-if="goal" class="btn" @click="setPiece(slotName, null)">
        Take it out
      </button>
    </div>

    <aim-editor
      v-if="editing"
      :slot-name="slotName"
      @set="setPiece(slotName, $event)"
      @done="editing = false"
    />

    <div v-if="worn || goal" :class="$style.pair">
      <section>
        <h4 class="font-poe-sc text-lg text-gray-100">On you now</h4>
        <item-card v-if="worn" :card="cardOfWorn(worn)" />
        <p v-else class="text-gray-500">Nothing the app knows of.</p>
      </section>
      <section v-if="goal">
        <h4 class="font-poe-sc text-lg text-gray-100">What you are after</h4>
        <item-card :card="cardOfPiece(goal)">
          This build was read by an older version, which kept no mods. Load it
          again to see them.
        </item-card>
        <p v-if="brings" class="mt-1 text-center" data-test="goal-brings">
          <span :class="tone(brings)">{{ sayGain(brings) }}</span>
        </p>
      </section>
    </div>
    <p v-if="!goal && !editing" class="text-gray-300">
      The build has nothing here yet.
    </p>

    <!-- a unique is bought as it is -->
    <section v-if="goal && isUnique" data-test="unique-plan">
      <h4 class="font-poe-sc text-lg text-gray-100">{{ goal.name }}</h4>
      <p v-if="wearsIt" class="text-green-400">You wear it already.</p>
      <template v-else>
        <p class="text-gray-300">
          <template v-if="ssf"
            >A unique can't be crafted, so it has to drop.</template
          >
          <template v-else-if="uniquePrice"
            >Buy it, about {{ fmtEx(uniquePrice) }} on poe.ninja. A unique can't
            be crafted. Only its rolls differ, so take a cheap one first: a
            better roll later is a small step.</template
          >
          <template v-else
            >poe.ninja has no price for it, so few are sold. Price check it on
            the trade site before you save up.</template
          >
        </p>
        <button
          v-if="uniquePrice && !ssf"
          class="btn mt-1"
          :disabled="has(goal.name)"
          @click="saveUnique"
        >
          {{ has(goal.name) ? "On your goals" : "Save up for it" }}
        </button>
      </template>
    </section>

    <section v-if="goal && steps.length" data-test="ladder">
      <h4 class="font-poe-sc text-lg text-gray-100">
        {{ aim?.until ? `Until you have ${aim.until}` : "The way there" }}
      </h4>
      <div class="mb-3 flex flex-wrap gap-2" role="tablist">
        <button
          v-for="(s, i) in steps"
          :key="s.id"
          role="tab"
          :aria-selected="s.id === step?.id"
          :class="[$style.step, { [$style.on]: s.id === step?.id }]"
          :data-test="`step-${s.id}`"
          @click="picked = s.id"
        >
          <span class="text-gray-100">{{ i + 1 }}. {{ s.name }}</span>
          <span class="block text-sm text-gray-400">{{ s.about }}</span>
        </button>
      </div>

      <template v-if="step?.id === 'cheap'">
        <p class="text-gray-300">
          The cheapest piece that beats what you wear.
          <template v-if="want"> Look for {{ wantText(want) }}.</template>
        </p>
        <p v-if="ssf" class="mt-1 text-gray-300">
          You play self-found, so make one on the
          <button class="text-ember-400 hover:underline" @click="go(BENCH)">
            Crafting bench</button
          >.
        </p>
        <template v-else>
          <div class="mt-1 flex flex-wrap items-center gap-2">
            <button
              class="btn-main"
              :disabled="busy"
              data-test="cheap-find"
              @click="findCheap"
            >
              {{ busy ? "Looking" : "Find one" }}
            </button>
            <span class="tnum text-gray-400"
              >up to {{ fmtEx(cfg.budgetEx) }}, or
              <button class="text-ember-400 hover:underline" @click="go(BENCH)">
                craft one
              </button></span
            >
          </div>
          <p v-if="said" class="mt-1 text-gray-300">{{ said }}</p>
          <ul v-if="offers.length" class="tnum mt-2">
            <li v-for="o in offers" :key="o.id" :class="$style.offer">
              <span class="w-24 shrink-0 text-gray-100"
                >{{ num(o.priceAmount) }} {{ o.priceCurrency }}</span
              >
              <span class="min-w-0 flex-1 text-gray-400">{{
                o.mods.join(", ")
              }}</span>
              <span class="w-40 shrink-0 text-right" :class="tone(o.brings)">{{
                sayGain(o.brings)
              }}</span>
            </li>
          </ul>
          <button v-if="link" class="btn mt-1" @click="openLink(link)">
            Trade site
          </button>
        </template>
      </template>

      <template v-else-if="aim && rung && verdict">
        <div
          :class="$style.verdict"
          :data-kind="verdict.kind"
          data-test="verdict"
        >
          <p class="text-lg text-gray-100">{{ verdict.title }}</p>
          <p class="text-gray-300">{{ verdict.why }}</p>
        </div>

        <h4 class="font-poe-sc mt-3 text-lg text-gray-100">
          {{
            rung.need === aim.mods.length
              ? "All of these mods"
              : `Any ${rung.need} of these mods`
          }}
        </h4>
        <table class="tnum w-full" :class="$style.table" data-test="aim-mods">
          <tr v-for="m in modRows" :key="m.id">
            <td class="text-gray-100">{{ m.label }}</td>
            <td class="text-gray-400">{{ m.side }}</td>
            <td class="text-gray-400">{{ m.least }}</td>
            <td class="whitespace-nowrap text-right">
              <span v-if="m.have" class="text-green-400">you have it</span>
            </td>
          </tr>
        </table>
        <p
          v-for="b in unmade.bones"
          :key="b.line"
          class="text-gray-400"
          data-test="aim-bone"
        >
          Not counted: {{ b.line }}. Only an Abyss bone brings it, a mod of
          {{ b.lord
          }}{{
            b.omen
              ? `, and ${b.omen} makes sure that one of the three it offers is from that lord`
              : ""
          }}.
        </p>
        <p v-if="unmade.none.length" class="text-gray-400">
          Not counted, because no orb brings it: {{ unmade.none.join(", ") }}.
        </p>

        <div v-if="verdict.kind !== 'have'" :class="$style.pair" class="mt-3">
          <section v-if="!ssf" data-test="buy-side">
            <h4 class="font-poe-sc text-lg text-gray-100">Buy it</h4>
            <template v-if="found">
              <p v-if="found.ex" class="tnum text-2xl text-gray-100">
                {{ found.price }}
              </p>
              <p class="text-gray-400">
                <template v-if="found.ex"
                  >The cheapest of the first ten with
                  {{ found.has.join(", ").toLowerCase() }}.</template
                >
                <template v-else-if="found.total"
                  >{{
                    found.total === 1
                      ? "One listing has the top three mods, but not"
                      : `${num(found.total)} listings have the top three mods, but none of the ten cheapest has`
                  }}
                  {{ rung.need }} that count.</template
                >
                <template v-else>Nobody sells one right now.</template>
                Looked {{ ago(found.at) }}.
              </p>
            </template>
            <p v-else class="text-gray-400">
              One search for the
              {{ Math.min(3, rung.need) }} mods that matter most to you, then
              the ten cheapest are read for the rest.
            </p>
            <p v-if="said" class="text-red-400">{{ said }}</p>
            <div class="mt-1 flex flex-wrap gap-2">
              <button
                class="btn"
                :disabled="busy || !category"
                data-test="aim-find"
                @click="findRung"
              >
                {{ busy ? "Looking" : found ? "Look again" : "Find one" }}
              </button>
              <button v-if="found" class="btn" @click="openLink(found.link)">
                Trade site
              </button>
              <button
                v-if="found?.ex"
                class="btn"
                :disabled="has(goalName)"
                @click="saveRung"
              >
                {{ has(goalName) ? "On your goals" : "Save up for it" }}
              </button>
            </div>
          </section>
          <section data-test="craft-side">
            <h4 class="font-poe-sc text-lg text-gray-100">Craft it</h4>
            <template v-if="craft">
              <p class="tnum text-2xl text-gray-100">
                about {{ fmtEx(craft.ways[0].total) }}
              </p>
              <p class="tnum text-gray-400">
                Until one works, bases included. One try costs
                {{ fmtEx(craft.ways[0].cost + price) }} and works
                {{ roughly(craft.ways[0].chance) }} times.
              </p>
              <p class="tnum mt-1 text-gray-300" data-test="stop-at">
                Bring {{ craft.tries.most }}
                {{ craft.tries.most === 1 ? "base" : "bases" }}. Half of the
                time {{ craft.tries.half }}
                {{ craft.tries.half === 1 ? "is" : "are" }} enough, and four
                times in five {{ craft.tries.most }}
                {{ craft.tries.most === 1 ? "is" : "are" }}. Stop once
                {{ fmtEx(craft.stopAt) }} is gone{{
                  ssf ? "" : ", and buy it instead"
                }}.
              </p>
            </template>
            <p v-else class="text-gray-300">
              {{
                aim.choices.length
                  ? "No way gets there more than 1 in 200 times."
                  : "The app has no list of the mods for this kind of item."
              }}
            </p>
            <label class="mt-1 block text-gray-400"
              >A white {{ aim.base }} costs
              <input
                v-model.lazy.number="basePrice"
                type="number"
                min="0"
                class="w-16"
                :class="$style.field"
              />
              ex</label
            >
          </section>
        </div>

        <template v-if="verdict.kind !== 'have' && craft">
          <h4
            class="font-poe-sc mt-4 flex flex-wrap items-center gap-3 text-lg text-gray-100"
          >
            Craft it, step by step
            <button
              class="btn"
              @click="
                startCraft({
                  name: aim.base,
                  start: price,
                  planned: craft.ways[0].total,
                  orbs: orbsIn(craft.ways[0].steps),
                })
              "
            >
              I'm crafting this, count what it costs
            </button>
          </h4>
          <p class="text-gray-400">
            Begin with a white {{ aim.base }}, item level {{ aim.itemLevel }} or
            more.
          </p>
          <craft-steps
            :steps="craft.ways[0].steps"
            roomy
            :route="craft.route"
            :plan="craft.ways[0]"
          >
            After each orb, read the mods and count how many of the list above
            it has. A tier under the one named doesn't count.
          </craft-steps>
          <h4 class="font-poe-sc mt-3 text-lg text-gray-100">
            When the steps are used up
          </h4>
          <ends-table :ends="craft.ends" :need="rung.need" :ssf="ssf" />
          <craft-ways
            :ways="craft.ways.slice(1).map((w) => ({ ...w, end: w.total }))"
            last="Until one works"
          >
            The one above comes out cheapest, bases and failed tries included.
          </craft-ways>
        </template>

        <section
          v-if="verdict.kind !== 'have' && half && !ssf"
          class="mt-4"
          data-test="half-done"
        >
          <h4 class="font-poe-sc text-lg text-gray-100">
            Or finish one that is half done
          </h4>
          <p class="text-gray-300">
            Look for {{ aOrAn(aim.base) }} with
            {{
              half.has
                .map((m) => m.label)
                .join(", ")
                .toLowerCase()
            }}
            and a free {{ freeSide }}. Finishing it works
            {{ roughly(half.craft.ways[0].chance) }} times and costs
            {{ fmtEx(half.craft.ways[0].cost) }} on average.
            <span v-if="halfWorth" class="text-gray-100"
              >Pay up to {{ fmtEx(halfWorth) }} for it.</span
            >
            <span v-else-if="halfWorth === 0"
              >At today's prices that doesn't pay.</span
            >
          </p>
          <why-box title="How to finish it">
            <craft-steps
              :steps="half.craft.ways[0].steps"
              roomy
              :route="half.craft.route"
              :plan="half.craft.ways[0]"
            >
              Check it with a price check first: it can sell for more as it is.
            </craft-steps>
          </why-box>
        </section>
        <p class="mt-3 text-gray-500">
          The odds are rough: the game doesn't publish them, so they go by what
          players counted. Orb prices are poe.ninja's.
        </p>
      </template>
    </section>

    <section v-if="others.length" data-test="others">
      <h4 class="font-poe-sc text-lg text-gray-100">Uniques that work here</h4>
      <p class="text-gray-400">
        {{
          comparable
            ? "Best for you first, next to what you wear. What only works at times can show less than it gives."
            : "The ones you can wear, cheapest first."
        }}
      </p>
      <ul>
        <li
          v-for="u in allOthers ? others : others.slice(0, 5)"
          :key="u.name"
          :class="$style.offer"
          data-test="other"
        >
          <item-art :named="u.name" rarity="Unique" :size="2.4" />
          <div class="min-w-0 flex-1">
            <p style="color: var(--r-unique)">{{ u.name }}</p>
            <p v-if="u.gain" :class="tone(u.gain)">{{ sayGain(u.gain) }}</p>
            <p class="truncate text-gray-500" :title="u.lines.join('\n')">
              {{ u.lines.join(", ") }}
            </p>
          </div>
          <span class="tnum shrink-0 text-gray-300">{{
            u.ex == null ? "no price" : fmtEx(u.ex)
          }}</span>
          <button class="btn shrink-0" @click="setPiece(slotName, u.piece)">
            Aim for it
          </button>
        </li>
      </ul>
      <button
        v-if="others.length > 5"
        class="mt-1 text-ember-400 hover:underline"
        @click="allOthers = !allOthers"
      >
        {{ allOthers ? "Show fewer" : `Show all ${others.length}` }}
      </button>
    </section>
  </div>
</template>

<script setup lang="ts">
import { computed, shallowRef, watch } from "vue";
import { useNow } from "@vueuse/core";
import ItemArt from "@/web/ui/ItemArt.vue";
import { whyFailed } from "@/web/price-check/trade/common";
import { AppConfig, saveConfig } from "../Config";
import { useLeagues } from "../background/Leagues";
import { fromBones, hitsIn, leastOf } from "./aim";
import { aimKey, findAim } from "./aim-shop";
import AimEditor from "./AimEditor.vue";
import { roughly } from "./craft";
import CraftSteps from "./CraftSteps.vue";
import CraftWays from "./CraftWays.vue";
import EndsTable from "./EndsTable.vue";
import { meOf } from "./full-damage";
import { both, type Gain, gainOf, sayGain } from "./gains";
import ItemCard from "./ItemCard.vue";
import { go, type Place } from "./nav";
import { uniquesFor } from "./pieces";
import {
  asWorn,
  categoryFor,
  cardOfPiece,
  cardOfWorn,
  CRAFT_IF,
  kindIn,
  uniquePiece,
  verdictOf,
} from "./planner";
import { type Offer, shop } from "./shop";
import { type Want, wantIn } from "./suggest";
import { useCraft } from "./use-craft";
import { orbsIn } from "./craft-log";
import { startCraft } from "./use-craft-log";
import { useGoals } from "./use-goals";
import { num, useMoney } from "./useMoney";
import { usePlanner } from "./use-planner";
import WhyBox from "./WhyBox.vue";
import { aOrAn } from "./words";

/** One slot of the build: what is there, what should be, and how to get it */
const props = defineProps<{ slotName: string }>();
const emit = defineEmits<{ (e: "close"): void }>();

const BENCH: Place = { tab: "character", view: "craft" };
const DAY = 24 * 3600_000;
const cfg = computed(() => AppConfig().gloam);
const ssf = computed(() => cfg.value.play.ssf);
const { fmtEx: short, toEx, rates } = useMoney();
/** in exalted like your limits, until it comes to a divine */
const fmtEx = (ex: number) =>
  ex >= (rates().divine ?? Infinity) ? short(ex) : `${num(ex)} ex`;
const { towardFor } = useCraft();
const { add, has } = useGoals();
const leagues = useLeagues();
const { pieceIn, wornIn, aims, setPiece, build, comparable, uniqueEx } =
  usePlanner();

const editing = shallowRef(false);
const goal = computed(() => pieceIn(props.slotName));
const worn = computed(() => wornIn(props.slotName));
const aim = computed(() => aims.value.get(props.slotName));
/** mods of it that no orb brings */
const unmade = computed(() =>
  aim.value
    ? fromBones(aim.value.base, aim.value.rest)
    : { bones: [], none: [] },
);
const isUnique = computed(() => goal.value?.rarity === "Unique");
const wearsIt = computed(() => worn.value?.name === goal.value?.name);
const uniquePrice = computed(() => goal.value && uniqueEx(goal.value.name));

const tone = (g: Gain) =>
  both(g) > 0.0005
    ? "text-green-400"
    : both(g) < -0.0005
      ? "text-red-400"
      : "text-gray-400";
const me = computed(() => meOf(cfg.value));
const brings = computed(() => {
  if (!comparable.value || !goal.value) return null;
  const w = asWorn(goal.value);
  return w && gainOf(me.value, props.slotName, w.mods, null, goal.value.text);
});

// ------------------------------------------------------------ the steps
type StepId = "cheap" | "good" | "best";
const want = computed(() => wantIn(props.slotName, cfg.value));
const steps = computed(() => {
  const out: Array<{ id: StepId; name: string; about: string }> = [];
  if (want.value && !wearsIt.value)
    out.push({
      id: "cheap",
      name: "Stand-in",
      about: "cheap, and better than what you wear",
    });
  for (const r of aim.value?.rungs ?? [])
    out.push(
      r.id === "good"
        ? {
            id: r.id,
            name: "On the way",
            about: `${r.need} of the mods, tiers can be lower`,
          }
        : {
            id: r.id,
            name: aim.value!.until ? "The best rare" : "The real one",
            about: `all ${r.need} mods at their tiers`,
          },
    );
  return out;
});
const picked = shallowRef<StepId | null>(null);
/** the first step you don't have yet */
const step = computed(
  () =>
    steps.value.find((s) => s.id === picked.value) ??
    steps.value.find((s) => s.id === "good" && !reached("good")) ??
    steps.value.find((s) => s.id === "best") ??
    steps.value[0],
);
const rung = computed(() =>
  aim.value?.rungs.find((r) => r.id === step.value?.id),
);
/** the mods you want that are on what you wear */
function mineIn(id: StepId) {
  const a = aim.value;
  const r = a?.rungs.find((x) => x.id === id);
  if (!a || !r || !worn.value) return [];
  const card = cardOfWorn(worn.value);
  return hitsIn(
    a.mods,
    r,
    worn.value.base ?? a.base,
    a.itemClass,
    card.explicits,
  );
}
const reached = (id: StepId) => {
  const r = aim.value?.rungs.find((x) => x.id === id);
  return r != null && mineIn(id).length >= r.need;
};
const modRows = computed(() => {
  const a = aim.value!;
  const mine = mineIn(rung.value!.id).map((m) => m.id);
  return a.mods.map((m) => ({
    id: m.id,
    label: m.label,
    side: m.side === "p" ? "prefix" : "suffix",
    least: `${leastOf(m, rung.value!, a.choices).shown.join(", ")} or better`,
    have: mine.includes(m.id),
  }));
});

const basePrice = shallowRef(1);
const price = computed(() => Math.max(0, Number(basePrice.value) || 0));
const played = computed(() =>
  aim.value && rung.value && aim.value.choices.length
    ? towardFor(aim.value, rung.value, price.value)
    : null,
);
const craft = computed(() => played.value?.craft ?? null);
const half = computed(() => played.value?.half ?? null);
const freeSide = computed(() => {
  const sides = new Set(half.value?.missing.map((m) => m.side));
  return sides.size === 2
    ? "prefix or suffix"
    : sides.has("p")
      ? "prefix"
      : "suffix";
});

// ------------------------------------------------------------ the market
const now = useNow({ interval: 60_000 });
const foundKey = computed(() => `${props.slotName}|${rung.value?.id}`);
const found = computed(() => {
  const f = cfg.value.planner.found[foundKey.value];
  if (!f || !aim.value || !rung.value) return null;
  return f.asked === aimKey(aim.value, rung.value) &&
    now.value.getTime() - f.at < DAY
    ? f
    : null;
});
/** what finishing it is worth: the price of a done one, less the orbs, by the odds */
const halfWorth = computed(() => {
  const whole = found.value?.ex ?? craft.value?.ways[0].total;
  const w = half.value?.craft.ways[0];
  if (!whole || !w) return null;
  return Math.max(0, whole * w.chance - w.cost) * CRAFT_IF;
});
const verdict = computed(() => {
  if (!rung.value) return null;
  return verdictOf({
    have: mineIn(rung.value.id).length,
    need: rung.value.need,
    craft: craft.value?.ways[0].total ?? null,
    stopAt: craft.value?.stopAt ?? 0,
    buy: found.value?.ex ?? null,
    searched: found.value != null,
    half: half.value != null,
    budget: cfg.value.budgetEx,
    ssf: ssf.value,
    fmt: fmtEx,
  });
});
const category = computed(() => {
  const kind = kindIn(props.slotName, build.value);
  return kind ? categoryFor(kind) : null;
});
const busy = shallowRef(false);
const said = shallowRef("");
const link = shallowRef("");
const offers = shallowRef<Offer[]>([]);
let turn = 0;
watch(
  [() => props.slotName, () => step.value?.id, () => cfg.value.charId],
  () => {
    turn += 1;
    busy.value = false;
    said.value = "";
  },
);
watch([() => props.slotName, () => cfg.value.charId], () => {
  picked.value = null;
  editing.value = false;
  offers.value = [];
  link.value = "";
  allOthers.value = false;
});

async function look(
  run: (league: string, mine: () => boolean) => Promise<void>,
) {
  const league = leagues.selectedId.value;
  if (busy.value) return;
  if (!league) {
    said.value = "The league list has not loaded. Check your connection.";
    return;
  }
  const at = ++turn;
  busy.value = true;
  said.value = "";
  try {
    await run(league, () => at === turn);
  } catch (e) {
    if (at === turn) said.value = whyFailed(e);
  } finally {
    if (at === turn) busy.value = false;
  }
}
const findCheap = () =>
  look(async (league, mine) => {
    const got = await shop(want.value!, cfg.value, league);
    if (!mine()) return;
    link.value = got.link;
    offers.value = got.offers.filter((o) => both(o.brings) > 0).slice(0, 4);
    if (!offers.value.length)
      said.value = got.total
        ? "None of the cheapest ones is better than what you wear."
        : "Nothing like it in your price range right now.";
  });
const findRung = () =>
  look(async (league) => {
    const [a, r, key] = [aim.value!, rung.value!, foundKey.value];
    const { planner } = cfg.value;
    const got = await findAim(a, r, category.value!, cfg.value, league, toEx);
    // it was paid for with a search, so it is kept even when you turned away
    planner.found = {
      ...Object.fromEntries(
        Object.entries(planner.found).filter(
          ([, f]) => Date.now() - f.at < DAY,
        ),
      ),
      [key]: got,
    };
    saveConfig();
  });
const openLink = (url: string) => window.open(url);
const ago = (at: number) => {
  const h = Math.floor((now.value.getTime() - at) / 3600_000);
  return h < 1 ? "just now" : h === 1 ? "an hour ago" : `${h} hours ago`;
};
const goalName = computed(
  () => `${aim.value?.base} with ${rung.value?.need} good mods`,
);
const saveRung = () =>
  add({
    name: goalName.value,
    about: `your ${props.slotName.toLowerCase()} on the way to the build`,
    ex: found.value!.ex!,
    art: aim.value!.base,
    link: found.value!.link,
  });
const saveUnique = () =>
  add({
    name: goal.value!.name,
    about: `your ${props.slotName.toLowerCase()} in the build`,
    ex: uniquePrice.value!,
    art: goal.value!.name,
    rarity: "Unique",
  });
const wantText = (w: Want) => {
  const list = (s: Want["any"]) =>
    s.map((x) => `${x.label} ${x.min}+`).join(", ");
  return [
    w.must.length && list(w.must),
    w.any.length && `at least ${w.anyMin} of ${list(w.any)}`,
  ]
    .filter(Boolean)
    .join(" and ");
};

// ------------------------------------------------------------ uniques
const allOthers = shallowRef(false);
const others = computed(() => {
  const kind = kindIn(props.slotName, build.value);
  if (!kind) return [];
  const list = uniquesFor(
    props.slotName,
    build.value.className,
    build.value.level,
    [kind],
  ).flatMap((u) => {
    if (u.name === goal.value?.name || u.name === worn.value?.name) return [];
    const piece = uniquePiece(props.slotName, u);
    const w = piece && asWorn(piece);
    if (!piece || !w) return [];
    return [
      {
        name: u.name,
        lines: u.explicits,
        piece,
        ex: uniqueEx(u.name),
        gain: comparable.value
          ? gainOf(me.value, props.slotName, w.mods, null, piece.text)
          : null,
      },
    ];
  });
  return comparable.value
    ? list
        .filter((u) => both(u.gain!) > 0.01)
        .sort((a, b) => both(b.gain!) - both(a.gain!))
    : list.filter((u) => u.ex != null).sort((a, b) => a.ex! - b.ex!);
});
</script>

<style lang="postcss" module>
.pair {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 17rem), 1fr));
  @apply items-start gap-x-8 gap-y-3;
}
.step {
  @apply rounded border border-gray-700 bg-gray-800 px-3 py-1.5 text-left leading-tight;
  &:hover {
    @apply border-gray-500;
  }
}
.on {
  @apply border-ember-500 bg-gray-700;
}
.verdict {
  @apply rounded border-l-2 border-ember-500 bg-gray-800 px-3 py-2;
  max-width: 44rem;
  &[data-kind="have"],
  &[data-kind="buy"] {
    @apply border-green-400;
  }
}
.table {
  max-width: 44rem;
  td {
    @apply border-t border-gray-700 py-1 pr-4 align-top;
  }
}
.offer {
  @apply flex items-center gap-3 border-t border-gray-700 py-1.5 leading-snug;
}
.field {
  @apply rounded border border-gray-700 bg-gray-900 px-2 py-0.5 text-gray-100;
}
</style>
