"""LOOP サイトのビルド。data/*.json と src/ からルートの *.html を書き出す。

使い方（Loop フォルダで）:  python tools/build.py

- 店舗情報・営業カレンダー・お知らせは data/shop.json、商品と価格は data/products.json、
  季節の演出と特集は data/season.json の1か所だけを直す
- src/pages/*.html の中の記法
    {{shop.tel}}              … shop.json の値
    {{block:deco_catalog}}    … 下の b_ で始まる関数が作る HTML
    <x-img src="shop:c-ichigo" alt="…" sizes="…" class="…" eager>
                              … お店の写真（assets/img/*.webp）
- 季節で入れ替わる商品（months）や特集（show）は、ビルドした日付で一度判定し、
  ブラウザでも今日の日付で判定し直す（assets/js/site.js）
- 管理画面のプレビューは data-pid / data-f の目印を使って、ページの該当箇所だけを書き換える
"""
from pathlib import Path
from html import escape
from datetime import date
import hashlib
import json
import re

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "src"
shop = json.loads((ROOT / "data/shop.json").read_text(encoding="utf-8"))
prod = json.loads((ROOT / "data/products.json").read_text(encoding="utf-8"))
season = json.loads((ROOT / "data/season.json").read_text(encoding="utf-8"))
SIZES = json.loads((ROOT / "assets/img/_sizes.json").read_text(encoding="utf-8"))
TODAY = date.today()

shop["tel_link"] = "tel:" + shop["tel"].replace("-", "")
shop["hours_text"] = f'{shop["hours"]["open"].lstrip("0")}〜{shop["hours"]["close"]}'
shop["cafe_text"] = f'{shop["hours"]["open"].lstrip("0")}〜{shop["hours"]["cafe_close"]}'
shop["map_embed"] = "https://www.google.com/maps?output=embed&q=" + shop["map_query"].replace(" ", "+")
shop["map_link"] = "https://www.google.com/maps/search/?api=1&query=" + shop["map_query"].replace(" ", "+")
shop["year"] = str(TODAY.year)
shop["cafe_close"] = shop["hours"]["cafe_close"]
shop["morning_text"] = "〜".join(t.lstrip("0") for t in shop["hours"]["morning"])
shop["lunch_text"] = "〜".join(t.lstrip("0") for t in shop["hours"]["lunch"])
shop["deco_count"] = str(len(prod["cakes"]) + len(prod["custom"]))
season["feature"]["show_str"] = "/".join(season["feature"]["show"])

SIZE_BY_GO = {s["go"]: s for s in prod["sizes"]}
BADGES = prod["badges"]


def yen(n):
    return f"{n:,}円"


def img_tag(src, alt="", sizes="100vw", cls="", eager=False, extra=""):
    """shop:… はお店の写真（assets/img/*.webp）。"""
    load = 'fetchpriority="high" decoding="async"' if eager else 'loading="lazy" decoding="async"'
    c = f' class="{cls}"' if cls else ""
    key = src.split(":", 1)[1]
    w, h = SIZES[key]
    srcset = ""
    if (ROOT / "assets" / "img" / f"{key}-640.webp").exists():
        srcset = f' srcset="assets/img/{key}-640.webp 640w, assets/img/{key}.webp {w}w" sizes="{sizes}"'
    return f'<img{c} src="assets/img/{key}.webp"{srcset} width="{w}" height="{h}" alt="{escape(alt)}" {load}{extra}>'


def size_label(go):
    return {"add": "ケーキに追加", "one": "1本"}.get(go, f"{go}号")


def badge(b):
    return f'<span class="badge badge--{b}">{BADGES[b]["label"]}</span>'


def web_mark(ok):
    return ('<span class="webmark webmark--ok">WEB予約OK</span>' if ok
            else '<span class="webmark webmark--tel">電話・店頭のみ</span>')


