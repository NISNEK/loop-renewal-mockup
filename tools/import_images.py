"""お店の素材画像を assets/img/*.webp に変換する（1回きりの取り込み用）。

使い方（Loop フォルダで）:  python tools/import_images.py

元画像（大きいので git には入れない。.gitignore 済み）
  assets/src-web/   … WEB予約ページ（いつでもケーキ）に登録されている商品写真・ロゴ
  assets/src-orig/  … 現在のサイト（looploop.net）の写真・バナー・パンフレット
  assets/src-ig/    … Instagram @patisserie_loop の投稿画像
  ルートの モーニングメニュー.JPG / ランチメニュー.JPG … お店から支給されたメニュー表
画像の使用はお店から許可済み（README 参照）。
"""
from pathlib import Path
import json
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "assets/img"
W, O, G = ROOT / "assets/src-web", ROOT / "assets/src-orig", ROOT / "assets/src-ig"
XMAS1 = O / "2026_10_43df8b77ae08f65baa8ace315c8b6996-scaled.jpg"
XMAS2 = O / "2026_10_fec6b9aba3287f47e39ea4209d064d98-scaled.jpg"
DECO1 = O / "2025_10_5b34da074d5f85b7096c3b57c179c128.jpg"
DECO2 = O / "2025_10_df66f7a2c0e21b357b957bb6c6fbbbfc.jpg"
MORNING, LUNCH = ROOT / "モーニングメニュー.JPG", ROOT / "ランチメニュー.JPG"

