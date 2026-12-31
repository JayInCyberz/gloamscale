// Self-found characters can't trade, so nothing is worth "listing". An item is
// for you, for crafting, or for the ground.
import { ItemRarity, ParsedItem } from "@/parser";
import { FitResult, isPair, slotWords, Verdict } from "./build";

export function selfFound(item: ParsedItem, fit: FitResult): Verdict | null {
  const say = (kind: Verdict["kind"], why: string): Verdict => ({
    kind,
    why,
    provisional: false,
  });
  if (item.isUnidentified) return say("CHECK", "Identify it first.");
  if (item.rarity === ItemRarity.Unique)
    return say(
      "KEEP",
      "A unique. You can't buy one back, so keep it until you are sure.",
    );
  if (item.rarity !== ItemRarity.Rare && item.rarity !== ItemRarity.Magic)
    return null;
  if (!fit.usable)
    return say("SKIP", "Not for your character, and you can't sell it.");
  if (fit.upgrade)
    return say(
      "KEEP",
      fit.wornName
        ? `Better than your ${slotWords(fit.slot!)} (${fit.wornName}).`
        : "Good enough to wear until you find better.",
    );
  return say(
    "SKIP",
    fit.wornName
      ? `Your ${slotWords(fit.slot!)} ${isPair(fit.slot!) ? "are" : "is"} better for you.`
      : "Too little on it for your build.",
  );
}