def web_sizes(c):
    if isinstance(c["web"], list):
        gos = c["web"]
    elif c["web"]:
        gos = [g for g in c["prices"] if g not in ("add", "one")]
    else:
        gos = []
    if not gos:
        return ""
    return f"{gos[0]}号" if len(gos) == 1 else f"{gos[0]}～{gos[-1]}号"


def rsv_rows(c):
    """商品ごとの予約条件。WEB予約と電話・店頭の違いを同じ形で出す。"""
    ok = bool(c["web"])
    phone = {"today": "当日も承ります", "day": "前日まで", "3day": "3日前まで"}[c["badge"]]
    if ok:
        lead = c.get("lead") or (3 if c["badge"] == "3day" else 2)
        sz = web_sizes(c)
        web = f'受け取りの<b>{lead}日前</b>まで' + (f'<small>（{sz}）</small>' if sz else "")
    else:
        web = '<b class="rcond__no">できません</b>'
    return (f'<dl class="rcond"><div class="rcond__row{"" if ok else " is-no"}"><dt>WEB予約</dt><dd>{web}</dd></div>'
            f'<div class="rcond__row"><dt>電話・店頭</dt><dd>{badge(c["badge"])}<span>{phone}</span></dd></div></dl>')


def months_label(m):
    """[12,1,2,3,4,5] → 12月～5月"""
    if not m:
        return ""
    ms = list(m)
    # 連続の始まり（前の月が含まれない月）を探す
    start = next((x for x in ms if ((x - 2) % 12) + 1 not in ms), ms[0])
    end = start
    while (end % 12) + 1 in ms and (end % 12) + 1 != start:
        end = (end % 12) + 1
    return f"{start}月" if start == end else f"{start}月～{end}月"


def low_price(p):
    return min(p.values())


def months_attr(item):
    m = item.get("months")
    if not m:
        return ""
    hid = "" if TODAY.month in m else " hidden"
    return f' data-months="{",".join(map(str, m))}"{hid}'


def show_attr(rng):
    f, t = rng
    k = TODAY.isoformat()
    hid = "" if f <= k <= t else " hidden"
    return f' data-show="{f}/{t}"{hid}'


def price_chips(c):
    out = []
    for go, v in c["prices"].items():
        s = SIZE_BY_GO.get(go)
        cm = f'<small>{s["cm"]}cm</small>' if s else ""
        out.append(f'<li data-f="p:{go}"><b>{size_label(go)}</b>{cm}<span>{yen(v)}</span></li>')
    return "".join(out)


# ---------- トップ ----------

def b_feature_items():
    out = []
    for i, it in enumerate(season["feature"]["items"]):
        note = f'<span class="xm__note">{escape(it["note"])}</span>' if it.get("note") else ""
        pos = (' style="object-position:%s"' % ("20% 50%" if i == 0 else "80% 50%")) if it["img"] == "shop:x-pair" else ""
        out.append(f'''<li class="xm">
  <figure class="xm__ph">{img_tag(it["img"], it["name"], "(min-width: 900px) 16vw, 44vw", extra=pos)}</figure>
  <h3 class="xm__name">{escape(it["name"])}</h3>
  <p class="xm__price">{escape(it["price"])}</p>{note}
  <p class="xm__desc">{escape(it["desc"])}</p>
</li>''')
    return "\n".join(out)


def b_feature_status():
    """特集の状態（予約受付中など）。日付で切り替わる。"""
    out = []
    prev = "0000-00-00"
    k = TODAY.isoformat()
    for s in season["feature"]["status"]:
        hid = "" if prev < k <= s["until"] else " hidden"
        out.append(f'<div class="fstatus" data-until="{prev}/{s["until"]}"{hid}><span class="fstatus__label">{escape(s["label"])}</span>'
                   f'<p class="fstatus__text">{escape(s["text"])}</p></div>')
        prev = s["until"]
    return "".join(out)


