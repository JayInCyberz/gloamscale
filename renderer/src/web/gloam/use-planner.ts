// The planner's state: the build you are working towards, and what you do to it.
// The build is the one you follow, so the checklist, the passive tree and the gem
// page go by every change made here.
import { computed, shallowRef, watch } from "vue";
import { createGlobalState } from "@vueuse/core";
import { AppConfig, saveConfig } from "../Config";
import { usePoeninja } from "../background/Prices";
import { loadCraftData } from "./craft";
import type {
  GloamConfig,
  GuideBuild,
  GuidePiece,
  Lane,
  SavedPlan,
  SkillInfo,
  TreeSpec,
} from "./config";
import { meOf, pickSkill, skillsOf, totalOf } from "./full-damage";
import { maxGemLevel, shortLines } from "./suggest";
import { holdsUp } from "./explain";
import { freeName, namesIn, openNew } from "./builds";
import { baseClass, weightsFor } from "./kit";
import { classNow } from "./profiles";
import { loadPieceData } from "./pieces";
import {
  type Aim,
  aimOf,
  asWorn,
  bestPiece,
  fillSlots,
  type Hands,
  wantsOf,
  pieceFrom,
  readItem,
  SLOTS,
  untilUnique,
  wayPiece,
} from "./planner";
import { readCharacter } from "./pob";
import { encodePob, planXml } from "./pob-write";
import { dropPoint, newTree, takePoint } from "./tree-edit";
import { useMoney } from "./useMoney";
import { useTree } from "./use-tree";
import { type Swaps, whatIf } from "./whatif";

export type Stage = "now" | "way" | "goal";
/** what a support socket line can hold */
export const MOST_SUPPORTS = 5;

