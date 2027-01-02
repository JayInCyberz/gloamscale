// The passive tree tab and the price window share this: your tree, the target, the plan.
import { ownTree, treeAt } from "./own-tree";
import { computed, shallowRef } from "vue";
import { createGlobalState } from "@vueuse/core";
import { AppConfig, saveConfig } from "../Config";
import { Host } from "../background/IPC";
import { ELEMENTS, GuideBuild, Lane, TargetTree, TreeSpec } from "./config";
import { wornFrom } from "./build";
import { buildId, edited, openNew, shelve } from "./builds";
import { styleOf, needRes } from "./style";
import { pieceOf } from "./guide";
import { BuildState, diffBuild, markOf, sameStage } from "./build-diff";
import { findCode, linkName, PobError, readBuild, readTrees } from "./pob";
import { goalOf } from "./suggest";
import {
  chain,
  classOf,
  countPoints,
  describe,
  emptyTree,
  laneOf,
  mark,
  nearRes,
  Needs,
  openTree,
  planTree,
  RawTree,
  STAT_WORDS,
  Step,
  TreeData,
} from "./tree";

/** Public codes of a popular guide, newest first. Found on poebuilds.cc on 29 Dec 2026. */
export const GUIDE = {
  name: "SiahZ, 22 Dec 2026",
  link: "https://pobb.in/1Ud7KhI4otbi",
};

