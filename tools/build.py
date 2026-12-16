"""LOOP サイトのビルド。data/*.json と src/ からルートの *.html を書き出す。

使い方（Loop フォルダで）:  python tools/build.py

- 店舗情報（営業時間・電話・お知らせ）は data/shop.json、商品と価格は data/products.json の1か所だけを直す
- src/pages/*.html の中の記法
    {{shop.tel}}              … shop.json の値
    {{block:cake_table}}      … 下の BLOCKS の関数が作る HTML
    <x-img src="u:hero/shortcake-window" alt="…" sizes="…" class="…" eager>
                              … Unsplash 写真（800w/1600w の srcset 付き）
    <x-img src="shop:deco-ichigo" alt="…">
                              … お店の写真（assets/img/*.webp）
- 将来 CMS に移行したら、このスクリプトの役割は CMS のテンプレートに置き換わる
"""
from pathlib import Path
from html import escape
import hashlib
import json
import re

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "src"
shop = json.loads((ROOT / "data/shop.json").read_text(encoding="utf-8"))
prod = json.loads((ROOT / "data/products.json").read_text(encoding="utf-8"))
U_SIZES = json.loads((ROOT / "assets/img/unsplash/_sizes.json").read_text(encoding="utf-8"))
S_SIZES = json.loads((ROOT / "assets/img/_sizes.json").read_text(encoding="utf-8"))

shop["tel_link"] = "tel:" + shop["tel"].replace("-", "")
shop["hours_text"] = f'{shop["hours"]["open"].lstrip("0")}〜{shop["hours"]["close"]}'
shop["cafe_text"] = f'{shop["hours"]["open"].lstrip("0")}〜{shop["hours"]["cafe_close"]}'
shop["map_embed"] = "https://www.google.com/maps?output=embed&q=" + shop["map_query"].replace(" ", "+")
shop["map_link"] = "https://www.google.com/maps/search/?api=1&query=" + shop["map_query"].replace(" ", "+")

CAT_LABEL = {"deco": "デコレーション", "animal": "動物シリーズ", "chara": "キャラクター", "choco": "キャラチョコ",
             "3d": "立体ケーキ", "doll": "ドレスドール", "award": "表彰状ケーキ"}


def yen(n):
    return f"{n:,}円"


def img_tag(src, alt="", sizes="100vw", cls="", eager=False, extra=""):
    """u:… は Unsplash（srcset）、shop:… はお店の写真。"""
    load = 'fetchpriority="high" decoding="async"' if eager else 'loading="lazy" decoding="async"'
    c = f' class="{cls}"' if cls else ""
    if src.startswith("u:"):
        key = src[2:]
        w, h = U_SIZES[key]["1600"]
        w8 = U_SIZES[key]["800"][0]
        base = f"assets/img/unsplash/{key}"
        return (f'<img{c} src="{base}-800.webp" srcset="{base}-800.webp {w8}w, {base}-1600.webp {w}w" '
                f'sizes="{sizes}" width="{w}" height="{h}" alt="{escape(alt)}" {load}{extra}>')
    key = src.split(":", 1)[1]
    w, h = S_SIZES[key]
    return f'<img{c} src="assets/img/{key}.webp" width="{w}" height="{h}" alt="{escape(alt)}" {load}{extra}>'


def size_go(go):
    return {"option": "ケーキに追加", "one": "1台"}.get(go, f"{go}号")


def prices_text(p):
    return "／".join(f"{size_go(k)} {yen(v)}" for k, v in p.items())


# ---------- ブロック ----------

def b_cake_table():
    rows = []
    for group, title in (("deco", "デコレーションケーキ"), ("tart", "タルト")):
        items = [c for c in prod["cakes"] if c["group"] == group and c.get("public", True)]
        cols = [s["go"] for s in prod["sizes"] if any(s["go"] in c["prices"] for c in items)]
        head = "".join(f'<th scope="col" class="num">{g}号<small>{next(s["cm"] for s in prod["sizes"] if s["go"]==g)}cm</small></th>' for g in cols)
        body = ""
        for c in items:
            cells = "".join(f'<td class="num">{yen(c["prices"][g]) if g in c["prices"] else "—"}</td>' for g in cols)
            desc = f'<span class="sub">{escape(c["desc"])}</span>' if c["desc"] else ""
            body += f'<tr><th scope="row">{escape(c["name"])}{desc}</th>{cells}</tr>'
        rows.append(f'''<div class="price-block">
  <h3 class="price-block__title">{title}</h3>
  <div class="table-scroll" tabindex="0" role="region" aria-label="{title}の価格表（横にスクロールできます）">
    <table class="price-table"><thead><tr><th scope="col">ケーキ</th>{head}</tr></thead><tbody>{body}</tbody></table>
  </div>
</div>''')
    return "\n".join(rows)


