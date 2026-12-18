"""季節ごとの飾り（見出しの小さなリース・区切りの帯・縞）の CSS を作り、site.css の
/* season:start */ 〜 /* season:end */ の間を書き換える。
色や形を変えたいときは THEMES を直して `python tools/season_css.py` を実行する。"""
import math
import pathlib
import re
import urllib.parse

ROOT = pathlib.Path(__file__).resolve().parent.parent
CSS = ROOT / "assets" / "css" / "site.css"

THEMES = {
    # leaf: 葉の色, dot: 実・花の色, shape: 葉の形, stripe: 縞の色（ヘッダー下・スマホ下部）
    "christmas": dict(leaf=["#1F4A38", "#2F6B4F"], dot=["#C62F3D", "#C9A24D"], shape="holly",
                      stripe=["#B3262E", "#FFFFFF", "#1F4A38", "#FFFFFF"]),
    "newyear": dict(leaf=["#2C4A3A", "#3E6A50"], dot=["#C0262D", "#E2B84C"], shape="pine",
                    stripe=["#C0262D", "#FFFFFF", "#E2B84C", "#FFFFFF"]),
    "hina": dict(leaf=["#7FA05C", "#A9C07D"], dot=["#E68FAA", "#F4D35E"], shape="petal",
                 stripe=["#E68FAA", "#FFFFFF", "#7FA05C"]),
    "spring": dict(leaf=["#6E9F5C", "#97BF7A"], dot=["#F2A9B5", "#F2D66B"], shape="petal",
                   stripe=["#F2A9B5", "#FFFFFF", "#F2D66B", "#FFFFFF"]),
    "summer": dict(leaf=["#3E9A86", "#6FC0AE"], dot=["#4FA9DB", "#F2C94C"], shape="drop",
                   stripe=["#4FA9DB", "#FFFFFF", "#9AD3F0", "#FFFFFF"]),
    "halloween": dict(leaf=["#5A3A78", "#7A5A98"], dot=["#E07B2A", "#F2A541"], shape="star",
                      stripe=["#E07B2A", "#2E2238", "#7A5A98", "#2E2238"]),
}


def uri(svg):
    return 'url("data:image/svg+xml,' + urllib.parse.quote(svg, safe=" =:/'-.,()") + '")'


def leaf(shape, x, y, rot, col, s=1.0):
    t = f'transform="translate({x:.1f} {y:.1f}) rotate({rot:.0f}) scale({s})"'
    if shape == "holly":
        return f'<path {t} fill="{col}" d="M0-7C2-5 4-6 3-3 5-2 5 0 3 0 5 1 5 3 3 3 4 6 2 5 0 7-2 5-4 6-3 3-5 3-5 1-3 0-5 0-5-2-3-3-4-6-2-5 0-7Z"/>'
    if shape == "pine":
        return f'<path {t} fill="{col}" d="M0-7 1.5-2 5-1 1.5.5 0 7-1.5.5-5-1-1.5-2Z"/>'
    return f'<ellipse {t} fill="{col}" rx="2.4" ry="5.6"/>'


def marker(th):
    """見出しの前に置く小さなリース（ループの丸はそのまま）"""
    out = []
    n = 14
    for k in range(n):
        a = k / n * math.tau
        x, y = 16 + math.cos(a) * 11, 16 + math.sin(a) * 11
        out.append(leaf(th["shape"], x, y, math.degrees(a) + 90 + (25 if k % 2 else -25), th["leaf"][k % 2], .78))
    for k in range(5):
        a = k / 5 * math.tau + .4
        out.append(f'<circle cx="{16 + math.cos(a) * 11:.1f}" cy="{16 + math.sin(a) * 11:.1f}" r="2.3" fill="{th["dot"][k % 2]}"/>')
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">' + "".join(out) + "</svg>"


def band(th):
    """区切りの帯（横に並ぶ葉と実）"""
    out = []
    for k in range(4):
        x = 8 + k * 16
        out.append(leaf(th["shape"], x, 11, 60 if k % 2 else -60, th["leaf"][k % 2], .95))
        out.append(f'<circle cx="{x + 8}" cy="{8 if k % 2 else 14}" r="2.4" fill="{th["dot"][k % 2]}"/>')
    return '<svg xmlns="http://www.w3.org/2000/svg" width="64" height="22" viewBox="0 0 64 22">' + "".join(out) + "</svg>"


def stripe(cols):
    w = 10
    stops = []
    for i, c in enumerate(cols):
        stops.append(f"{c} {i * w}px {(i + 1) * w}px")
    return f"repeating-linear-gradient(-45deg, {', '.join(stops)})"


def build():
    lines = ["/* season:start — tools/season_css.py が作る部分。直接直さない */"]
    for tid, th in THEMES.items():
        lines.append(f'[data-theme="{tid}"] {{ --mark: {uri(marker(th))}; --band: {uri(band(th))}; --stripe: {stripe(th["stripe"])}; }}')
    lines.append("/* season:end */")
    return "\n".join(lines)


def main():
    s = CSS.read_text(encoding="utf-8")
    block = build()
    if "/* season:start" in s:
        s = re.sub(r"/\* season:start.*?/\* season:end \*/", lambda m: block, s, flags=re.S)
    else:
        s = s.replace("/* ---------- 季節のガーランド", block + "\n\n/* ---------- 季節のガーランド", 1)
    CSS.write_text(s, encoding="utf-8")
    print("season css updated")


if __name__ == "__main__":
    main()