export const useTree = createGlobalState(() => {
  const data = shallowRef<TreeData>();
  const failed = shallowRef(false);
  let loading: Promise<void> | undefined;
  function open() {
    loading ??= fetch(`${import.meta.env.BASE_URL}data/gloam/passive-tree.json`)
      .then(async (res) => {
        data.value = openTree((await res.json()) as RawTree);
        failed.value = false;
      })
      .catch((e: unknown) => {
        console.error(e);
        failed.value = true;
        loading = undefined;
      });
    return loading;
  }

  const cfg = computed(() => AppConfig().gloam);
  const target = computed(() => {
    const t = cfg.value.targetTree;
    return t ? (t.specs[t.pick] ?? t.specs[0] ?? null) : null;
  });
  const mine = computed(() => cfg.value.myTree?.spec ?? null);
  const needs = computed((): Needs => ({
    weights: cfg.value.weights,
    res: { ...needRes(cfg.value) },
    style: styleOf(cfg.value),
  }));
  const className = computed(() => {
    const spec = target.value ?? mine.value;
    return data.value && spec ? classOf(data.value, spec).name : "";
  });
  /** the two trees belong to different classes */
  const otherClass = computed(
    () =>
      target.value != null &&
      mine.value != null &&
      target.value.classId !== mine.value.classId,
  );

  const plan = computed(() =>
    data.value && target.value
      ? planTree(
          data.value,
          otherClass.value ? null : mine.value,
          target.value,
          needs.value,
          new Set(
            cfg.value
              .targetTree!.specs.slice(cfg.value.targetTree!.pick + 1)
              .flatMap((s) => s.nodes),
          ),
        )
      : null,
  );
  const near = computed(() => {
    const own = mine.value;
    if (!data.value || !own) return [];
    return nearRes(
      data.value,
      own,
      target.value,
      needs.value,
      Object.fromEntries(ELEMENTS.map((el) => [el, goalOf(el)])),
    );
  });
  const count = (spec: TreeSpec | null) =>
    data.value && spec ? countPoints(data.value, spec) : null;
  /** your points that the build has too, in the same weapon set; all of them without a build */
  const shared = computed(() => {
    const own = mine.value;
    const goal = target.value;
    if (!own || !goal) return count(own);
    return count({
      ...own,
      nodes: own.nodes.filter(
        (id) => goal.nodes.includes(id) && laneOf(goal, id) === laneOf(own, id),
      ),
      sets: Object.fromEntries(
        Object.entries(own.sets).map(([n, ids]) => [
          n,
          ids.filter((id) => laneOf(goal, id) === Number(n)),
        ]),
      ),
    });
  });
  const targetCount = computed(() => count(target.value));

  /** the points your character counts with: yours, or the build's at your level */
  const counted = computed(
    () =>
      ownTree(cfg.value) ??
      (data.value && target.value
        ? treeAt(data.value, target.value, cfg.value.level, needs.value)
        : mine.value),
  );
  const about = (id: number) =>
    describe(
      data.value!.nodes.get(id)!,
      className.value,
      target.value ?? undefined,
    );
  const pointsOf = (n: number) => `${n} point${n === 1 ? "" : "s"}`;
  function whyOf(step: Pick<Step, "by">) {
    return Object.entries(step.by)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3)
      .map(([k]) => STAT_WORDS[k])
      .join(", ");
  }

  const nameOf = (g: GuideBuild) => {
    const cls = g.ascendancy || g.className;
    // some codes point at no skill of their own, as with one an item grants
    const skill = g.skillSets[g.skillPick]?.main[0]?.replace(/^\w+: /, "");
    if (!cls) return "Pasted build";
    if (skill) return `${skill} ${cls}`;
    return g.level ? `${cls}, level ${g.level}` : cls;
  };

  /** "target" needs a tree in the code, "guide" needs skills or gear; both keep all there is */
  async function read(
    text: string,
    as: "target" | "guide" | "mine",
    name?: string,
    /** the link you copied the code for */
    from?: string,
  ): Promise<string[]> {
    const found = await findCode(text, (url) => Host.proxy(url));
    if (as !== "mine") {
      const link = from?.trim() ?? (found.link && text.trim());
      const build = await buildOf(
        found.code,
        as,
        name ?? (link ? linkName(link) : "Pasted build"),
      );
      // a code says nothing about itself: two of them are told apart by skill
      if (!name && !link && build.guide) {
        build.guide.name = nameOf(build.guide);
        if (build.tree) build.tree.name = build.guide.name;
      }
      openNew(cfg.value, {
        guide: build.guide,
        // a build without a tree of its own leaves the target you had
        tree:
          build.tree ??
          (JSON.parse(
            JSON.stringify(cfg.value.targetTree),
          ) as TargetTree | null),
        follow: link
          ? {
              link,
              name: name ?? linkName(link),
              ...(from && { copied: true as const }),
              checkedAt: Date.now(),
              mark: markOf(build),
              news: null,
            }
          : null,
      });
      saveConfig();
      return found.others;
    }
    const { specs, active } = await readTrees(found.code);
    await open();
    const c = cfg.value;
    c.myTree = { spec: specs[active], at: Date.now() };
    saveConfig();
    return [];
  }

  /** a code as the build to follow, not taken over yet */
  async function buildOf(
    code: string,
    as: "target" | "guide",
    name: string,
  ): Promise<BuildState> {
    const build = await readBuild(code);
    const useful = build.skillSets.length > 0 || build.gearSets.length > 0;
    if (as === "guide" && !useful) {
      throw new PobError(
        "This code has no skills or gear in it, only a passive tree. Use it under Character, Passive tree.",
      );
    }
    const trees = await readTrees(code).catch((e: unknown) => {
      if (as === "target" || !(e instanceof PobError)) throw e;
      return null;
    });
    if (trees) await open();
    const importedAt = Date.now();
    return {
      tree: trees && {
        name,
        importedAt,
        specs: trees.specs,
        pick: trees.active,
      },
      guide: useful
        ? {
            name,
            importedAt,
            className: build.className,
            level: build.level,
            code,
            ascendancy: build.ascendancy,
            skillSets: build.skillSets,
            skillPick: build.skillPick,
            gearSets: build.gearSets.map((s) => ({
              title: s.title,
              unread: s.unread,
              at: s.at,
              gear: s.gear.map((g) => ({
                ...pieceOf(wornFrom(g.item, g.slot, g)),
                text: g.item.rawText,
              })),
            })),
            gearPick: build.gearPick,
            done: [],
          }
        : null,
    };
  }
  function adopt(build: BuildState) {
    const c = cfg.value;
    if (build.tree) c.targetTree = build.tree;
    c.guide = build.guide;
  }

  const looking = shallowRef(false);
  /** Reads the followed link again, or the code you copied for it. True when
   * the build changed since. */
  async function look(copied?: string): Promise<boolean> {
    const f = cfg.value.follow;
    if (!f || looking.value) return false;
    const who = cfg.value.charId;
    looking.value = true;
    try {
      const { code } = await findCode(copied ?? f.link, (url) =>
        Host.proxy(url),
      );
      const build = await buildOf(
        code,
        cfg.value.guide ? "guide" : "target",
        f.name,
      );
      // you may have turned to another character meanwhile
      const c = cfg.value;
      if (c.charId !== who || c.follow?.link !== f.link) return false;
      const mark = markOf(build);
      const old = { guide: c.guide, tree: c.targetTree };
      const lines = mark === f.mark ? [] : diffBuild(old, build, notable);
      c.follow = {
        ...c.follow,
        checkedAt: Date.now(),
        news:
          mark === f.mark
            ? null
            : c.follow.news?.mark === mark
              ? c.follow.news
              : {
                  at: Date.now(),
                  lines: lines.length
                    ? lines
                    : ["Small changes: gem levels, rolls or another stage"],
                  mark,
                  code,
                },
      };
      saveConfig();
      return mark !== f.mark;
    } finally {
      looking.value = false;
    }
  }
  const notable = (id: number) => {
    const n = data.value?.nodes.get(id);
    return n && (n.kind === "n" || n.kind === "k") ? n.name : null;
  };
  /** Take the new state over; the stage you follow and your ticks stay */
  async function takeNews() {
    const f = cfg.value.follow;
    if (!f?.news) return;
    const { mark } = f.news;
    const build = await buildOf(
      f.news.code,
      cfg.value.guide ? "guide" : "target",
      f.name,
    );
    const { guide: g, targetTree: t } = cfg.value;
    if (build.guide && g) {
      build.guide.id = buildId(g);
      build.guide.name = g.name;
      build.guide.done = g.done;
      build.guide.skillPick = sameStage(
        build.guide.skillSets,
        g.skillSets[g.skillPick]?.title,
        build.guide.skillPick,
      );
      build.guide.gearPick = sameStage(
        build.guide.gearSets,
        g.gearSets[g.gearPick]?.title,
        build.guide.gearPick,
      );
    }
    if (edited(g)) shelve(cfg.value, `${g!.name}, with your changes`);
    if (build.tree && t) {
      build.tree.pick = sameStage(
        build.tree.specs,
        t.specs[t.pick]?.title,
        build.tree.pick,
      );
    }
    adopt(build);
    cfg.value.follow = { ...f, mark, news: null };
    saveConfig();
  }
  /** A build read before 1.64 lacks its full items: look them up once more */
  async function fillIn(copied?: string) {
    const { follow: f, guide: g } = cfg.value;
    if (!f || !g || g.code) return;
    const { code } = await findCode(copied ?? f.link, (url) => Host.proxy(url));
    const build = await buildOf(code, "guide", f.name);
    const now = cfg.value.guide;
    // when it changed meanwhile, the checklist tells you and you decide
    if (markOf(build) !== f.mark || now?.name !== g.name || !build.guide)
      return;
    cfg.value.guide = {
      ...build.guide,
      id: buildId(g),
      importedAt: g.importedAt,
      done: g.done,
      skillPick: g.skillPick,
      gearPick: g.gearPick,
    };
    saveConfig();
  }
  /** Stay with what you have; the next change is told again */
  function skipNews() {
    const f = cfg.value.follow;
    if (f?.news) cfg.value.follow = { ...f, mark: f.news.mark, news: null };
    saveConfig();
  }

  /** the followed build's points, as many as your level gives */
  function markFirst() {
    const c = cfg.value;
    if (!data.value || !target.value) return;
    c.myTree = {
      spec: treeAt(data.value, target.value, c.level, needs.value),
      at: Date.now(),
      first: true,
    };
    saveConfig();
  }
  function unmark() {
    cfg.value.myTree = null;
    saveConfig();
  }
  function setMine(ids: number[], lane: Lane | null) {
    const like = mine.value ?? target.value;
    if (!like || otherClass.value) return;
    cfg.value.myTree = {
      spec: mark(mine.value ?? emptyTree(like), ids, lane),
      at: cfg.value.myTree?.at ?? Date.now(),
      ...(cfg.value.myTree?.first && { first: true as const }),
    };
    saveConfig();
  }
  function take(step: Step) {
    let spec = mine.value ?? (target.value && emptyTree(target.value));
    if (!spec || otherClass.value) return;
    const path = chain(data.value!, spec, plan.value?.steps ?? [], step);
    for (const { id, lane } of path) spec = mark(spec, [id], lane);
    cfg.value.myTree = {
      spec,
      at: cfg.value.myTree?.at ?? Date.now(),
      ...(cfg.value.myTree?.first && { first: true as const }),
    };
    saveConfig();
  }

  return {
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
    look,
    looking,
    takeNews,
    skipNews,
    fillIn,
    setMine,
    markFirst,
    unmark,
    take,
    PobError,
  };
});