def b_deco_plates():
    """トップ・ケーキページ用：お店の写真があるデコレーションケーキ（カタログ表現）。"""
    out = []
    for c in [c for c in prod["cakes"] if c["img"] and c["group"] == "deco"][:6]:
        low = min(c["prices"].values())
        out.append(f'<li class="plate" data-reveal><a href="cake.html#price">{img_tag(c["img"], c["name"], "(min-width: 900px) 22vw, 45vw")}'
                   f'<span class="plate__name">{escape(c["name"])}</span><span class="plate__price">{yen(low)}〜</span></a></li>')
    return "\n".join(out)


def b_custom_list():
    out = []
    for i, c in enumerate(prod["custom"]):
        how = '<span class="pill pill--web">WEB予約できます</span>' if c["web"] else '<span class="pill pill--tel">電話・店頭で注文</span>'
        lead = f'<span class="pill">受け取りは注文日の{c["lead"]}日後から</span>' if not c.get("option") else ""
        media = (f'<div class="custom__media">{img_tag(c["img"], c["name"], "(min-width: 900px) 30vw, 90vw")}</div>' if c["img"]
                 else f'<div class="custom__media custom__media--type" aria-hidden="true"><span>{escape(CAT_LABEL.get(c["cat"], ""))}</span></div>')
        out.append(f'''<article class="custom" id="item-{c["id"]}" data-reveal>
  {media}
  <div class="custom__body">
    <p class="custom__cat">{escape(CAT_LABEL.get(c["cat"], ""))}</p>
    <h3>{escape(c["name"])}</h3>
    <p class="custom__price">{prices_text(c["prices"])}</p>
    <p>{escape(c["desc"])}</p>
    <p class="pills">{how}{lead}</p>
  </div>
</article>''')
    return "\n".join(out)


def b_gallery():
    out = []
    for g in prod["gallery"]:
        cat = CAT_LABEL.get(g["cat"], "")
        if g["img"]:
            key = g["img"].split(":", 1)[1]
            out.append(f'<li class="g-item" data-cat="{g["cat"]}"><button type="button" class="g-btn" data-lightbox '
                       f'data-full="assets/img/{key}.webp" data-title="{escape(g["title"])}" data-note="{escape(g["note"])}" aria-label="{escape(g["title"])}の写真を拡大">'
                       f'{img_tag(g["img"], g["title"], "(min-width: 900px) 30vw, 45vw")}'
                       f'<span class="g-cap"><small>{cat}</small>{escape(g["title"])}</span></button></li>')
        else:
            out.append(f'<li class="g-item g-item--type" data-cat="{g["cat"]}"><div class="g-type">'
                       f'<small>{cat}</small><b>{escape(g["title"])}</b><span>{escape(g["note"])}</span>'
                       f'<em>制作写真はお店から届きしだい掲載</em></div></li>')
    return "\n".join(out)


def b_cafe_photo():
    out = []
    for m in [m for m in prod["cafe"] if m["img"] and m.get("public", True)]:
        price = yen(m["price"]) if m["price"] else '<span class="tbd">確認中</span>'
        sold = '<span class="soldout">本日分は終了しました</span>' if m.get("soldout") else ""
        out.append(f'''<li class="dish" id="{m["id"]}" data-cat="{m["cat"]}" data-reveal>
  <figure class="dish__media">{img_tag(m["img"], m["name"], "(min-width: 900px) 40vw, 90vw")}</figure>
  <div class="dish__body"><h3>{escape(m["name"])}</h3><p class="dish__price">{price}</p>{sold}<p>{escape(m["desc"])}</p></div>
</li>''')
    return "\n".join(out)


def b_cafe_lines():
    out = []
    for m in [m for m in prod["cafe"] if not m["img"] and m.get("public", True)]:
        price = yen(m["price"]) if m["price"] else '<span class="tbd">確認中</span>'
        desc = f'<span class="line__desc">{escape(m["desc"])}</span>' if m["desc"] else ""
        out.append(f'<li class="line" data-cat="{m["cat"]}"><span class="line__name">{escape(m["name"])}</span>'
                   f'<span class="line__dots" aria-hidden="true"></span><span class="line__price">{price}</span>{desc}</li>')
    return "\n".join(out)


def b_drinks_short():
    out = []
    for m in [m for m in prod["cafe"] if m["cat"] in ("coffee", "drink") and m["price"]][:4]:
        out.append(f'<li><span>{escape(m["name"].split("（")[0])}</span><span>{yen(m["price"])}</span></li>')
    return "\n".join(out)


