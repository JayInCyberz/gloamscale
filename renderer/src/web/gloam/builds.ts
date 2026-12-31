// The builds you saved for one character. The open one sits in the settings
// themselves, where every page reads it; the others wait on the shelf, each with
// its passive tree, the link it follows and its loot filter. No Vue here.
import type {
  Follow,
  GloamConfig,
  GuideBuild,
  LootConfig,
  SavedPlan,
  TargetTree,
} from "./config";
import { freshWeights } from "./style";

/** builds a character can have besides the open one; each can be 100 KB */
export const SHELF = 11;

/** builds from before 1.64 have no id of their own */
export const buildId = (g: Pick<GuideBuild, "id" | "importedAt"> | null) =>
  g ? (g.id ?? String(g.importedAt)) : "";
/** which build the filter belongs to */
export const buildNow = (cfg: Pick<GloamConfig, "guide">) => buildId(cfg.guide);

/** "My Shadow", then "My Shadow 2" */
export function freeName(name: string, taken: string[]): string {
  if (!taken.includes(name)) return name;
  let n = 2;
  while (taken.includes(`${name} ${n}`)) n++;
  return `${name} ${n}`;
}
export const namesIn = (cfg: GloamConfig) => [
  ...(cfg.guide ? [cfg.guide.name] : []),
  ...cfg.planner.shelf.map((p) => p.guide.name),
];

/** The game's folder and what went wrong with it belong to no build */
const choicesOf = ({ folder: _, failed: __, ...own }: LootConfig) =>
  JSON.parse(JSON.stringify(own)) as SavedPlan["loot"];

/** Puts the open build on the shelf. `as`: a copy under another name */
export function shelve(cfg: GloamConfig, as?: string) {
  const { planner, loot } = cfg;
  if (!cfg.guide) return;
  const open = { guide: cfg.guide, tree: cfg.targetTree, follow: cfg.follow };
  // two builds must not share a part that changes
  const { guide, tree, follow } = as
    ? (JSON.parse(JSON.stringify(open)) as typeof open)
    : open;
  const id = as ? `${Date.now()}c` : buildId(guide);
  planner.shelf = [
    {
      at: Date.now(),
      guide: {
        ...guide,
        id,
        name: as ? freeName(as, namesIn(cfg)) : guide.name,
      },
      tree,
      // a copy is yours; two that follow one link would tell the news twice
      follow: as ? null : follow,
      loot: choicesOf(loot),
    },
    ...planner.shelf.filter((p) => buildId(p.guide) !== id),
  ];
}

/** Opens another build. It starts with the filter choices of the one before. */
export function openNew(
  cfg: GloamConfig,
  build: {
    guide: GuideBuild | null;
    tree: TargetTree | null;
    follow: Follow | null;
  },
) {
  const { follow } = build;
  // the same link read again is the same build, unless you changed it
  const again =
    follow && cfg.follow?.link === follow.link && !edited(cfg.guide)
      ? cfg.guide
      : null;
  if (again && build.guide) {
    build.guide.id = buildId(again);
    build.guide.name = again.name;
  } else {
    shelve(cfg);
    const old =
      follow &&
      cfg.planner.shelf.find(
        (p) => p.follow?.link === follow.link && !edited(p.guide),
      );
    if (old && build.guide) {
      cfg.planner.shelf = cfg.planner.shelf.filter((p) => p !== old);
      build.guide.id = buildId(old.guide);
      build.guide.name = old.guide.name;
      if (old.loot) Object.assign(cfg.loot, old.loot);
    } else {
      if (build.guide)
        build.guide.name = freeName(
          build.guide.name,
          cfg.planner.shelf.map((p) => p.guide.name),
        );
      cfg.loot.saved = null;
    }
  }
  cfg.guide = build.guide;
  if (build.tree || !again) cfg.targetTree = build.tree;
  cfg.follow = follow;
  freshWeights(cfg);
}

/** Turns to a build on the shelf, with its loot filter */
export function openSaved(cfg: GloamConfig, id: string): boolean {
  const p = cfg.planner.shelf.find((x) => buildId(x.guide) === id);
  if (!p) return false;
  shelve(cfg);
  cfg.planner.shelf = cfg.planner.shelf.filter((x) => x !== p);
  cfg.guide = p.guide;
  cfg.targetTree = p.tree;
  cfg.follow = p.follow;
  const { folder, failed } = cfg.loot;
  if (p.loot) cfg.loot = { ...p.loot, folder, ...(failed ? { failed } : {}) };
  freshWeights(cfg);
  return true;
}

/** changed by hand on the planner, so a newer version would wipe your work */
export const edited = (g: GuideBuild | null) =>
  g != null &&
  (g.skillSets.some((s) => s.own) ||
    g.gearSets.some((s) => s.gear.some((p) => p.own)));
