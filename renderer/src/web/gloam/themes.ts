// The looks to choose from. Their colors are in src/assets/themes.css.
export const THEMES = [
  { id: "eclipse", name: "Eclipse", hint: "Black and gold" },
  { id: "gloam", name: "Gloam", hint: "The teal of earlier versions" },
  { id: "vaal", name: "Vaal", hint: "Dried blood and embers" },
] as const;
export type Theme = (typeof THEMES)[number]["id"];

export function applyTheme(id: string | undefined) {
  document.documentElement.dataset.theme = THEMES.some((t) => t.id === id)
    ? id
    : THEMES[0].id;
}
