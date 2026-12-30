/** keys the game itself needs, the same list the main process refuses */
const GAME = new Set([
  "Ctrl + C",
  "Ctrl + V",
  "Ctrl + A",
  "Ctrl + F",
  "Ctrl + Enter",
  "Home",
  "Delete",
  "Enter",
  "ArrowUp",
  "ArrowRight",
  "ArrowLeft",
]);

/** What won't work with these keys, in words */
export function clashing(
  keys: Array<{ name: string; key: string | null }>,
): string[] {
  const by = new Map<string, Set<string>>();
  for (const { name, key } of keys) {
    if (key) by.set(key, (by.get(key) ?? new Set()).add(name));
  }
  return [...by].flatMap(([key, names]) => {
    if (GAME.has(key))
      return [`${key} belongs to the game, so it can't start anything here.`];
    return names.size > 1
      ? [
          `${key} is set twice: ${[...names].join(" and ")}. Change one of them.`,
        ]
      : [];
  });
}