def b_default_hero():
    d = season["default_hero"]
    f = season["feature"]["show"]
    return f'''<div class="hero__feature" data-show-else="{f[0]}/{f[1]}"{"" if not (f[0] <= TODAY.isoformat() <= f[1]) else " hidden"}>
      <figure class="hero__photo">{img_tag(d["img"], d["alt"], "(min-width: 900px) 34vw, 100vw", eager=True)}</figure>
      <div class="hero__card">
        <h2 class="hero__title">{escape(d["title"])}</h2>
        <div class="fstatus"><span class="fstatus__label fstatus__label--ok">{escape(d["label"])}</span><p class="fstatus__text">{escape(d["text"])}</p></div>
        <p class="hero__links"><a class="arrow" href="{d["link"]}">{escape(d["link_text"])}</a></p>
      </div>
    </div>'''


def b_feature_method():
    m = season["feature"].get("method")
    end = season["feature"]["status"][-2]["until"]
    return f'<p class="fmethod" data-until="0000-00-00/{end}"{"" if TODAY.isoformat() <= end else " hidden"}><b>ご予約方法</b>{escape(m)}</p>' if m else ""


def b_feature_pamphlet():
    btns = []
    for i, k in enumerate(season["feature"]["pamphlet"]):
        key = k.split(":", 1)[1]
        btns.append(f'<button type="button" class="pam" data-lightbox data-full="assets/img/{key}.webp" data-title="{escape(season["feature"]["title"])} パンフレット {i + 1}/2">'
                    f'{img_tag(k, f"パンフレット {i + 1}ページ目", "(min-width: 900px) 20vw, 45vw")}<span>{i + 1}ページ目を拡大</span></button>')
    return "".join(btns)


def b_picks():
    out = []
    for p in season["picks"]:
        media = (f'<span class="pick__ph">{img_tag(p["img"], "", "120px")}</span>' if p["img"]
                 else '<span class="pick__ph pick__ph--cal" aria-hidden="true"><svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/></svg></span>')
        if p.get("status"):
            labs, prev = [], "0000-00-00"
            for stt in p["status"]:
                hid = "" if prev < TODAY.isoformat() <= stt["until"] else " hidden"
                labs.append(f'<span class="pick__label" data-until="{prev}/{stt["until"]}"{hid}>{escape(stt["label"])}</span>')
                prev = stt["until"]
            label = "".join(labs)
        else:
            label = f'<span class="pick__label">{escape(p["label"])}</span>'
        out.append(f'''<li class="pick" data-pick="{p["id"]}"{show_attr(p["show"])}><a href="{p["link"]}">
  {media}<span class="pick__body">{label}
  <b class="pick__title">{escape(p["title"])}</b><span class="pick__text">{escape(p["text"])}</span></span></a></li>''')
    return "\n".join(out)


def _ticker_unused():
    k = TODAY.isoformat()
    words = []
    st = next((s for s in season["feature"]["status"] if k <= s["until"]), None)
    if st and season["feature"]["show"][0] <= k <= season["feature"]["show"][1]:
        words.append(f'{season["feature"]["title"]}　{st["label"]}')
    words += [f'{p["title"]}　{p["label"]}' for p in season["picks"] if p["show"][0] <= k <= p["show"][1]]
    words.append("デコレーションケーキはWEB予約できます")
    seq = "".join(f"<span>{escape(w)}</span>" for w in words)
    return f'<div class="ticker__track" aria-hidden="true">{seq}{seq}</div>'


def b_deco_rings():
    """トップ：デコレーションケーキ（円形の写真）。"""
    ids = ["ichigo", "deluxe", "chocofraise", "namachoco", "fruit-peach", "marron", "tart-fruit", "heart"]
    out = []
    for c in [c for c in prod["cakes"] if c["id"] in ids]:
        out.append(f'''<li class="ring" data-pid="cakes:{c["id"]}"><a href="decoration.html#{c["id"]}">
  <span class="ring__ph">{img_tag(c["img"], "", "(min-width: 900px) 18vw, 40vw")}</span>
  <span class="ring__badge">{web_mark(bool(c["web"]))}</span>
  <b class="ring__name" data-f="name">{escape(c["name"])}</b>
  <span class="ring__price"><span data-f="low">{yen(low_price(c["prices"]))}</span>〜</span></a></li>''')
    return "\n".join(out)


