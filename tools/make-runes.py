#!/usr/bin/env python3
"""Writes main/src/vision/rune-shapes.ts: the strokes of the 33 Expedition runes.
usage: make-runes.py <clone of github.com/saxe78/poe2pricer>
Needs Pillow. Run again when a patch adds runes."""
import json
import pathlib
import sys

from PIL import Image

src = pathlib.Path(sys.argv[1]) / "data" / "runes"
out = pathlib.Path(__file__).parent.parent / "main" / "src" / "vision" / "rune-shapes.ts"
rows = []
for rune in json.loads((src / "runes.json").read_text())["runes"]:
    alpha = Image.open(src / "tome" / (rune["id"] + ".png")).convert("RGBA").split()[3]
    assert alpha.size == (50, 50)
    # two of the pictures carry a haze around the strokes
    hexes = "".join("%x" % (max(0, a - 120) * 15 // 135) for a in alpha.tobytes())
    rows.append((rune["name"]["en"].removesuffix(" Rune"), hexes))
out.write_text(
    "// Made by tools/make-runes.py: how much ink each of 50 x 50 pixels holds, 0 to f.\n"
    "// From the rune data of poe2pricer by saxe78, MIT licence.\n"
    "// https://github.com/saxe78/poe2pricer\n"
    "export const RUNE_SHAPES: Record<string, string> = {\n"
    + "".join(f"  {n}:\n    \"{h}\",\n" for n, h in rows)
    + "};\n"
)
print(len(rows), "runes")
