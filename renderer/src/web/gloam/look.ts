// How drops look on the floor. Labels are like parchment: the hotter and
// lighter the label, the more it is worth. A green edge means your build uses
// it, a blue one that nobody can tell the worth yet, teal is for gems.
export interface Label {
  text: string;
  back: string;
  edge: string;
  size: number;
}
const INK = "24 17 10";
const GOLD = "236 212 154";
const NONE = "0 0 0 0";

/** Price steps, dearest first. The last one is always your own number. */
export const STEPS: Label[] = [
  { text: "84 8 130", back: "242 237 226 240", edge: "84 8 130 255", size: 42 },
  { text: "160 6 6", back: "242 237 226 240", edge: "160 6 6 255", size: 41 },
  { text: INK, back: "235 158 56 245", edge: "255 226 170 255", size: 39 },
  { text: GOLD, back: "112 88 52 240", edge: "236 212 154 255", size: 38 },
  { text: GOLD, back: "40 31 17 235", edge: "184 153 102 255", size: 36 },
];
/** worth keeping, but it says nothing */
export const QUIET: Label = {
  text: "214 196 158",
  back: "0 0 0 170",
  edge: NONE,
  size: 33,
};
export const FAINT: Label = {
  text: "166 156 134",
  back: "0 0 0 150",
  edge: NONE,
  size: 29,
};
/** for your build */
export const YOURS: Label = {
  text: INK,
  back: "234 208 148 255",
  edge: "120 255 104 255",
  size: 39,
};
/** can be worth a lot, only identifying tells */
export const MAYBE: Label = {
  text: GOLD,
  back: "28 38 60 240",
  edge: "116 196 255 255",
  size: 37,
};
export const TABLET: Label = {
  text: "255 182 104",
  back: "44 38 35 240",
  edge: "255 150 72 255",
  size: 36,
};
const WAYSTONE: Label = { ...TABLET, text: "244 122 96" };
const GEM_TOP: Label = {
  text: INK,
  back: "34 168 160 255",
  edge: "255 255 255 255",
  size: 39,
};
export const GEM: Label = {
  text: "62 190 182",
  back: "0 0 0 190",
  edge: "30 140 134 255",
  size: 34,
};
const UNIQUE: Label = {
  text: "48 27 13",
  back: "190 106 44 245",
  edge: "48 27 13 255",
  size: 39,
};
/** a unique that sells for little */
export const CHEAP_UNIQUE: Label = {
  text: "200 118 58",
  back: "0 0 0 160",
  edge: NONE,
  size: 32,
};

const full = (c: string) => (c.split(" ").length < 4 ? `${c} 255` : c);
export const colors = (l: Label) => [
  `SetFontSize ${l.size}`,
  `SetTextColor ${full(l.text)}`,
  `SetBorderColor ${full(l.edge)}`,
  `SetBackgroundColor ${full(l.back)}`,
];
export const css = (c: string) => `rgb(${c.split(" ").slice(0, 3).join(", ")})`;

/** The label for one of NeverSink's blocks, by its kind and how loud it is */
function labelFor(kind: string, sound: number, icon: number): Label | null {
  if (/^(gold|questlikeexception|decorators|leveling)/.test(kind)) return null;
  if (/^gems/.test(kind)) {
    return sound === 6 || (sound && icon === 0) ? GEM_TOP : GEM;
  }
  if (/^uniques/.test(kind)) return sound ? UNIQUE : CHEAP_UNIQUE;
  if (/^waystones/.test(kind)) return WAYSTONE;
  if (/^fragments/.test(kind)) return TABLET;
  if (sound === 6) return STEPS[0];
  // the white bases for Orbs of Chance have the sound of a dear thing
  if (sound === 1) return /^(chancing|exotic)/.test(kind) ? MAYBE : STEPS[1];
  if (sound === 2) return icon < 2 ? STEPS[3] : STEPS[4];
  return sound ? MAYBE : null;
}

/** NeverSink's filter in the same look. What it shows and plays stays. */
export function repaint(base: string): string {
  return base.replace(
    /^Show # .*\$type->(\S+).*\n(?:[ \t]+\S.*(?:\n|$))+/gm,
    (whole, kind: string) => {
      const has = (word: string) =>
        new RegExp(`^\\s+${word}\\b ?(\\S*)`, "m").exec(whole);
      if (
        has("Continue") ||
        !(has("SetTextColor") ?? has("SetBackgroundColor"))
      )
        return whole;
      const icon = has("MinimapIcon");
      const label = labelFor(
        kind,
        Number(has("PlayAlertSound")?.[1] ?? 0),
        icon ? Number(icon[1]) : 2,
      );
      if (!label) return whole;
      const lines = whole.trimEnd().split("\n");
      return [
        ...lines.filter((l) => !/^\s+Set(\w+Color|FontSize)\b/.test(l)),
        ...colors(label).map((c) => `\t${c}`),
        "",
      ].join("\n");
    },
  );
}