def bub_price(c):
    if c["prices"].get("add"):
        return "ケーキに＋" + yen(c["prices"]["add"])
    return yen(low_price(c["prices"])) + "～"


def b_custom_collage():
    ids = ["chara-hand", "chara-photo", "charachoco", "shinkansen", "dressdoll", "unicorn", "petit3d", "award"]
    by = {c["id"]: c for c in prod["custom"]}
    out = []
    for i, k in enumerate(ids):
        c = by[k]
        out.append(f'''<li class="bub bub--{i}" data-pid="custom:{k}"><a href="decoration.html#{k}">
  <span class="bub__ph">{img_tag(c["img"], "", "(min-width: 900px) 22vw, 45vw")}</span>
  <span class="bub__cap"><b data-f="name">{escape(c["name"])}</b><span class="bub__price">{bub_price(c)}</span>{web_mark(c["web"])}</span></a></li>''')
    return "\n".join(out)


def b_menu_nav():
    items = [("decoration.html", "c-ichigo", "デコレーションケーキ", "4号から・WEB予約"),
             ("decoration.html#custom", "c-chara-photo", "キャラクター・立体", "写真やイラストで"),
             ("menu.html#gateau", "g-short", "ガトー", "ショーケースのケーキ"),
             ("menu.html#yakigashi", "madre-k", "焼菓子", "マドレーヌ・しおん"),
             ("menu.html#cafe", "cafe-morning", "カフェ", "モーニング・ランチ"),
             ("gift.html", "gift-irodori", "ギフト", "詰め合わせ12種類")]
    out = []
    for href, img, name, sub in items:
        out.append(f'<li><a href="{href}"><span class="mnav__ph">{img_tag("shop:" + img, "", "(min-width: 900px) 160px, 30vw")}</span><b>{name}</b><span>{sub}</span></a></li>')
    return "".join(out)


def b_news_top():
    return news_items(shop["news"][:4], compact=True)


def b_ig_grid():
    out = []
    for p in shop["instagram_posts"]:
        out.append(f'<li><a href="{p["url"]}" target="_blank" rel="noopener">{img_tag(p["img"], p["alt"], "(min-width: 900px) 15vw, 32vw")}'
                   f'<span class="sr-only">（Instagramが開きます）</span></a></li>')
    return "\n".join(out)


# ---------- デコレーションケーキ ----------

def b_deco_index():
    """ページ先頭：全種類をすぐ見られる一覧（写真・名前・最安値）。"""
    out = []
    for c in prod["cakes"] + prod["custom"]:
        kind = "cakes" if c in prod["cakes"] else "custom"
        hid = "" if c.get("public", True) else " hidden"
        low = c["prices"].get("add") and "＋" + yen(c["prices"]["add"]) or f'<span data-f="low">{yen(low_price(c["prices"]))}</span>〜'
        out.append(f'<li class="di" data-pid="{kind}:{c["id"]}"{hid}><a href="#{c["id"]}"><span class="di__ph">{img_tag(c["img"], "", "120px")}</span>'
                   f'<b data-f="name">{escape(c["name"])}</b><span class="di__price">{low}</span>'
                   f'<span class="di__mark{"" if (c["web"] if isinstance(c["web"], bool) else bool(c["web"])) else " is-tel"}" aria-label="{"WEB予約できます" if c["web"] else "電話・店頭のみ"}"></span></a></li>')
    return "\n".join(out)


