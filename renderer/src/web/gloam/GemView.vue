<template>
  <div class="flex flex-col gap-6" data-test="gems">
    <template v-if="skills.length">
      <section>
        <div class="flex flex-wrap items-end justify-between gap-3">
          <h3 class="font-poe-sc text-lg text-gray-100">Gems to buy next</h3>
          <label class="text-gray-400">
            Spend at most
            <input
              v-model.number="cfg.budgetEx"
              type="number"
              min="1"
              :class="$style.field"
              @change="saveConfig()"
            />
            ex a piece
          </label>
        </div>
        <p class="text-gray-400">
          {{
            cfg.guide
              ? "Supports come from the build you follow."
              : eclipse
                ? "Skills and supports the guides below use, checked against yours."
                : exact
                  ? "Supports are the ones that add the most damage. Follow a build and it lists that build's instead."
                  : "Supports are the ones the game itself suggests for each skill. Follow a build and it lists that build's instead."
          }}
          <template v-if="!who || who.made != null">
            <template v-if="unsaid.length"
              >The app doesn't know which supports are on {{ sayList(unsaid) }},
              so some of these may be on already. Name them below.</template
            >
            <template v-else>It goes by the supports you named.</template>
          </template>
        </p>
        <details
          v-if="!who || who.made != null"
          class="mt-2"
          data-test="my-supports"
        >
          <summary class="text-gray-100">
            Your skills and their supports
          </summary>
          <p class="mt-1 text-gray-400">
            What you name here counts everywhere in the app.
            <template v-if="cfg.sheetKey">
              In the game, {{ cfg.sheetKey }} on a skill gem reads it in. A
              support read right after it goes on that skill, if the game lets
              you copy it.
            </template>
          </p>
          <skill-picker class="mt-2" />
        </details>
        <p v-if="!buys.length" class="mt-2 text-gray-100">
          Nothing to buy. Your gems are as high as your level allows, with the
          supports the build wants.
        </p>
        <p v-for="s in bare" :key="s.name" class="mt-1 text-red-400">
          {{ s.name }} has {{ s.supports.length ? "one" : "no" }} support, and
          every skill has room for two.
        </p>
        <ol class="mt-2">
          <li
            v-for="(b, i) in shown"
            :key="b.id"
            :class="$style.row"
            data-test="gem-buy"
          >
            <span class="tnum" :class="$style.num">{{ i + 1 }}</span>
            <item-art :named="b.gem ?? b.buy" :size="2.4" quiet />
            <div class="min-w-0 flex-1">
              <p>
                <b :class="b.dear ? 'text-gray-400' : 'text-gray-100'">{{
                  b.title
                }}</b>
              </p>
              <p v-if="b.what" class="text-gray-300">{{ b.what }}</p>
              <p class="text-gray-500">{{ b.why }}</p>
            </div>
            <div class="w-60 shrink-0 text-right">
              <p
                class="tnum text-lg leading-tight"
                :class="b.dear ? 'text-red-400' : 'text-gray-100'"
              >
                {{ b.ex == null ? "No price yet" : fmtEx(b.ex) }}
              </p>
              <p class="text-gray-400">{{ b.buy }}</p>
              <p v-if="b.orb" class="text-gray-500">
                If no socket is free, add {{ aOrAn(b.orb.name) }},
                {{ b.orb.ex == null ? "no price yet" : fmtEx(b.orb.ex) }}
              </p>
              <p v-if="b.dear" class="text-red-400">over your budget</p>
            </div>
          </li>
        </ol>
        <button v-if="buys.length > SHORT" class="btn mt-2" @click="all = !all">
          {{ all ? "Show fewer" : `Show all ${buys.length}` }}
        </button>
        <p class="mt-2 text-gray-500">
          An uncut gem raises a skill you have or cuts a new one. Check the
          attributes the gem asks for in the game first. The order is what helps
          most for its price{{
            exact
              ? ". Damage is worked out for your whole build. What a gem does besides damage is a rule of thumb."
              : ", a rule of thumb."
          }}
        </p>
      </section>

      <support-ranks />
      <buff-fit />
      <spirit-buffs />
      <coin-ranks />
      <rune-swaps />
      <amulet-point />
      <gem-quality />
      <catalyst-ranks />

      <section data-test="jewels">
        <h3 class="font-poe-sc text-lg text-gray-100">Jewels</h3>
        <template v-if="sockets">
          <p class="text-gray-100" data-test="sockets">{{ saySockets }}</p>
          <p v-if="near.length" class="text-gray-400">
            The closest socket you don't have is
            {{ points(near[0].points) }} away<template v-if="near[1]"
              >, the next one {{ points(near[1].points) }}</template
            >.
          </p>
        </template>
        <p v-else class="text-gray-400">
          Your tree isn't read in, so it can't count your sockets.
        </p>
        <ul v-if="sockets?.worn.length" class="mt-2">
          <li
            v-for="j in sockets.worn"
            :key="j.node"
            :class="$style.row"
            data-test="worn-jewel"
          >
            <div class="min-w-0 flex-1">
              <p>
                <item-art
                  class="float-left mr-2"
                  :named="j.base"
                  :size="2"
                  quiet
                />
                <span class="text-gray-100">{{ j.name }}</span>
                <span class="ml-2 text-gray-500">{{ j.base }}</span>
              </p>
              <p class="text-gray-400">{{ j.lines.join(", ") }}</p>
            </div>
            <div class="w-60 shrink-0 text-right">
              <template v-if="!j.judged">
                <template v-if="ownGain(j)">
                  <p class="tnum text-green-400">{{ sayGain(ownGain(j)!) }}</p>
                  <p class="text-gray-400">
                    from its own lines; what it does to the tree isn't counted
                  </p>
                </template>
                <p v-else class="text-gray-400">not judged</p>
              </template>
              <template v-else>
                <p v-if="gainAt(j.node)" class="tnum text-green-400">
                  {{ sayGain(gainAt(j.node)!) }}
                </p>
                <p v-else :class="tone(j.judged)">{{ sayHelps(j.judged) }}</p>
                <p
                  v-if="weakest?.node === j.node && !sockets.empty"
                  class="text-gray-100"
                >
                  replace this one first
                </p>
              </template>
            </div>
          </li>
        </ul>

        <jewel-ranks />
        <catalyst-ranks jewels />
        <jewel-sure />

        <p v-if="thorns" class="mt-2 text-gray-400" data-test="thorns-jewels">
          Most of your damage comes from Thorns, which most rolls do nothing
          for. Press “Which rolls are best for me?” to have each one tried on
          your build.
        </p>
        <template v-else-if="kinds.length">
          <div :class="$style.cols" class="mt-3">
            <div v-for="k in kinds" :key="k.base" :data-test="`kind-${k.base}`">
              <div class="flex items-center justify-between gap-3">
                <h4 class="text-lg text-gray-100">{{ k.base }}</h4>
                <button
                  v-if="!cfg.play.ssf"
                  class="btn"
                  :disabled="found[k.base]?.busy"
                  :data-test="`look-${k.base}`"
                  @click="look(k)"
                >
                  {{ found[k.base]?.busy ? "Looking…" : "Find one" }}
                </button>
              </div>
              <p class="text-gray-400">{{ k.why }}</p>
              <table class="mt-1 w-full" :class="$style.table">
                <tr>
                  <td>Prefixes</td>
                  <td>{{ words(k.before) }}</td>
                </tr>
                <tr>
                  <td>Suffixes</td>
                  <td>{{ words(k.after) }}</td>
                </tr>
              </table>
              <template v-if="found[k.base] && !found[k.base].busy">
                <p v-if="found[k.base].error" class="mt-2 text-red-400">
                  {{ found[k.base].error }}
                </p>
                <p
                  v-else-if="!found[k.base].offers!.length"
                  class="mt-2 text-gray-100"
                >
                  None with two useful rolls within
                  {{ cfg.budgetEx }} ex right now.
                </p>
                <template v-else>
                  <p class="tnum mt-2 text-gray-500">
                    {{ found[k.base].total!.toLocaleString("en-US") }} with at
                    least {{ found[k.base].asked }} useful rolls. The best of
                    the ten cheapest:
                  </p>
                  <ul>
                    <li
                      v-for="o in found[k.base].offers"
                      :key="o.id"
                      :class="$style.row"
                      data-test="jewel-offer"
                    >
                      <div class="min-w-0 flex-1">
                        <p :class="tone(o.judged)">
                          {{
                            offerGain(o.lines)
                              ? sayGain(offerGain(o.lines)!)
                              : sayHelps(o.judged)
                          }}
                          <span v-if="better(o)" class="text-green-400">{{
                            better(o)
                          }}</span>
                        </p>
                        <p class="text-gray-300">{{ o.lines.join(", ") }}</p>
                        <p class="text-gray-500">
                          Listed {{ o.listed }} by {{ o.seller }}
                        </p>
                      </div>
                      <p class="tnum shrink-0 text-gray-100">{{ o.price }}</p>
                    </li>
                  </ul>
                  <button class="btn mt-2" @click="open(found[k.base].link!)">
                    Trade site
                  </button>
                </template>
              </template>
            </div>
          </div>
          <p class="mt-3 text-gray-500">
            <template v-if="eclipse"
              >New jewels no longer roll critical chance or dagger attack speed.
              Older ones on the market can still have them, and they count here
              when they do. The guides buy good jewels last, after gems, daggers
              and resistances.</template
            ><template v-else
              >Picked by the kind of damage your main skill does. Good jewels
              come last, after gems, your weapon and resistances.</template
            >
            An empty socket is the exception: any cheap one with two useful
            rolls beats nothing.
          </p>
        </template>
        <p v-else class="mt-2 text-gray-400">
          It doesn't know your skills, so it can't say which jewel rolls to look
          for.
        </p>
      </section>

      <p class="text-gray-500">
        <template v-if="eclipse">
          From guides read on 30 December 2026:
          <template v-for="(s, i) in GEM_SOURCES" :key="s.url"
            ><template v-if="i">, </template
            ><button class="underline hover:text-gray-100" @click="open(s.url)">
              {{ s.name }}
            </button></template
          >.
        </template>
        Gem numbers and jewel rolls are Path of Building's. Prices shift fast,
        so check before you buy.
      </p>
    </template>
    <template v-else>
      <p class="text-gray-100">
        Name your skills, or read in your character, which brings their supports
        too.
      </p>
      <skill-picker v-if="!who || who.made != null" />
      <button
        class="btn self-start"
        @click="go({ tab: 'character', view: 'fix' })"
      >
        To your character
      </button>
    </template>
  </div>
