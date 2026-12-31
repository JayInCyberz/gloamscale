// What you hold and need yourself, by the steps of What to fix. Shared by the
// Item page, the tag and the stash count, so none says to sell it.
import { computed } from "vue";
import { createGlobalState } from "@vueuse/core";
import { needsOf } from "./shop-list";
import type { Suggestion } from "./suggest";
import { useOffers } from "./use-offers";

type Step = Pick<Suggestion, "buy" | "count" | "title" | "gains">;

/** "Keep 3 of them for yourself: put 3 Greater Storm Runes in your armour." */
export function sayNeed(steps: Step[], name: string, have: number): string {
  const mine = steps.filter((s) => s.buy === name);
  if (!mine.length) return "";
  const [{ count }] = needsOf(mine);
  const titles = mine.map((s) => s.title[0].toLowerCase() + s.title.slice(1));
  const keep =
    have > count
      ? `Keep ${count} of them for yourself`
      : have > 1
        ? "Keep them for yourself"
        : "Keep it for yourself";
  const g = mine.length === 1 ? mine[0].gains[0] : undefined;
  const gain = g ? ` It takes ${g.el} from ${g.from}% to ${g.to}%.` : "";
  const more = have < count ? ` You need ${count - have} more.` : "";
  return `${keep}: ${titles.join(", and ")}.${gain}${more}`;
}

export const useNeeds = createGlobalState(() => {
  const { steps } = useOffers();
  const needs = computed(
    () => new Map(needsOf(steps.value).map((n) => [n.name, n.count])),
  );
  return {
    /** how many of it your next steps take, 0 for none */
    needOf: (name: string) => needs.value.get(name) ?? 0,
    say: (name: string, have: number) => sayNeed(steps.value, name, have),
  };
});
