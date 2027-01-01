// Shows an item's text on the Item page. Only the browser page has that page, so
// elsewhere there is nothing to inject and no button.
import type { InjectionKey } from "vue";
import type { GloamConfig } from "./config";
import { readCharacter } from "./pob";

export const OPEN_ITEM: InjectionKey<(text: string) => void> =
  Symbol("open item");

/** The text of a piece you wear: kept as copied, or read from your build's code */
export async function wornText(
  cfg: GloamConfig,
  slot: string,
): Promise<string | null> {
  const kept = cfg.worn.find((w) => w.slot === slot)?.text;
  if (kept) return kept;
  const code = cfg.character?.code;
  if (!code) return null;
  const { gear } = await readCharacter(code);
  return gear.find((g) => g.slot === slot)?.item.rawText ?? null;
}