</template>

<script setup lang="ts">
import BuffFit from "./BuffFit.vue";
import SpiritBuffs from "./SpiritBuffs.vue";
import ItemArt from "@/web/ui/ItemArt.vue";
import CoinRanks from "./CoinRanks.vue";
import { computed, onMounted, shallowRef } from "vue";
import { loadLevels } from "./gem-levels";
import { AppConfig, saveConfig } from "../Config";
import { isEclipse } from "./coach";
import {
  emptySupports,
  GEM_SOURCES,
  gemBuys,
  jewelSockets,
  jewelStats,
  Judged,
} from "./gems";
import { gemGains, nameOf, pickSkill, skillsOf } from "./full-damage";
import { THORNS } from "./what-adds";
import { both, sayGain } from "./gains";
import { wornGains } from "./jewel-gains";
import JewelRanks from "./JewelRanks.vue";
import JewelSure from "./JewelSure.vue";
import AmuletPoint from "./AmuletPoint.vue";
import CatalystRanks from "./CatalystRanks.vue";
import GemQuality from "./GemQuality.vue";
import RuneSwaps from "./RuneSwaps.vue";
import { linesGain, SEEN } from "./line-gains";
import { go } from "./nav";
import SupportRanks from "./SupportRanks.vue";
import SkillPicker from "./SkillPicker.vue";
import { bareSkills } from "./my-supports";
import { mySkills } from "./style";
import { socketsOf } from "./tree";
import { useGems } from "./use-gems";
import { useMoney } from "./useMoney";
import { useTree } from "./use-tree";
import { listed } from "./suggest";
import { aOrAn } from "./words";

