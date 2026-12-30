// Earlier list prices per item, so you can see which way the price is going
const KEEP = 400;
const APART_MS = 36e5;

export interface Past {
  key: string;
  ex: number;
  at: number;
  /** the price before, at least an hour older */
  before?: { ex: number; at: number };
  /** unset in lists from before 1.26 */
  league?: string;
}

export const earlier = (list: Past[], key: string, league?: string) =>
  list.find(
    (p) => p.key === key && (!p.league || !league || p.league === league),
  );

/** The newest price takes over. One from more than an hour ago becomes "before". */
export function remember(
  list: Past[],
  key: string,
  ex: number,
  now: number,
  league?: string,
): Past[] {
  const old = earlier(list, key, league);
  const before =
    old && now - old.at >= APART_MS ? { ex: old.ex, at: old.at } : old?.before;
  return [
    {
      key,
      ex,
      at: now,
      ...(before && { before }),
      ...(league && { league }),
    },
    ...list.filter((p) => p !== old),
  ].slice(0, KEEP);
}

/** Short and stable, the text itself is not needed */
export function hash(text: string): string {
  let a = 0xdeadbeef;
  let b = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    a = Math.imul(a ^ c, 2654435761);
    b = Math.imul(b ^ c, 1597334677);
  }
  return (a >>> 0).toString(36) + (b >>> 0).toString(36);
}

export async function loadHistory(): Promise<Past[]> {
  try {
    const list = (await (await fetch("/history")).json()) as unknown;
    return Array.isArray(list) ? (list as Past[]) : [];
  } catch {
    return [];
  }
}

export function saveHistory(list: Past[]) {
  fetch("/history", {
    method: "POST",
    headers: { "x-gloamscale": "1" },
    body: JSON.stringify(list),
  }).catch(() => {});
}