def b_deco_catalog():
    out = []
    for g in [g for g in prod["groups"] if g["id"] != "custom"]:
        cards = []
        for c in [c for c in prod["cakes"] if c["group"] == g["id"]]:
            period = f'<p class="cake__period">販売期間　{escape(months_label(c["months"]) if c.get("months") else c["period"])}</p>' if c.get("period") or c.get("months") else ""
            hid = "" if c.get("public", True) else " hidden"
            cards.append(f'''<article class="cake" id="{c["id"]}" data-pid="cakes:{c["id"]}"{hid}>
  <figure class="cake__ph">{img_tag(c["img"], c["name"], "(min-width: 900px) 26vw, 92vw")}</figure>
  <div class="cake__body">
    <h3 class="cake__name" data-f="name">{escape(c["name"])}</h3>{period}
    <p class="cake__catch">{escape(c["catch"])}</p>
    <p class="cake__desc" data-f="desc">{escape(c["desc"])}</p>
    <ul class="chips" aria-label="サイズと価格">{price_chips(c)}</ul>
    {rsv_rows(c)}{reserve_btn(c)}
  </div>
</article>''')
        out.append(f'<section class="cgroup" id="g-{g["id"]}" aria-labelledby="h-{g["id"]}"><h2 class="cgroup__title" id="h-{g["id"]}">{escape(g["name"])}</h2>'
                   f'<div class="cakes">{"".join(cards)}</div></section>')
    return "\n".join(out)


def b_custom_catalog():
    out = []
    for c in prod["custom"]:
        variants = ""
        if c.get("variants"):
            vs = []
            for v in c["variants"]:
                vi = f'<span class="variant__ph">{img_tag(v["img"], "", "80px")}</span>' if v.get("img") else ""
                vs.append(f'<li class="variant">{vi}<span>{escape(v["name"])}</span></li>')
            variants = f'<ul class="variants" aria-label="種類">{"".join(vs)}</ul>'
        notes = "".join(f"<li>{escape(n)}</li>" for n in c.get("notes", []))
        notes = f'<ul class="cake__notes">{notes}</ul>' if notes else ""
        spec = f'<p class="cake__spec">{escape(c["spec"])}</p>' if c.get("spec") else ""
        chips = price_chips(c)
        if c.get("price_note"):
            chips = chips.replace("円</span>", f"円{escape(c['price_note'])}</span>")
        how = (reserve_btn(c) if c["web"] else
               f'<p class="cake__tel"><a class="btn btn--tel btn--sm" href="{shop["tel_link"]}">電話で注文する {shop["tel"]}</a><span>または店頭で承ります</span></p>')
        out.append(f'''<article class="cake cake--custom{"" if c["web"] else " is-telonly"}" id="{c["id"]}" data-pid="custom:{c["id"]}">
  <figure class="cake__ph">{img_tag(c["img"], c["name"], "(min-width: 900px) 26vw, 92vw")}</figure>
  <div class="cake__body">
    <h3 class="cake__name" data-f="name">{escape(c["name"])}</h3>
    <p class="cake__catch">{escape(c["catch"])}</p>
    <p class="cake__desc" data-f="desc">{escape(c["desc"])}</p>{spec}{variants}
    <ul class="chips" aria-label="サイズと価格">{chips}</ul>
    {rsv_rows(c)}{notes}{how}
  </div>
</article>''')
    return "\n".join(out)


def reserve_btn(c):
    if not c["web"] or c["id"] == "charachoco":
        return ""
    return f'<p class="cake__go"><a class="btn btn--reserve btn--sm" href="reserve.html?cake={c["id"]}">このケーキをWEB予約</a></p>'


def b_size_table():
    rows = "".join(f'<tr><th scope="row">{s["go"]}号</th><td>{s["cm"]}cm</td><td>{s["people"]}</td>'
                   f'<td aria-hidden="true"><span class="sizedot" style="--d:{s["cm"]}"></span></td></tr>' for s in prod["sizes"])
    return (f'<table class="sizes"><caption class="sr-only">ケーキの大きさの目安</caption><thead><tr><th scope="col">号数</th>'
            f'<th scope="col">直径</th><th scope="col">人数の目安</th><th scope="col" aria-hidden="true"></th></tr></thead><tbody>{rows}</tbody></table>')