const SHORT = 6;
const cfg = computed(() => AppConfig().gloam);
const who = computed(() => cfg.value.character);
const skills = computed(() => mySkills(cfg.value));
const eclipse = computed(() => isEclipse(cfg.value));
const { itemEx, fmtEx } = useMoney();
const { kinds, found, look } = useGems();
const tree = useTree();
tree.open();

const all = shallowRef(false);
onMounted(loadLevels);
const buys = computed(() => gemBuys(cfg.value, itemEx, gemGains(cfg.value)));
const shown = computed(() =>
  all.value ? buys.value : buys.value.slice(0, SHORT),
);
const exact = computed(() => skillsOf(cfg.value) != null);
const thorns = computed(() => {
  const lead = pickSkill(skillsOf(cfg.value)?.skills ?? [], cfg.value);
  return lead != null && nameOf(lead) === THORNS;
});
const unsaid = computed(() => bareSkills(cfg.value));
const sayList = (names: string[]) =>
  names.length > 3 ? `${names.length} of your skills` : listed(names);
const bare = computed(() => emptySupports(cfg.value));

const mine = computed(() => {
  const spec = cfg.value.myTree?.spec;
  return tree.data.value && spec ? socketsOf(tree.data.value, spec) : null;
});
const near = computed(() => mine.value?.near ?? []);
const sockets = computed(() =>
  mine.value ? jewelSockets(cfg.value, mine.value.held) : null,
);
const saySockets = computed(() => {
  const { held, empty } = sockets.value!;
  if (!held) return "You hold no jewel socket on your tree yet.";
  const have = `You hold ${held} jewel socket${held === 1 ? "" : "s"}`;
  if (empty == null)
    return `${have}. Read your character in again to see what is in ${held === 1 ? "it" : "them"}.`;
  if (!empty) return `${have}, all filled.`;
  return `${have}, and ${empty === held ? (held === 1 ? "it is" : "all are") : `${empty} ${empty === 1 ? "is" : "are"}`} empty. Fill ${empty === 1 ? "it" : "them"} first.`;
});

