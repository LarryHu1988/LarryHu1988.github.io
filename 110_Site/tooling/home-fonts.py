"""Refresh the optional homepage ranges from a built homepage, then run npm run fonts:sync.
Requires fonttools[woff]. Never modifies the approved original fonts.
"""
import hashlib
import io
import json
import sys
from html.parser import HTMLParser
from pathlib import Path
from fontTools import subset
from fontTools.ttLib import TTFont

SITE = Path(__file__).resolve().parents[1]
MANIFEST = SITE / "content/font-subsets.json"


class Copy(HTMLParser):
    def __init__(self):
        super().__init__()
        self.hidden = 0
        self.chars = set()

    def handle_starttag(self, tag, attrs):
        if tag in ("script", "style"):
            self.hidden += 1
        if tag == "img":
            self.chars.update(dict(attrs).get("alt") or "")

    def handle_endtag(self, tag):
        if tag in ("script", "style"):
            self.hidden -= 1

    def handle_data(self, data):
        if not self.hidden:
            self.chars.update(data)


def split(original, sha, allowed, needed):
    src = SITE / ("public" + original)
    if hashlib.sha256(src.read_bytes()).hexdigest() != sha:
        raise ValueError(original)
    if src.stat().st_size < 8192:
        return None
    font = TTFont(src, recalcTimestamp=False)
    cmap = font.getBestCmap()
    original_chars = set(map(chr, cmap)) if allowed is None else set(allowed)
    keep = original_chars & needed
    if not keep or keep == original_chars:
        return None
    worker = subset.Subsetter()
    worker.populate(unicodes=list(map(ord, keep)))
    worker.subset(font)
    buf = io.BytesIO()
    font.flavor = "woff2"
    font.save(buf)
    data = buf.getvalue()
    if len(data) + 2048 >= src.stat().st_size:
        return None
    digest = hashlib.sha256(data).hexdigest()
    name = f"/fonts/compact/home-{digest[:12]}.woff2"
    target = SITE / ("public" + name)
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_bytes(data)
    return dict(path=name, characters="".join(sorted(keep)), sha256=digest, bytes=len(data))


if __name__ == "__main__":
    home = Copy()
    home.feed(Path(sys.argv[1]).read_text(encoding="utf-8"))
    if len(home.chars) < 100:
        raise ValueError("Expected the exported homepage")
    info = json.loads(MANIFEST.read_text())
    for row in [info, *info["subsets"]]:
        slim = split(row.get("path", "/fonts/noto-serif-sc.woff2"),
                     row.get("sha256", info["baseSha256"]), row.get("characters"), home.chars)
        if slim:
            row["home"] = slim
        else:
            row.pop("home", None)
    MANIFEST.write_text(json.dumps(info, indent=2, ensure_ascii=False) + "\n")