def b_telonly_names():
    items = [c for c in prod["custom"] if not c["web"]] + [c for c in prod["cakes"] if not c["web"]]
    return "・".join(escape(c["name"]) for c in items)


def b_size_compare():
    """号数を重ねて比べる図（直径の比率は実際と同じ）。"""
    sizes = prod["sizes"]
    web = sorted({g for c in prod["cakes"] for g in (c["web"] or [])}, key=float)
    rings = []
    for s in reversed(sizes):
        r = s["cm"] / 30 * 148
        rings.append(f'<circle cx="160" cy="160" r="{r:.1f}" data-go="{s["go"]}"/>')
    btns = "".join(f'<button type="button" data-go="{s["go"]}" data-cm="{s["cm"]}" data-people="{escape(s["people"])}" '
                   f'data-web="{1 if s["go"] in web else 0}" aria-pressed="{"true" if s["go"] == "5" else "false"}">{s["go"]}号</button>' for s in sizes)
    return f'''<div class="szc" data-szc>
  <svg class="szc__fig" viewBox="0 0 320 320" aria-hidden="true">{"".join(rings)}<text x="160" y="166" text-anchor="middle" data-szc-cm></text></svg>
  <div class="szc__panel">
    <div class="szc__btns" role="group" aria-label="号数を選ぶ">{btns}</div>
    <p class="szc__now" aria-live="polite"><b data-szc-go>5号</b><span data-szc-text>直径15cm・4～6人</span></p>
    <p class="szc__web" data-szc-web></p>
  </div>
</div>'''


def b_telonly_list():
    items = [c for c in prod["custom"] if not c["web"]] + [c for c in prod["cakes"] if not c["web"]]
    return "".join(f'<li><a href="#{c["id"]}">{escape(c["name"])}</a></li>' for c in items)


def b_blackout():
    b = season["feature"]["blackout"]
    return f'<div class="blackout"{show_attr([season["feature"]["show"][0], b["to"]])}><b>年末のご注意</b><p>{escape(b["text"])}</p></div>'


# ---------- メニュー ----------

def menu_card(kind, it, sizes="(min-width: 900px) 22vw, 45vw"):
    ph = (img_tag(it["img"], it["name"], sizes) if it.get("img")
          else f'<span class="noimg" aria-hidden="true">{escape(it["name"][:1])}</span>')
    tag = f'<span class="mc__tag">{escape(it["tag"])}</span>' if it.get("tag") else ""
    price = it.get("price_text") or (yen(it["price"]) if it.get("price") else "")
    period = f'<span class="mc__period">{months_label(it["months"])}の販売</span>' if it.get("months") else ""
    return f'''<li class="mc" data-pid="{kind}:{it["id"]}"{months_attr(it)}>
  <span class="mc__ph">{ph}{tag}</span>{period}
  <b class="mc__name" data-f="name">{escape(it["name"])}</b>
  <span class="mc__price" data-f="price">{price}</span>
  <span class="mc__desc" data-f="desc">{escape(it["desc"])}</span>
</li>'''


def b_gateau():
    return "\n".join(menu_card("gateau", g) for g in prod["gateau"])


def b_baked():
    return "\n".join(menu_card("baked", b) for b in prod["baked"])


def b_ice_sizes():
    return "".join(f'<li><b>{s["name"]}</b><span>{yen(s["price"])}</span></li>' for s in prod["ice"]["sizes"])


def b_lunch():
    out = []
    for it in prod["cafe"]["lunch"]["items"]:
        out.append(f'''<li class="dish" data-pid="lunch:{it["id"]}">
  <span class="dish__ph">{img_tag(it["img"], it["name"], "(min-width: 900px) 16vw, 36vw")}</span>
  <span class="dish__body"><b class="dish__name" data-f="name">{escape(it["name"])}</b><span class="dish__price" data-f="price">{yen(it["price"])}</span>
  <span class="dish__desc" data-f="desc">{escape(it["desc"])}</span></span></li>''')
    return "\n".join(out)


