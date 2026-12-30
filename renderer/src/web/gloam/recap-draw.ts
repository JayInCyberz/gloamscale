// Draws a recap as a picture. Nothing on it names your character or account.
import { glyphOf, GLYPHS, hasArt, lookOf, pictures, toneOf } from "../ui/art";
import { barOf, facts, Recap, sayXp, signed } from "./recap";

export const SIZE = { w: 1200, h: 675 };
const PAD = 60;
const RIGHT = 700;
type Ctx = CanvasRenderingContext2D;

/** a picture from another server would lock the canvas, so it comes through the app */
const through = (url: string) => url.replace(/^https:\/\//, "/proxy/");
function load(url: string): Promise<HTMLImageElement | null> {
  return new Promise((done) => {
    const img = new Image();
    const stop = setTimeout(() => done(null), 5000);
    img.onload = () => (clearTimeout(stop), done(img));
    img.onerror = () => (clearTimeout(stop), done(null));
    img.src = through(url);
  });
}
const FONTS = ["30px Metamorphous", "20px Exo2", "600 20px Exo2"];

function palette() {
  const css = getComputedStyle(document.documentElement);
  const v = (name: string) => css.getPropertyValue(name).trim();
  return {
    c: (name: string, alpha = 1) =>
      `rgb(${v(`--${name}`).split(/\s+/).join(" ")} / ${alpha})`,
    line: (tone: string) => v(`--r-${tone}`) || v("--r-normal"),
  };
}
/** shortened to fit, never squeezed */
function fit(x: Ctx, text: string, wide: number) {
  if (x.measureText(text).width <= wide) return text;
  let t = text;
  while (t && x.measureText(`${t}…`).width > wide) t = t.slice(0, -1);
  return `${t.trimEnd()}…`;
}

export async function drawRecap(
  canvas: HTMLCanvasElement,
  r: Recap,
  fmtEx: (ex: number) => string,
  scale = 2,
) {
  const looks = r.best.map((b) => lookOf(b.art));
  const [imgs] = await Promise.all([
    Promise.all(
      looks.map((l) =>
        pictures.value && l && hasArt(l.icon) ? load(l.icon) : null,
      ),
    ),
    ...FONTS.map((f) => document.fonts.load(f)),
  ]);
  const { w, h } = SIZE;
  const { c, line } = palette();
  canvas.width = w * scale;
  canvas.height = h * scale;
  const x = canvas.getContext("2d")!;
  x.scale(scale, scale);
  const say = (
    text: string,
    at: [number, number],
    font: string,
    color: string,
    align: CanvasTextAlign = "left",
  ) => {
    x.font = font;
    x.fillStyle = color;
    x.textAlign = align;
    x.fillText(text, ...at);
  };

  // ---- the ground, its glow, gold corners
  x.fillStyle = c("g-900");
  x.fillRect(0, 0, w, h);
  const glow = x.createRadialGradient(w * 0.72, -60, 0, w * 0.72, -60, 760);
  glow.addColorStop(0, c("glow", 0.42));
  glow.addColorStop(1, c("glow", 0));
  x.fillStyle = glow;
  x.fillRect(0, 0, w, h);
  x.strokeStyle = c("g-700");
  x.lineWidth = 1.5;
  x.strokeRect(20, 20, w - 40, h - 40);
  x.strokeStyle = c("e-500");
  x.lineWidth = 3;
  for (const [cx, cy, dx, dy] of [
    [20, 20, 1, 1],
    [w - 20, 20, -1, 1],
    [20, h - 20, 1, -1],
    [w - 20, h - 20, -1, -1],
  ]) {
    x.beginPath();
    x.moveTo(cx + 44 * dx, cy);
    x.lineTo(cx, cy);
    x.lineTo(cx, cy + 44 * dy);
    x.stroke();
  }

  // ---- whose app, and when
  x.fillStyle = c("e-500");
  x.beginPath();
  x.arc(PAD + 15, 76, 15, 0, 7);
  x.fill();
  x.fillStyle = c("g-900");
  x.beginPath();
  x.arc(PAD + 17.4, 74.2, 12.9, 0, 7);
  x.fill();
  say("Gloamscale", [PAD + 42, 87], "32px Metamorphous", c("e-400"));
  const day = new Date(r.at).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
  say(
    [r.className, r.league, day].filter(Boolean).join("  ·  "),
    [w - PAD, 84],
    "20px Exo2",
    c("g-400"),
    "right",
  );

  // ---- what it came to
  const top = r.xp ? 0 : 34;
  say("Session profit", [PAD, 168 + top], "24px Exo2", c("g-400"));
  say(
    signed(r.net, fmtEx),
    [PAD - 4, 262 + top],
    "600 92px Exo2",
    r.net < 0 ? "#f87171" : c("g-100"),
  );
  facts(r, fmtEx).forEach(([label, value], i) => {
    const at = [PAD + (i % 3) * 196, 338 + top + Math.floor(i / 3) * 92];
    say(label, [at[0], at[1]], "20px Exo2", c("g-400"));
    say(value, [at[0], at[1] + 36], "600 30px Exo2", c("g-100"));
  });

  // ---- the best of it
  say("Best drops", [RIGHT, 168 + top], "28px Metamorphous", c("g-100"));
  const rule = x.createLinearGradient(RIGHT, 0, w - PAD, 0);
  rule.addColorStop(0, c("e-500", 0.8));
  rule.addColorStop(1, c("e-500", 0));
  x.fillStyle = rule;
  x.fillRect(RIGHT, 184 + top, w - PAD - RIGHT, 1.5);
  if (!r.best.length) {
    say("Nothing with a price", [RIGHT, 226 + top], "22px Exo2", c("g-400"));
  }
  r.best.forEach((b, i) => {
    const y = 206 + top + i * 98;
    const side = 80;
    const kind = looks[i]?.category;
    const edge = line(toneOf(b.rarity || looks[i]?.rarity, kind) ?? "normal");
    const lit = x.createRadialGradient(
      RIGHT + 40,
      y + 46,
      0,
      RIGHT + 40,
      y + 46,
      56,
    );
    lit.addColorStop(0, `color-mix(in srgb, ${edge} 32%, transparent)`);
    lit.addColorStop(1, `color-mix(in srgb, ${edge} 0%, transparent)`);
    x.fillStyle = c("g-900");
    x.fillRect(RIGHT, y, side, side);
    x.fillStyle = lit;
    x.fillRect(RIGHT, y, side, side);
    x.strokeStyle = edge;
    x.lineWidth = 1.5;
    x.strokeRect(RIGHT, y, side, side);
    const img = imgs[i];
    if (img?.naturalWidth) {
      const f = Math.min(66 / img.naturalWidth, 66 / img.naturalHeight);
      const [iw, ih] = [img.naturalWidth * f, img.naturalHeight * f];
      x.drawImage(img, RIGHT + (side - iw) / 2, y + (side - ih) / 2, iw, ih);
    } else {
      x.save();
      x.translate(RIGHT + 8, y + 8);
      x.scale(2, 2);
      x.lineWidth = 1.6;
      x.lineJoin = x.lineCap = "round";
      x.stroke(new Path2D(GLYPHS[glyphOf(kind)]));
      x.restore();
    }
    x.font = "23px Exo2";
    const many = b.count > 1 ? ` ×${b.count}` : "";
    const wide = w - PAD - RIGHT - 100;
    const name = fit(x, b.name, wide - x.measureText(many).width) + many;
    say(name, [RIGHT + 100, y + 33], "23px Exo2", edge);
    say(fmtEx(b.ex), [RIGHT + 100, y + 66], "600 26px Exo2", c("g-100"));
  });

  // ---- XP
  if (r.xp) {
    const y = 556;
    const bar = barOf(r.xp);
    const wide = w - 2 * PAD;
    say(`Level ${bar.low}`, [PAD, y - 14], "20px Exo2", c("g-400"));
    say(
      `${sayXp(r.xp)}`,
      [w / 2, y - 14],
      "600 22px Exo2",
      c("e-400"),
      "center",
    );
    say(String(bar.high), [w - PAD, y - 14], "20px Exo2", c("g-400"), "right");
    x.fillStyle = c("g-700");
    x.fillRect(PAD, y, wide, 12);
    x.fillStyle = c("e-600");
    x.fillRect(PAD, y, wide * bar.from, 12);
    x.fillStyle = c("e-400");
    x.fillRect(PAD + wide * bar.from, y, wide * (bar.to - bar.from), 12);
  }
  say(
    "Loot at asking prices. Not affiliated with Grinding Gear Games.",
    [PAD, h - 48],
    "17px Exo2",
    c("g-500"),
  );
}
