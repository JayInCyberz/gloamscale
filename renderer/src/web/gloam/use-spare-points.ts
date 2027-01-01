// Where unspent passive points do most, tried on your whole build.
import { computed, type ComputedRef } from "vue";
import { AppConfig } from "../Config";
import { pointsAdd } from "./full-damage";
import { both, sayGain } from "./gains";
import { bestNear, nearPoints } from "./tree";
import { useTree } from "./use-tree";

/** "Attack Damage (+5.6% damage) and …"; empty until it is known */
export function useSparePoints(free: ComputedRef<number>) {
  const { open, data, mine, about, pointsOf } = useTree();
  return computed(() => {
    if (free.value < 1 || !mine.value) return "";
    if (!data.value) {
      void open();
      return "";
    }
    const cfg = AppConfig().gloam;
    const near = nearPoints(data.value, mine.value, Math.min(5, free.value));
    const tried = near.map((p) => {
      const swap = { on: p.path.map((id): [number, number] => [id, 0]) };
      const damage = pointsAdd(cfg, swap);
      const survival = pointsAdd(cfg, swap, false, "pointsGuard");
      return damage === undefined || survival === undefined
        ? null
        : { ...p, gain: { damage, survival, whole: true } };
    });
    if (!tried.length || tried.includes(null)) return "";
    let left = free.value;
    // small points often stand in a row, all of them the same
    const picks = new Map<string, number>();
    for (const p of bestNear(
      tried.map((t) => ({ ...t!, more: both(t!.gain) })),
      12,
    )) {
      const points = p.path.length > 1 ? `${pointsOf(p.path.length)}, ` : "";
      const say = `${about(p.goal).name} (${points}${sayGain(p.gain)}`;
      if (p.path.length > left || (picks.size === 3 && !picks.has(say)))
        continue;
      left -= p.path.length;
      picks.set(say, (picks.get(say) ?? 0) + 1);
    }
    const names = [...picks].map(([say, n]) =>
      n > 1 ? `${n} × ${say} each)` : `${say})`,
    );
    const last = names.pop();
    return names.length ? `${names.join(", ")} and ${last}` : (last ?? "");
  });
}