def b_gift_list():
    out = []
    for g in [g for g in prod["gifts"] if g.get("public", True)]:
        kana = f'<small>（{escape(g["kana"])}）</small>' if g.get("kana") else ""
        media = (img_tag(g["img"], g["name"], "(min-width: 900px) 22vw, 45vw") if g["img"]
                 else f'<span class="gift__noimg" aria-hidden="true">{escape(g["name"][:1])}</span>')
        out.append(f'''<li class="gift" data-cat="{g["cat"]}" data-price="{g["price"]}" data-name="{escape(g["name"] + g["content"])}">
  <button type="button" class="gift__btn" data-gift="{g["id"]}" aria-haspopup="dialog">
    <span class="gift__media">{media}</span>
    <span class="gift__name">{escape(g["name"])}{kana}</span>
    <span class="gift__content">{escape(g["content"])}</span>
    <span class="gift__price">{yen(g["price"])}</span>
  </button>
</li>''')
    return "\n".join(out)


def b_baked_list():
    out = []
    for b in prod["baked"]:
        media = img_tag(b["img"], b["name"], "(min-width: 900px) 18vw, 40vw") if b["img"] else ""
        cls = "baked" + ("" if b["img"] else " baked--text")
        out.append(f'<li class="{cls}" data-reveal>{media}<h3>{escape(b["name"])}</h3><p>{escape(b["desc"])}</p></li>')
    return "\n".join(out)


def b_news():
    out = []
    for n in shop["news"][:4]:
        d = n["date"]
        out.append(f'<li><time datetime="{d}">{d.replace("-", ".")}</time><span class="news__tag">{escape(n["tag"])}</span><span>{escape(n["title"])}</span></li>')
    return "\n".join(out)


def b_access():
    return "\n".join(f"<li>{escape(a)}</li>" for a in shop["access"])


BLOCKS = {k[2:]: v for k, v in globals().items() if k.startswith("b_")}


def data_json():
    """JS（今日の営業・カレンダー・サイズ比較・注文シミュレーター・ギフト詳細）用に埋め込むデータ。"""
    keep = {k: shop[k] for k in ("hours", "closed_weekdays", "holidays", "special_closed", "special_open", "weborder", "tel")}
    d = {"shop": keep, "sizes": prod["sizes"], "cakes": [c for c in prod["cakes"] if c.get("public", True)],
         "custom": prod["custom"], "gifts": prod["gifts"]}
    return json.dumps(d, ensure_ascii=False, separators=(",", ":")).replace("</", "<\\/")


def render(text):
    text = re.sub(r"\{\{block:(\w+)\}\}", lambda m: BLOCKS[m.group(1)](), text)
    text = re.sub(r"\{\{shop\.(\w+)\}\}", lambda m: escape(str(shop[m.group(1)])), text)
    text = text.replace("{{data_json}}", data_json())

    def x_img(m):
        attrs = dict(re.findall(r'(\w+)="([^"]*)"', m.group(1)))
        return img_tag(attrs["src"], attrs.get("alt", ""), attrs.get("sizes", "100vw"), attrs.get("class", ""), " eager" in m.group(1))
    return re.sub(r"<x-img ([^>]*)>", x_img, text)


header = (SRC / "partials/header.html").read_text(encoding="utf-8")
footer = (SRC / "partials/footer.html").read_text(encoding="utf-8")
PAGES = ["index", "cake", "cafe", "gift", "shop"]

for path in sorted((SRC / "pages").glob("*.html")):
    raw = path.read_text(encoding="utf-8")
    m = re.match(r"<!--\n(.*?)\n-->\n", raw, re.S)
    meta = dict(line.split(": ", 1) for line in m.group(1).splitlines()) if m else {}
    body = raw[m.end():] if m else raw
    head = header
    for key in ("title", "description", "body_class"):
        head = head.replace("{{" + key + "}}", meta.get(key, ""))
    for page in PAGES:
        head = head.replace("{{cur_" + page + "}}", ' aria-current="page"' if meta.get("current") == page else "")
    html = render(head + body + footer)
    leftover = re.findall(r"\{\{[^}]+\}\}|<x-img", html)
    if leftover:
        raise SystemExit(f"{path.name}: 置換されていない記法 {leftover[:3]}")
    # CSS/JS の更新がブラウザのキャッシュで反映されない問題を避けるため、内容のハッシュを付ける
    for rel in ("assets/css/site.css", "assets/js/site.js"):
        ver = hashlib.md5((ROOT / rel).read_bytes()).hexdigest()[:8]
        html = html.replace(f'"{rel}"', f'"{rel}?v={ver}"')
    (ROOT / path.name).write_text(html, encoding="utf-8")
    print("built", path.name)
