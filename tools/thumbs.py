"""幅が 900px を超える画像に、640px 幅の小さい版（*-640.webp）を作る。
build.py は小さい版があれば srcset を付け、スマホや小さい表示では軽い方を読み込ませる。
使い方（Loop フォルダで）: python tools/thumbs.py"""
from pathlib import Path
from PIL import Image

IMG = Path(__file__).resolve().parent.parent / "assets" / "img"
made = 0
for p in sorted(IMG.glob("*.webp")):
    if p.stem.endswith("-640"):
        continue
    out = p.with_name(p.stem + "-640.webp")
    with Image.open(p) as im:
        if im.width <= 900:
            continue
        if out.exists() and out.stat().st_mtime >= p.stat().st_mtime:
            continue
        h = round(im.height * 640 / im.width)
        im.convert("RGB").resize((640, h), Image.LANCZOS).save(out, "WEBP", quality=78, method=6)
        made += 1
print(f"作成 {made} 枚")
