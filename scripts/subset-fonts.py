"""Regenerate Latin web fonts with fonttools and brotli installed."""

from pathlib import Path

from fontTools import subset
from fontTools.ttLib import TTFont

for path in Path("public/fonts").glob("Libron-*.woff2"):
    font = TTFont(path)
    options = subset.Options()
    options.name_IDs = ["*"]
    options.name_languages = ["*"]
    options.layout_features = ["*"]
    latin = subset.Subsetter(options)
    latin.populate(unicodes=[
        u for u in font.getBestCmap()
        if u <= 255 or 0x2000 <= u <= 0x206F or u in (0x20AC, 0x2122)
    ])
    latin.subset(font)
    # Libron is a reserved font name. Retain the original copyright records.
    for name in font["name"].names:
        if name.nameID in (1, 3, 4, 6, 16, 18, 21, 25):
            name.string = name.toUnicode().replace("Libron", "PainterLatin").encode(name.getEncoding())
    target = path.with_name(path.name.replace("Libron", "PainterLatin"))
    font.save(target)
    print(target, target.stat().st_size)
