"""Check the locally served homepage bundle against the previous Noto Serif SC ranges.

Requires fonttools[woff]. To refresh the pack when homepage copy changes, request
the public glyphs with the same Google Fonts text API as sync-fonts.mjs (Noto
Serif SC:wght@400..700), then run this check before deploying. The site itself
only uses local WOFF2 assets. Keep other glyphs in their original fallback packs.
"""
import json
from pathlib import Path
from fontTools.pens.recordingPen import DecomposingRecordingPen
from fontTools.ttLib import TTFont

SITE = Path(__file__).resolve().parents[1]
info = json.loads((SITE / "content/font-subsets.json").read_text())
bundle = info["bundle"]


def load(path):
    return TTFont(SITE / ("public" + path))


def outline(font, glyphs, cp):
    glyph = glyphs[font.getBestCmap()[cp]]
    pen = DecomposingRecordingPen(glyphs)
    glyph.draw(pen)
    return glyph.width, pen.value


merged = load(bundle["path"])
remaining = set(map(ord, bundle["characters"]))
checks = 0
for source in [info, *info["subsets"]]:
    full = source.get("path", "/fonts/noto-serif-sc.woff2")
    base = load(full)
    points = set(map(ord, source["characters"])) if "characters" in source else set(base.getBestCmap())
    hot = source.get("home", {})
    compact = set(map(ord, hot.get("characters", "")))
    for original, group in [(base, points - compact), (load(hot["path"]) if hot else base, compact)]:
        selected = group & remaining
        if not selected:
            continue
        for weight in [400, 500, 600, 700]:
            a, b = [f.getGlyphSet(location={"wght": weight}) for f in (original, merged)]
            for cp in selected:
                if outline(original, a, cp) != outline(merged, b, cp):
                    raise ValueError(f"Glyph mismatch U+{cp:04X} at {weight}")
                checks += 1
        remaining -= selected
if remaining:
    raise ValueError(f"Missing originals for {remaining}")
print(f"Verified {checks} outlines and advances")
