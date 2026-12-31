// A piece that looks like an upgrade can take away an attribute that others need,
// or ask for more than you have. What is short is switched off in the game, and
// the numbers don't show it: the engine counts it as if it worked.
import type { EngineLack } from "@ipc/engine";
import { KITS } from "./kit";
import { ATTRS, listed, plainNames } from "./suggest";
import { aOrAn } from "./words";

const nameOf = (attr: EngineLack["attr"]) =>
  ATTRS.find(([a]) => a === attr)![1];

/** `own`: the name of the piece itself, or of all those you try on together */
export function sayLack(l: EngineLack, own: string | string[]): string {
  const name = nameOf(l.attr);
  const have = Math.round(l.have);
  const short = Math.ceil(l.need - l.have);
  const off = plainNames(l.off);
  const many = Array.isArray(own);
  const heavy = off.filter((n) => (many ? own.includes(n) : own === n));
  const it = many ? "this" : "it";
  if (heavy.length)
    return `You can't use ${many ? listed(heavy) : "it"} yet: you would have ${have} ${name}, ${short} too few.`;
  if (off.length)
    return `${many ? "This" : "It"} leaves you ${short} ${name} short, which switches off ${listed(off)}.`;
  return `You are short of ${name} already, and ${it} takes ${Math.ceil(short - l.before)} more: ${short} short in all.`;
}
/** Your attributes aren't known: all there is to go by is what your class gets
 * from its tree. "" when that is what the piece asks for. */
export function sayForeign(
  asks: { str?: number; dex?: number; int?: number } | undefined,
  className: string,
): string {
  const kit = KITS[className];
  if (!asks || !kit) return "";
  const odd = (["str", "dex", "int"] as const)
    .filter((a) => (asks[a] ?? 0) >= 40 && !kit.stats.includes(a))
    .map((a) => {
      const attr = `${a[0].toUpperCase()}${a.slice(1)}` as EngineLack["attr"];
      return `${asks[a]} ${nameOf(attr)}`;
    });
  return odd.length
    ? `It asks for ${listed(odd)}, and ${aOrAn(className)} gets little of that. Look at your own number first.`
    : "";
}
/** For the tag: "34 Dexterity short" */
export const shortLack = (list: EngineLack[]) =>
  list
    .map((l) => `${Math.ceil(l.need - l.have)} ${nameOf(l.attr)} short`)
    .join(", ");
/** the first line of its name, as the engine calls it */
export const ownName = (text: string) =>
  (/^Rarity: .*\r?\n(.*)/m.exec(text)?.[1] ?? "").split(",")[0].trim();
