// What someone changed in the build you follow. No Vue here.
import type { GuideBuild, GuidePiece, TargetTree } from "./config";
import { STAT_LABELS } from "./build";
import { slotWords } from "./config";

export interface BuildState {
  guide: GuideBuild | null;
  tree: TargetTree | null;
}

/** Tells one state of a build from the next, whatever the code around it looks like */
export function markOf({ guide, tree }: BuildState): string {
  const text = JSON.stringify([
    guide && [
      guide.className,
      guide.ascendancy,
      guide.skillSets.map((s) => [s.title, s.skills]),
      guide.gearSets.map((s) => [
        s.title,
        // the item's text came later, and says nothing the rest doesn't
        s.gear.map(({ text: _, own: _own, ...g }) => g),
      ]),
    ],
    tree?.specs.map((s) => [s.title, s.nodes, s.sets]),
  ]);
  let a = 0x811c9dc5;
  let b = 5381;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    a = Math.imul(a ^ c, 0x01000193);
    b = Math.imul(b, 33) ^ c;
  }
  return (a >>> 0).toString(36) + (b >>> 0).toString(36);
}

/** The same stage in the other state: by its title, else the one in use there */
export function sameStage<T extends { title: string }>(
  sets: T[],
  title: string | undefined,
  pick: number,
): number {
  const i = sets.findIndex((s) => s.title === title);
  return i === -1 ? Math.min(pick, Math.max(0, sets.length - 1)) : i;
}

const lower = (key: string) => (STAT_LABELS[key] ?? key).toLowerCase();
const titleOf = (g: GuidePiece) => (g.rarity === "Unique" ? g.name : g.base);

export function diffBuild(
  old: BuildState,
  now: BuildState,
  nameOf: (node: number) => string | null,
): string[] {
  const out: string[] = [];
  if (old.guide && now.guide) {
    const a = old.guide.skillSets[old.guide.skillPick];
    const b =
      now.guide.skillSets[
        sameStage(now.guide.skillSets, a?.title, now.guide.skillPick)
      ];
    const was = new Map(a?.skills.map((s) => [s.name, s]));
    const is = new Map(b?.skills.map((s) => [s.name, s]));
    const added = [...is.keys()].filter((n) => !was.has(n));
    const gone = [...was.keys()].filter((n) => !is.has(n));
    if (added.length) out.push(`New skills: ${added.join(", ")}`);
    if (gone.length) out.push(`Dropped skills: ${gone.join(", ")}`);
    for (const [name, s] of is) {
      const before = was.get(name)?.supports;
      if (!before) continue;
      const plus = s.supports.filter((x) => !before.includes(x));
      const minus = before.filter((x) => !s.supports.includes(x));
      const parts = [
        plus.length && `adds ${plus.join(", ")}`,
        minus.length && `drops ${minus.join(", ")}`,
      ].filter(Boolean);
      if (parts.length) out.push(`${name}: ${parts.join("; ")}`);
    }

    const g = old.guide.gearSets[old.guide.gearPick];
    const h =
      now.guide.gearSets[
        sameStage(now.guide.gearSets, g?.title, now.guide.gearPick)
      ];
    const wore = new Map(g?.gear.map((p) => [p.slot, p]));
    for (const p of h?.gear ?? []) {
      const before = wore.get(p.slot);
      const slot = p.slot;
      if (!before) out.push(`${slot}: now ${titleOf(p)}`);
      else if (titleOf(before) !== titleOf(p)) {
        out.push(`${slot}: ${titleOf(p)} instead of ${titleOf(before)}`);
      } else if (p.rarity !== "Unique") {
        const had = new Set(before.mods.map((m) => m.key));
        const fresh = [
          ...new Set(p.mods.map((m) => m.key).filter((k) => !had.has(k))),
        ];
        if (fresh.length) {
          out.push(
            `New ${slotWords(slot)} with ${fresh.map(lower).join(", ")}`,
          );
        }
      }
    }
    for (const kind of ["skillSets", "gearSets"] as const) {
      const had = new Set(old.guide[kind].map((s) => s.title));
      const more = now.guide[kind]
        .map((s) => s.title)
        .filter((t) => !had.has(t));
      if (more.length) {
        out.push(
          `New ${kind === "skillSets" ? "skill" : "gear"} stage: ${more.join(", ")}`,
        );
      }
    }
  }
  const t = old.tree?.specs[old.tree.pick];
  if (t && now.tree) {
    const u = now.tree.specs[sameStage(now.tree.specs, t.title, now.tree.pick)];
    const had = new Set(t.nodes);
    const has = new Set(u?.nodes);
    const plus = [...has].filter((n) => !had.has(n));
    const minus = [...had].filter((n) => !has.has(n));
    if (plus.length || minus.length) {
      const names = (ids: number[]) => {
        const known = ids.map(nameOf).filter((n): n is string => n != null);
        return known.length ? `, ${known.slice(0, 4).join(", ")}` : "";
      };
      out.push(
        "Passives: " +
          [
            plus.length && `${plus.length} new${names(plus)}`,
            minus.length && `${minus.length} dropped${names(minus)}`,
          ]
            .filter(Boolean)
            .join("; "),
      );
    }
  }
  return out;
}