const points = (n: number) => `${n} point${n === 1 ? "" : "s"}`;
const stats = computed(() => jewelStats(cfg.value));
const words = (keys: string[]) =>
  keys.map((k) => stats.value[k].label.toLowerCase()).join(", ");
const sayHelps = (j: Judged) => `${j.helps.length} of ${j.lines} rolls help`;
const tone = (j: Judged) =>
  j.helps.length >= 3
    ? "text-green-400"
    : j.helps.length
      ? "text-gray-100"
      : "text-red-400";
/** what yours really do, once the damage engine has said so */
const gains = computed(() => (exact.value ? wornGains(cfg.value) : undefined));
const gainAt = (node: number) =>
  gains.value?.find((g) => g.jewel.node === node)?.gain;
/** a unique or a Time-Lost one, by what stands on it */
function ownGain(j: { lines: string[] }) {
  const gain = exact.value ? linesGain(cfg.value, j.lines) : undefined;
  return gain && both(gain) >= SEEN ? gain : null;
}
const weakest = computed(
  () => gains.value?.[0]?.jewel ?? sockets.value?.weakest ?? null,
);
const offerGain = (lines: string[]) =>
  exact.value ? linesGain(cfg.value, lines) : undefined;
function better(o: { judged: Judged; lines: string[] }) {
  const s = sockets.value;
  if (!s?.weakest || !weakest.value || s.empty !== 0) return "";
  const gain = offerGain(o.lines);
  const low = gains.value?.[0]?.gain;
  const more =
    gain && low
      ? both(gain) >= both(low) + 0.01
      : o.judged.score > s.weakest.judged!.score * 1.1;
  return more ? `, better than your ${weakest.value.name}` : "";
}
const open = (link: string) => window.open(link);
</script>

<style lang="postcss" module>
.cols {
  @apply grid items-start gap-x-10 gap-y-6;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 22rem), 1fr));
}
.row {
  @apply flex items-start gap-4 border-t border-gray-700 py-2 leading-snug;
}
.num {
  @apply w-5 shrink-0 text-right text-lg leading-tight text-ember-400;
}
.field {
  @apply w-20 rounded border border-gray-700 bg-gray-900 px-2 py-1 text-right text-gray-100;
}
.table td {
  @apply border-t border-gray-700 py-1 pr-4 align-top text-gray-100;
  &:first-child {
    @apply w-24 text-gray-500;
  }
}
</style>