def b_sets():
    return "\n".join(menu_card("sets", s) for s in prod["cafe"]["sets"])


def b_drinks():
    out = []
    for d in prod["cafe"]["drinks"]:
        desc = f'<span class="line__desc">{escape(d["desc"])}</span>' if d.get("desc") else ""
        out.append(f'<li class="line" data-pid="drinks:{d["id"]}"><span class="line__name" data-f="name">{escape(d["name"])}</span>'
                   f'<span class="line__dots" aria-hidden="true"></span><span class="line__price" data-f="price">{yen(d["price"])}</span>{desc}</li>')
    return "\n".join(out)


def b_drink_choice():
    return escape("・".join(prod["cafe"]["drink_choice"]))


# ---------- ギフト ----------

def b_gift_list():
    out = []
    for g in prod["gifts"]:
        kana = f'<small>（{escape(g["kana"])}）</small>' if g.get("kana") else ""
        hid = "" if g.get("public", True) else " hidden"
        out.append(f'''<li class="gift" data-pid="gifts:{g["id"]}" data-price="{g["price"]}"{hid}>
  <span class="gift__ph">{img_tag(g["img"], g["name"] + " " + g["content"], "(min-width: 900px) 24vw, 46vw")}</span>
  <b class="gift__name"><span data-f="name">{escape(g["name"])}</span>{kana}</b>
  <span class="gift__content" data-f="content">{escape(g["content"])}</span>
  <span class="gift__price" data-f="price">{yen(g["price"])}</span>
</li>''')
    return "\n".join(out)


# ---------- お知らせ ----------

def news_items(items, compact=False):
    out = []
    for n in items:
        d = n["date"]
        dt = f'{int(d[:4])}.{int(d[5:7])}.{int(d[8:])}'
        if compact:
            ph = img_tag(n["img"], "", "96px") if n.get("img") else '<span class="noimg noimg--sm" aria-hidden="true"></span>'
            out.append(f'<li class="nl"><a href="news.html#{n["id"]}"><span class="nl__ph">{ph}</span>'
                       f'<span class="nl__meta"><time datetime="{d}">{dt}</time><span class="tag">{escape(n["tag"])}</span></span>'
                       f'<b class="nl__title">{escape(n["title"])}</b></a></li>')
        else:
            imgs = n.get("imgs") or ([n["img"]] if n.get("img") else [])
            gal = ""
            if imgs:
                btns = []
                for k in imgs:
                    key = k.split(":", 1)[1]
                    btns.append(f'<button type="button" class="nb__img" data-lightbox data-full="assets/img/{key}.webp" data-title="{escape(n["title"])}" aria-label="{escape(n["title"])}の画像を拡大">'
                                f'{img_tag(k, "", "(min-width: 900px) 24vw, 80vw")}</button>')
                gal = f'<div class="nb__imgs">{"".join(btns)}</div>'
            out.append(f'''<article class="nb" id="{n["id"]}">
  <div class="nb__text"><p class="nb__meta"><time datetime="{d}">{dt}</time><span class="tag">{escape(n["tag"])}</span></p>
  <h2 class="nb__title">{escape(n["title"])}</h2>
  <p class="nb__body">{escape(n["body"])}</p></div>{gal}
</article>''')
    return "\n".join(out)


def b_news_all():
    return news_items(shop["news"])


# ---------- 店舗・求人 ----------

def b_access():
    return "\n".join(f"<li>{escape(a)}</li>" for a in shop["access"])


def b_recruit():
    out = []
    for j in shop["recruit"]["jobs"]:
        rows = "".join(f'<tr><th scope="row">{escape(k)}</th><td>{escape(v)}</td></tr>' for k, v in j["rows"])
        out.append(f'<section class="job"><h2 class="job__title">{escape(j["title"])}</h2><p class="job__status">{escape(j["status"])}</p>'
                   f'<table class="spec">{rows}</table></section>')
    return "\n".join(out)