# 出力名: (元画像, 切り抜き(左,上,右,下) または None, 最大幅, 品質)
JOBS = {
    # デコレーションケーキ（WEB予約ページの商品写真）
    **{f"c-{k}": (W / f"{k}.jpg", None, 1200, 78) for k in (
        "ichigo", "deluxe", "heart", "chocofraise", "namachoco", "fruit-peach", "fruit-pear", "marron",
        "tart-ichigo", "tart-fruit", "tart-cheese", "usagi", "kuma", "buta", "unicorn", "award",
        "chara-photo", "chara-hand", "charachoco", "petit3d")},
    "c-dressdoll": (W / "dressdoll.jpg", (0, 500, 2000, 2833), 900, 78),
    "c-shinkansen": (DECO2, (650, 700, 1240, 1120), 900, 80),
    "c-gender": (DECO1 if False else DECO2, (250, 505, 470, 735), 440, 82),
    # ガトー（現在のサイトの写真）
    **{f"g-{k}": (O / f, None, 600, 80) for k, f in {
        "tartcheese": "2010_08_img0000.jpg", "cardinal": "2010_08_img0003.jpg", "saintmarc": "2010_08_img0004.jpg",
        "chou": "2010_08_img0005.jpg", "classic": "2010_08_img0007.jpg", "short": "2010_08_img0011.jpg",
        "ichigotart": "2010_08_img0014.jpg", "tofu": "2010_08_img0015.jpg", "peach": "2010_08_img0019.jpg",
        "anmitsu": "2010_08_img0026.jpg", "chocofraise": "2010_08_img0027.jpg", "chocoroll": "2010_08_img0031.jpg",
        "fruitroll": "2010_08_img0033.jpg", "fruitshort": "2013_11_4041f0c2d912e449fe0af44748d6b1ad.jpg",
        "applepie": "2013_11_d598e9730b202b8f77d26dc614ae514f.jpg", "namachou": "2016_02_DSC_2673.png",
        "ichigocardinal": "2016_02_DSC_2671.png", "tofu2": "2016_02_DSC_2646.png"}.items()},
    # 焼菓子
    **{f"y-{k}": (O / f, None, 450, 80) for k, f in {
        "financier": "2010_08_img0059.jpg", "financier-choco": "2010_08_img0060.jpg", "cookie-almond": "2010_08_img0062.jpg",
        "cookie-chip": "2010_08_img0064.jpg", "cookie-coconut": "2010_08_img0065.jpg", "cookie-butter": "2010_08_img0066.jpg",
        "macaron": "2010_08_img0070.jpg"}.items()},
    # クリスマス（2026 パンフレットから切り抜き）
    "x-hero": (XMAS1, (1030, 1010, 1630, 2000), 900, 80),
    "x-pair": (XMAS2, (360, 655, 1700, 1268), 1400, 80),
    "x-buche": (XMAS2, (0, 1555, 350, 1870), 600, 82),
    "x-pistache": (XMAS2, (360, 1555, 690, 1870), 600, 82),
    "x-tart": (XMAS2, (680, 1570, 1030, 1915), 600, 82),
    "x-stollen": (XMAS2, (1035, 1280, 1540, 1650), 700, 82),
    "x-berawecka": (XMAS2, (1545, 1280, 2057, 1650), 700, 82),
    "pam-xmas-1": (XMAS1, (0, 557, 2049, 2003), 2000, 78),
    "pam-xmas-2": (XMAS2, (0, 553, 2057, 2003), 2000, 78),
    "pam-deco-1": (DECO1, None, 2400, 78),
    "pam-deco-2": (DECO2, None, 2400, 78),
    # Instagram の投稿画像
    "ig-fukubukuro": (G / "Dfy8ia_kyeg.jpg", None, 640, 82),
    "ig-stollen": (G / "DfY0_CCE9Fs.jpg", None, 640, 82),
    "ig-ice": (G / "Dgg-N9JkYn1.jpg", None, 640, 82),
    "ig-ice2": (G / "DgtiXxIMhgj.jpg", None, 640, 82),
    "ig-xmas": (G / "Dg1XK_lj7lz.jpg", None, 640, 82),
    "ig-fukubukuro2": (G / "Dg4oqpSD5dw.jpg", None, 640, 82),
    "ig-xmas-start": (G / "DeZNbHyE9f7.jpg", None, 640, 82),
    # 過去の季節パンフレット（お知らせ用）
    "n-halloween": (O / "2026_09_9b087280e29e2834c9cc0f6d79ff0cdb.jpg", None, 900, 80),
    "n-hina": (O / "2026_02_9548a6cfc0a702071a42bbf66f1c4619.jpg", None, 900, 80),
    # カフェ（お店支給のメニュー表から写真部分を切り抜き）
    "cafe-morning": (MORNING, (62, 561, 385, 840), 640, 84),
    "cafe-lunch-ham": (LUNCH, (118, 249, 382, 515), 640, 84),
    "cafe-lunch-shrimp": (LUNCH, (638, 548, 904, 813), 640, 84),
    "cafe-lunch-chicken": (LUNCH, (123, 850, 390, 1117), 640, 84),
    "menu-morning": (MORNING, None, 1024, 80),
    "menu-lunch": (LUNCH, None, 1024, 80),
    # ギフト（現在のサイトのギフトページ。並びはサイトの掲載順）
    **{f"gift-{k}": (O / f"gift{i:02d}.png", None, 800, 80) for i, k in enumerate(
        ("leafpie", "florentin", "stick", "madre", "madre-baum", "madre-castella", "washin", "irodori",
         "katarai", "ajiwai", "shion20", "shion12"), 1)},
    # 現在のサイトのバナー・外観
    "bn-reserve": (O / "reservation.png", None, 1000, 85),
    "bn-pamphlet": (O / "banner-2.jpg", None, 750, 85),
    "bn-recruit": (O / "banner-4.jpg", None, 750, 85),
    "lp-title": (O / "title.jpg", None, 900, 85),
}

sizes_path = OUT / "_sizes.json"
sizes = json.loads(sizes_path.read_text(encoding="utf-8")) if sizes_path.exists() else {}
for name, (src, box, maxw, q) in JOBS.items():
    im = Image.open(src)
    im = im.convert("RGBA" if im.mode in ("RGBA", "P", "LA") else "RGB")
    if box:
        im = im.crop(box)
    if im.width > maxw:
        im = im.resize((maxw, round(im.height * maxw / im.width)), Image.LANCZOS)
    im.save(OUT / f"{name}.webp", "WEBP", quality=q, method=6)
    sizes[name] = [im.width, im.height]
    print(f"{name}: {im.width}x{im.height}")
sizes_path.write_text(json.dumps(sizes, ensure_ascii=False, indent=0), encoding="utf-8")
