import isDeepEqual from "fast-deep-equal";

type Plain = Record<string, unknown>;

/**
 * The same settings are open in the overlay and in a browser tab. Take over what
 * the other side changed since `base`, and keep everything else as it is here.
 */
export function mergeChanges<T extends object>(
  local: T,
  base: T | null,
  incoming: T,
  /** keys whose contents are compared one by one, at any depth */
  deeper: string[] = [],
): T {
  if (!base) return incoming;
  const out: Plain = { ...(local as Plain) };
  const was = base as Plain;
  const now = incoming as Plain;
  for (const key of new Set([...Object.keys(now), ...Object.keys(was)])) {
    if (isDeepEqual(now[key], was[key])) continue;
    out[key] =
      deeper.includes(key) && out[key] && was[key] && now[key]
        ? mergeChanges(
            out[key] as Plain,
            was[key] as Plain,
            now[key] as Plain,
            deeper,
          )
        : now[key];
  }
  return out as T;
}