def b_recruit_lead():
    return escape(shop["recruit"]["lead"])


def b_recruit_apply():
    return escape(shop["recruit"]["apply"])


BLOCKS = {k[2:]: v for k, v in globals().items() if k.startswith("b_")}


def data_json():
    """JS（今日の営業・カレンダー・季節の演出・WEB予約・管理画面プレビュー）用に埋め込むデータ。"""
    keep = {k: shop[k] for k in ("hours", "closed_weekdays", "holidays", "special_closed", "special_open", "special_hours",
                                 "cafe_closed", "cafe_closed_note", "weborder", "tel", "email", "notice")}
    f = season["feature"]
    d = {"shop": keep, "sizes": prod["sizes"], "badges": BADGES, "cakes": prod["cakes"], "custom": prod["custom"],
         "season": {"themes": season["themes"], "feature": {k: f[k] for k in ("id", "theme", "show", "title", "status", "blackout")},
                    "picks": season["picks"]}}
    return json.dumps(d, ensure_ascii=False, separators=(",", ":")).replace("</", "<\\/")


def theme_today():
    md = TODAY.strftime("%m-%d")
    for t in season["themes"]:
        hit = (t["from"] <= md <= t["to"]) if t["from"] <= t["to"] else (md >= t["from"] or md <= t["to"])
        if hit:
            return t["id"]
    return ""


def render(text):
    text = re.sub(r"\{\{block:(\w+)\}\}", lambda m: BLOCKS[m.group(1)](), text)
    text = re.sub(r"\{\{shop\.(\w+)\}\}", lambda m: escape(str(shop[m.group(1)])), text)
    text = re.sub(r"\{\{season\.(\w+)\}\}", lambda m: escape(str(season["feature"][m.group(1)])), text)
    text = re.sub(r"\{\{prod\.(\w+)\.(\w+)\}\}", lambda m: escape(str(prod[m.group(1)][m.group(2)])), text)
    text = text.replace("{{data_json}}", data_json()).replace("{{theme}}", theme_today())

    def x_img(m):
        attrs = dict(re.findall(r'(\w+)="([^"]*)"', m.group(1)))
        return img_tag(attrs["src"], attrs.get("alt", ""), attrs.get("sizes", "100vw"), attrs.get("class", ""), " eager" in m.group(1))
    return re.sub(r"<x-img ([^>]*)>", x_img, text)


header = (SRC / "partials/header.html").read_text(encoding="utf-8")
footer = (SRC / "partials/footer.html").read_text(encoding="utf-8")
PAGES = ["index", "news", "decoration", "menu", "gift", "info", "recruit", "reserve"]

for path in sorted((SRC / "pages").glob("*.html")):
    raw = path.read_text(encoding="utf-8")
    m = re.match(r"<!--\n(.*?)\n-->\n", raw, re.S)
    meta = dict(line.split(": ", 1) for line in m.group(1).splitlines()) if m else {}
    body = raw[m.end():] if m else raw
    head = header
    for key in ("title", "description", "body_class", "extra_head"):
        head = head.replace("{{" + key + "}}", meta.get(key, ""))
    for page in PAGES:
        head = head.replace("{{cur_" + page + "}}", ' aria-current="page"' if meta.get("current") == page else "")
    html = render(head + body + footer)
    leftover = re.findall(r"\{\{[^}]+\}\}|<x-img", html)
    if leftover:
        raise SystemExit(f"{path.name}: 置換されていない記法 {leftover[:3]}")
    # CSS/JS の更新がブラウザのキャッシュで反映されない問題を避けるため、内容のハッシュを付ける
    for rel in ("assets/css/site.css", "assets/js/site.js", "assets/js/reserve.js"):
        p = ROOT / rel
        if p.exists():
            ver = hashlib.md5(p.read_bytes()).hexdigest()[:8]
            html = html.replace(f'"{rel}"', f'"{rel}?v={ver}"')
    (ROOT / path.name).write_text(html, encoding="utf-8")
    print("built", path.name)
