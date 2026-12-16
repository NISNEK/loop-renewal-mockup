"""共通のヘッダー・フッターを各ページに組み込んで HTML を書き出す。

使い方（Loop フォルダで）:  python tools/build.py

- src/partials/header.html と footer.html を1回直せば、全ページに反映される
- src/pages/*.html の先頭に書いた title / description / current を使う
- 将来 CMS を導入したら、このスクリプトは不要になる
"""
from pathlib import Path
import re

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "src"
PAGES = ["index", "cake", "cafe", "gift", "shop"]

header = (SRC / "partials/header.html").read_text(encoding="utf-8")
footer = (SRC / "partials/footer.html").read_text(encoding="utf-8")

for name in (p.stem for p in sorted((SRC / "pages").glob("*.html"))):
    raw = (SRC / "pages" / f"{name}.html").read_text(encoding="utf-8")
    m = re.match(r"<!--\n(.*?)\n-->\n", raw, re.S)
    meta = dict(line.split(": ", 1) for line in m.group(1).splitlines()) if m else {}
    body = raw[m.end():] if m else raw
    head = header
    for key in ("title", "description", "head_extra"):
        head = head.replace("{{" + key + "}}", meta.get(key, ""))
    for page in PAGES:
        head = head.replace("{{cur_" + page + "}}", ' aria-current="page"' if meta.get("current") == page else "")
    (ROOT / f"{name}.html").write_text(head + body + footer, encoding="utf-8")
    print("built", f"{name}.html")