export const usePlanner = createGlobalState(() => {
  const tree = useTree();
  const ready = shallowRef(false);
  const failed = shallowRef(false);
  async function open() {
    failed.value = false;
    try {
      await Promise.all([loadPieceData(), loadCraftData(), tree.open()]);
      ready.value = true;
    } catch (e) {
      console.warn("No planner data", e);
      failed.value = true;
    }
  }

  const cfg = computed(() => AppConfig().gloam);
  const guide = computed(() => cfg.value.guide);
  const gearSet = computed(() => {
    const g = guide.value;
    return g ? (g.gearSets[g.gearPick] ?? g.gearSets[0] ?? null) : null;
  });
  const gear = computed(() => gearSet.value?.gear ?? []);
  const skillSet = computed(() => {
    const g = guide.value;
    return g ? (g.skillSets[g.skillPick] ?? g.skillSets[0] ?? null) : null;
  });
  const skills = computed(() => skillSet.value?.skills ?? []);
  const level = computed(
    () =>
      guide.value?.level ??
      Math.max(cfg.value.character?.level ?? 1, cfg.value.level, 80),
  );
  /** a build read by an older version: its items are only half there */
  const old = computed(
    () => gear.value.length > 0 && gear.value.every((g) => !g.text && !g.own),
  );

  /** the planned build as if it was your character, for the damage engine */
  const planned = shallowRef<GloamConfig | null>(null);
  let turn = 0;
  watch(
    () =>
      JSON.stringify([
        ready.value,
        guide.value && {
          ...guide.value,
          done: 0,
          // of the other stages only the one in use matters
          gearSets: gear.value,
          skillSets: skillSet.value,
        },
        tree.target.value,
        cfg.value.play.enemy,
        cfg.value.play.shades,
        cfg.value.play.states,
      ]),
    async () => {
      const mine = ++turn;
      const g = guide.value;
      if (!ready.value || !g || !skills.value.length) {
        planned.value = null;
        return;
      }
      const code = await planXml({
        guide: g,
        tree: tree.target.value,
        level: level.value,
      });
      if (mine !== turn) return;
      planned.value = {
        ...cfg.value,
        play: {
          main: null,
          ssf: false,
          hard: false,
          enemy: cfg.value.play.enemy,
          shades: cfg.value.play.shades,
          states: cfg.value.play.states,
        },
        worn: gear.value.flatMap((p) => asWorn(p) ?? []),
        myTree: null,
        character: {
          importedAt: 0,
          level: level.value,
          className: g.className,
          ascendancy: g.ascendancy,
          stats: {},
          skills: skills.value,
          main: skillSet.value?.main,
          unread: [],
          code,
          planned: true,
        },
      };
    },
    { immediate: true },
  );
  /** what the planned build does a second with everything on */
  const plannedHit = computed(() => {
    const p = planned.value;
    const all = p && skillsOf(p)?.skills;
    const skill = all && pickSkill(all, p);
    return skill
      ? {
          name: skill.name,
          total: totalOf(skill, p),
          once: skill.once ?? false,
        }
      : null;
  });
  /** what the planned build lacks of each attribute, at the planned level */
  const plannedShort = computed(() => {
    const p = planned.value;
    const at = p && skillsOf(p)?.attributes;
    return at ? shortLines(at) : [];
  });
  /** how the planned build holds up, from the same numbers */
  const plannedHolds = computed(() => {
    const p = planned.value;
    const stats = p && skillsOf(p)?.stats;
    return stats ? holdsUp(stats) : [];
  });
  /** its resistances with its own tree, which the gear alone doesn't tell */
  const plannedRes = computed(() => {
    const p = planned.value;
    return (p && skillsOf(p)?.stats) ?? null;
  });
  const yourHit = computed(() => {
    // a character made from what was read in can be a few times off in all
    if (cfg.value.character?.made != null) return null;
    const all = skillsOf(cfg.value)?.skills;
    const skill = all && pickSkill(all, cfg.value);
    return skill
      ? {
          name: skill.name,
          total: totalOf(skill, cfg.value),
          once: skill.once ?? false,
        }
      : null;
  });

  // ------------------------------------------------------------ the pieces
  const build = computed(() => ({
    className: guide.value?.className ?? "",
    gear: gear.value,
    level: level.value,
  }));
  const pieceIn = (slot: string) => gear.value.find((g) => g.slot === slot);
  /** the text of what came with your own build code, which isn't kept with the
   * piece: without it only the mods that were weighed are left */
  const coded = shallowRef<Record<string, string>>({});
  watch(
    () => cfg.value.character?.code,
    async (code) => {
      coded.value = {};
      if (!code) return;
      const read = await readCharacter(code).catch(() => null);
      if (!read || code !== cfg.value.character?.code) return;
      coded.value = Object.fromEntries(
        read.gear.map((g) => [g.slot, g.item.rawText]),
      );
    },
    { immediate: true },
  );
  const wornIn = (slot: string) => {
    const w = cfg.value.worn.find((x) => x.slot === slot);
    const text = w && !w.text && coded.value[slot];
    return text ? { ...w, text } : w;
  };
  const usesHands = (set: Hands) =>
    [...gear.value, ...cfg.value.worn].some((g) =>
      g.slot.startsWith(`Set ${set} `),
    );
  /** What the build looks for in gear: your priorities, or those of its class */
  const fit = computed(() => {
    const cls = baseClass(guide.value?.className);
    const yours = classNow(cfg.value);
    return cls && yours && cls !== yours
      ? { ...cfg.value, weights: weightsFor(cls) }
      : cfg.value;
  });
  /** what you are after in each slot; for a unique, the rare that comes before it */
  const aims = computed((): Map<string, Aim> => {
    const out = new Map<string, Aim>();
    if (!ready.value) return out;
    const { weights } = fit.value;
    for (const p of gear.value) {
      const aim =
        p.rarity === "Unique"
          ? untilUnique(p, build.value, fit.value)
          : aimOf(p, weights);
      if (aim) out.set(p.slot, aim);
    }
    return out;
  });
  const way = computed(() => {
    const out = new Map<string, GuidePiece>();
    for (const [slot, aim] of aims.value) {
      const p = wayPiece(aim);
      if (p) out.set(slot, p);
    }
    return out;
  });
  const pieceAt = (slot: string, stage: Stage) =>
    stage === "way" ? (way.value.get(slot) ?? pieceIn(slot)) : pieceIn(slot);

  /** the same class as yours: only then the two can be compared */
  const comparable = computed(
    () =>
      cfg.value.worn.length > 0 &&
      (!guide.value?.className ||
        !classNow(cfg.value) ||
        baseClass(guide.value.className) === classNow(cfg.value)),
  );
  /** what changes for you with every piece of a stage on */
  function wearing(stage: Stage, only?: string) {
    if (!comparable.value || stage === "now") return null;
    const swaps: Swaps = {};
    for (const { slot } of gear.value) {
      if (only && slot !== only) continue;
      const p = pieceAt(slot, stage);
      const w = p && asWorn(p);
      if (w) swaps[slot] = w;
    }
    return Object.keys(swaps).length
      ? whatIf(meOf(cfg.value), swaps, true)
      : null;
  }

  // ------------------------------------------------------------ changes
  function changed() {
    saveConfig();
  }
  function setPiece(slot: string, piece: GuidePiece | null) {
    const set = gearSet.value;
    if (!set) return;
    set.gear = [
      ...set.gear.filter((g) => g.slot !== slot),
      ...(piece ? [{ ...piece, slot, own: true as const }] : []),
    ];
    changed();
  }
  /** what the planned build needs and has, once worked out */
  const plannedWants = computed(() => {
    const p = planned.value;
    const o = p && skillsOf(p);
    return o?.attributes ? wantsOf(o.attributes, o.stats) : {};
  });
  /** `every`: the slots that have something too */
  function fillBest(every = false) {
    const slots = SLOTS.filter(
      (s) => !s.startsWith("Set II ") && (every || !pieceIn(s)),
    );
    // each piece goes in at once, so the next one sees what it gives
    fillSlots(
      slots,
      plannedWants.value,
      pieceIn,
      (slot, weights) => {
        const p = bestPiece(slot, build.value, { ...fit.value, weights });
        if (p) setPiece(slot, p);
        return p;
      },
      fit.value.weights,
    );
  }
  function editSkills(change: (list: SkillInfo[]) => SkillInfo[]) {
    const set = skillSet.value;
    if (!set) return;
    set.skills = change(set.skills);
    set.own = true;
    changed();
  }
  const addSkill = (name: string) =>
    editSkills((list) =>
      list.some((s) => s.name === name)
        ? list
        : [
            ...list,
            // the highest level the plan's character level can use
            {
              name,
              level: Math.max(1, maxGemLevel(level.value)),
              quality: 0,
              supports: [],
              sets: [1, 2, 3],
            },
          ],
    );
  const dropSkill = (at: number) =>
    editSkills((list) => list.filter((_, i) => i !== at));
  const setSkill = (at: number, by: Partial<SkillInfo>) =>
    editSkills((list) => list.map((s, i) => (i === at ? { ...s, ...by } : s)));
  function setMain(name: string) {
    if (!skillSet.value) return;
    skillSet.value.main = [name];
    changed();
  }
  function setLevel(n: number) {
    if (!guide.value) return;
    guide.value.level = Math.min(100, Math.max(1, Math.round(n) || 1));
    changed();
  }

  type AttrKey = TreeSpec["attrs"][number];
  /** `attr`: what the attribute points on the way are set to */
  function clickPoint(id: number, lane: Lane, attr: AttrKey = "Dexterity") {
    const data = tree.data.value;
    const t = cfg.value.targetTree;
    if (!data || !t) return;
    const spec = t.specs[t.pick] ?? t.specs[0];
    const next = spec.nodes.includes(id)
      ? dropPoint(data, spec, id)
      : takePoint(data, spec, id, lane);
    if (next === spec) return;
    next.attrs = Object.fromEntries([
      ...Object.entries(next.attrs).filter(([n]) =>
        next.nodes.includes(Number(n)),
      ),
      ...next.nodes
        .filter(
          (n) => !spec.nodes.includes(n) && data.nodes.get(n)?.kind === "a",
        )
        .map((n) => [n, attr] as const),
    ]);
    t.specs = t.specs.map((s) => (s === spec ? next : s));
    changed();
  }

  // ------------------------------------------------------------ whole builds
  /** Your own character as the build to change */
  async function fromMine() {
    const { character, worn, myTree } = cfg.value;
    if (!character?.code) return;
    await tree.read(character.code, "guide", "My build");
    // what you put on since the import is newer than the code
    for (const w of worn) {
      const item = w.text ? readItem(w.text) : null;
      if (item) setPiece(w.slot, pieceFrom(item, w.slot));
    }
    const t = cfg.value.targetTree;
    if (myTree && t) {
      t.specs = [{ ...myTree.spec, title: "My tree" }];
      t.pick = 0;
    }
    changed();
  }
  async function fromNothing(
    className: string,
    ascendancy: string,
    at: number,
  ) {
    await open();
    const c = cfg.value;
    const name = freeName(`My ${ascendancy || className}`, namesIn(c));
    const made: GuideBuild = {
      name,
      importedAt: Date.now(),
      className,
      ascendancy,
      level: at,
      skillSets: [{ title: "Skills", skills: [], main: [], own: true }],
      skillPick: 0,
      gearSets: [{ title: "Gear", gear: [], unread: [] }],
      gearPick: 0,
      done: [],
    };
    const spec =
      tree.data.value && newTree(tree.data.value, className, ascendancy);
    openNew(c, {
      guide: made,
      tree: spec
        ? { name, importedAt: Date.now(), specs: [spec], pick: 0 }
        : null,
      follow: null,
    });
    changed();
  }
  function forget(p: SavedPlan) {
    const { planner } = cfg.value;
    planner.shelf = planner.shelf.filter((x) => x !== p);
    changed();
  }
  function rename(name: string) {
    const n = name.trim();
    if (!guide.value || !n) return;
    guide.value.name = n;
    changed();
  }
  async function exportCode(): Promise<string> {
    const g = guide.value as GuideBuild;
    return encodePob(
      await planXml({ guide: g, tree: tree.target.value, level: level.value }),
    );
  }

  // ------------------------------------------------------------ prices
  const { dbVersion, listPriced } = usePoeninja();
  const { divToEx } = useMoney();
  /** the cheapest version of each unique, in exalted */
  const uniques = computed(() => {
    const out = new Map<string, number>();
    if (!dbVersion.value) return out;
    for (const r of listPriced()) {
      const ex = r.ns === "UNIQUE" ? divToEx(r.value) : null;
      if (ex) out.set(r.name, Math.min(ex, out.get(r.name) ?? Infinity));
    }
    return out;
  });

  return {
    ready,
    failed,
    open,
    guide,
    gear,
    gearSet,
    skillSet,
    skills,
    level,
    old,
    planned,
    plannedHit,
    plannedShort,
    plannedHolds,
    plannedRes,
    yourHit,
    build,
    pieceIn,
    wornIn,
    usesHands,
    aims,
    pieceAt,
    comparable,
    fit,
    wearing,
    setPiece,
    fillBest,
    addSkill,
    dropSkill,
    setSkill,
    setMain,
    setLevel,
    clickPoint,
    fromMine,
    fromNothing,
    forget,
    rename,
    exportCode,
    uniqueEx: (name: string) => uniques.value.get(name) ?? null,
  };
});
