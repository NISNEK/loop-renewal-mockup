/* patisserie LOOP v3 — サイト共通の動き
   ・今日の営業（特別営業日・臨時休業・カフェ休業に対応）・お知らせバー
   ・季節の判定（data-show / data-months / data-until）と季節の演出（ロゴのリース・雪や花びら）
   ・スマホのメニュー・画面下の固定ボタン・画像の拡大・ギフトの予算絞り込み・営業カレンダー
   ・管理画面のプレビュー（?preview=1 のとき、管理画面で編集中の内容を反映） */
(function () {
  "use strict";
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var dataEl = $("#loop-data");
  var DATA = dataEl ? JSON.parse(dataEl.textContent) : {};
  var reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  var params = new URLSearchParams(location.search);
  var PREVIEW = params.get("preview") === "1";

  /* ---------- 管理画面プレビュー用の上書き ---------- */
  var DRAFT = null;
  if (PREVIEW) {
    try { DRAFT = JSON.parse(localStorage.getItem("loop-admin-draft") || "null"); } catch (e) { DRAFT = null; }
    if (DRAFT && DRAFT.shop && DATA.shop) Object.keys(DRAFT.shop).forEach(function (k) { DATA.shop[k] = DRAFT.shop[k]; });
    if (DRAFT && DRAFT.theme) document.documentElement.dataset.theme = DRAFT.theme;
    if (DRAFT && DRAFT.items) Object.keys(DRAFT.items).forEach(function (pid) {
      var p = pid.split(":"), list = DATA[p[0]], d = DRAFT.items[pid];
      if (!Array.isArray(list)) return;
      list.forEach(function (c) {
        if (String(c.id) !== p[1]) return;
        if (d.soldout != null) c.soldout = d.soldout;
        if (d.public != null) c.public = d.public;
        if (d.name != null) c.name = d.name;
        if (d.prices) c.prices = Object.assign({}, c.prices, d.prices);
      });
    });
    if (params.get("date")) window.__LOOP_TODAY = params.get("date");
  }

  /* ---------- 日付 ---------- */
  function pad(n) { return (n < 10 ? "0" : "") + n; }
  function iso(d) { return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); }
  function parse(s) { var p = s.split("-"); return new Date(+p[0], +p[1] - 1, +p[2]); }
  var NOW = window.__LOOP_TODAY ? parse(window.__LOOP_TODAY) : new Date();
  if (window.__LOOP_TODAY) NOW.setHours(12);
  var TODAY = iso(NOW);
  var WD = ["日", "月", "火", "水", "木", "金", "土"];

  /* 1日の営業：{closed, open, close, cafe, short} */
  function dayInfo(key) {
    var s = DATA.shop || {};
    var d = parse(key);
    var info = { key: key, closed: false, open: s.hours.open, close: s.hours.close, cafe: true, short: false };
    var holiday = (s.holidays || []).indexOf(key) >= 0;
    if ((s.closed_weekdays || []).indexOf(d.getDay()) >= 0 && !holiday) info.closed = true;
    if ((s.special_open || []).indexOf(key) >= 0) info.closed = false;
    if ((s.special_closed || []).indexOf(key) >= 0) info.closed = true;
    var sh = (s.special_hours || {})[key];
    if (sh && !info.closed) { info.open = sh[0]; info.close = sh[1]; info.short = true; }
    (s.cafe_closed || []).forEach(function (r) { if (key >= r[0] && key <= r[1]) info.cafe = false; });
    if (info.closed) info.cafe = false;
    return info;
  }
  window.LOOP = { DATA: DATA, dayInfo: dayInfo, iso: iso, parse: parse, today: TODAY, WD: WD };
  function t(s) { return s.replace(/^0/, ""); }

  /* ---------- 今日の営業 ---------- */
  function renderToday() {
    if (!DATA.shop) return;
    var info = dayInfo(TODAY);
    var hm = pad(NOW.getHours()) + ":" + pad(NOW.getMinutes());
    var text, state;
    if (info.closed) {
      var n = new Date(NOW), next;
      for (var i = 1; i < 14; i++) { n.setDate(n.getDate() + 1); next = dayInfo(iso(n)); if (!next.closed) break; }
      text = "本日はお休みです（次の営業は " + (n.getMonth() + 1) + "/" + n.getDate() + "（" + WD[n.getDay()] + "）" + t(next.open) + "〜）";
      state = "is-closed";
    } else if (hm < info.open) { text = "本日は " + t(info.open) + "〜" + info.close + " 営業"; state = "is-open"; }
    else if (hm < info.close) { text = "ただいま営業中（" + info.close + "まで）"; state = "is-open"; }
    else { text = "本日の営業は終了しました"; state = "is-closed"; }
    if (!info.closed && !info.cafe) text += "・カフェはお休み";
    $$("[data-today]").forEach(function (el) {
      el.classList.remove("is-open", "is-closed"); el.classList.add(state);
      var tx = $("[data-today-text]", el); if (tx) tx.textContent = text;
    });
    $$("[data-cafe-status]").forEach(function (el) {
      var r = (DATA.shop.cafe_closed || []).filter(function (r) { return TODAY <= r[1]; })[0];
      if (r && TODAY >= r[0]) { el.textContent = DATA.shop.cafe_closed_note; el.hidden = false; }
      else if (r) { el.textContent = DATA.shop.cafe_closed_note; el.hidden = false; }
      else el.hidden = true;
    });
  }

  /* ---------- お知らせバー ---------- */
  function renderNotice() {
    var n = DATA.shop && DATA.shop.notice, bar = $("[data-notice]");
    if (!bar || !n) return;
    if (!n.on || !n.text) { bar.hidden = true; return; }
    $("[data-notice-text]", bar).textContent = n.text;
    $("[data-notice-link]", bar).setAttribute("href", n.link || "info.html");
    bar.hidden = false;
    document.documentElement.style.setProperty("--nb", bar.offsetHeight + "px");
  }

  /* 季節の一覧（下書きがあれば、管理画面で変えた期間・飾りを使う） */
  function seasonThemes() {
    var base = ((DATA.season || {}).themes || []), ov = (PREVIEW && DRAFT && DRAFT.seasons) || {};
    return base.map(function (t) { var o = ov[t.id] || {}, r = {}, k; for (k in t) r[k] = t[k]; for (k in o) r[k] = o[k]; if (o.fx) r.fx = Object.assign({}, t.fx || {}, o.fx); return r; });
  }

  /* ---------- 季節の判定（ビルド日と今日が違っても正しく出す） ---------- */
  function seasonal() {
    var m = NOW.getMonth() + 1;
    $$("[data-show]").forEach(function (el) { var r = el.dataset.show.split("/"); el.hidden = !(TODAY >= r[0] && TODAY <= r[1]); });
    $$("[data-months]").forEach(function (el) { el.hidden = el.dataset.months.split(",").map(Number).indexOf(m) < 0; });
    $$("[data-until]").forEach(function (el) { var r = el.dataset.until.split("/"); el.hidden = !(TODAY > r[0] && TODAY <= r[1]); });
    $$("[data-show-else]").forEach(function (el) { var r = el.dataset.showElse.split("/"); el.hidden = TODAY >= r[0] && TODAY <= r[1]; });
    var themes = seasonThemes(), md = TODAY.slice(5), th = "";
    themes.forEach(function (x) {
      if (x.on === false) return;
      var hit = x.from <= x.to ? (md >= x.from && md <= x.to) : (md >= x.from || md <= x.to);
      if (hit && !th) th = x.id;
    });
    if (PREVIEW && params.get("theme")) th = params.get("theme") === "none" ? "" : params.get("theme");
    else if (PREVIEW && DRAFT && DRAFT.theme) th = DRAFT.theme;
    document.documentElement.dataset.theme = th;
    /* 季節ごとに、どの飾りを出すか（管理画面の「季節」で切り替え） */
    var cur = themes.filter(function (x) { return x.id === th; })[0], fx = (cur && cur.fx) || {};
    ["wreath", "garland", "snow", "pattern", "mark", "stripe", "band"].forEach(function (k) { document.documentElement.classList.toggle("fx-off-" + k, fx[k] === false); });
  }

  /* ---------- 季節の飾り：ロゴのまわりのリース ---------- */
  var DECO = {
    christmas: { leaf: ["#1F4A38", "#2F6B4F", "#3F7F5D"], dot: ["#B3262E", "#D23B3B", "#C9A24D"], shape: "holly" },
    newyear: { leaf: ["#2C4A3A", "#3E6A50"], dot: ["#C0262D", "#E2B84C", "#fff"], shape: "pine" },
    hina: { leaf: ["#7FA05C", "#A9C07D"], dot: ["#E68FAA", "#F4B9C9", "#fff"], shape: "petal" },
    spring: { leaf: ["#6E9F5C", "#97BF7A"], dot: ["#F2A9B5", "#F7C9D0", "#F2D66B"], shape: "petal" },
    summer: { leaf: ["#3E9A86", "#6FC0AE"], dot: ["#4FA9DB", "#9AD3F0", "#F2C94C"], shape: "drop" },
    halloween: { leaf: ["#5A3A78", "#7A5A98"], dot: ["#E07B2A", "#F2A541", "#2E2238"], shape: "star" }
  };
  function rnd(seed) { return function () { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; }; }
  function buildWreath() {
    var svg = $("[data-wreath-deco]");
    if (!svg) return;
    var theme = document.documentElement.dataset.theme, d = DECO[theme];
    svg.innerHTML = "";
    if (!d) return;
    var ns = "http://www.w3.org/2000/svg", R = rnd(7), cx = 200, cy = 200, out = [], i = 0;
    function el(tag, a) { var e = document.createElementNS(ns, tag); for (var k in a) e.setAttribute(k, a[k]); e.style.setProperty("--i", i++); svg.appendChild(e); return e; }
    var N = 76;
    for (var k = 0; k < N; k++) {
      var a = (k / N) * Math.PI * 2 + R() * .08, r = 168 + (R() - .5) * 22;
      var x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r, rot = a * 180 / Math.PI + 90 + (R() - .5) * 70;
      var col = d.leaf[k % d.leaf.length];
      if (d.shape === "holly") el("path", { d: "M0,-15 C4,-11 8,-12 7,-7 C11,-6 11,-2 7,0 C11,2 11,6 7,7 C8,12 4,11 0,15 C-4,11 -8,12 -7,7 C-11,6 -11,2 -7,0 C-11,-2 -11,-6 -7,-7 C-8,-12 -4,-11 0,-15Z", fill: col, transform: "translate(" + x + " " + y + ") rotate(" + rot + ") scale(" + (1 + R() * .35) + ")" });
      else if (d.shape === "pine") el("path", { d: "M0,-14 L3,-4 L10,-2 L3,1 L0,14 L-3,1 L-10,-2 L-3,-4Z", fill: col, transform: "translate(" + x + " " + y + ") rotate(" + rot + ") scale(" + (1 + R() * .3) + ")" });
      else el("ellipse", { cx: 0, cy: 0, rx: 5.5, ry: 13, fill: col, transform: "translate(" + x + " " + y + ") rotate(" + rot + ") scale(" + (.9 + R() * .4) + ")" });
    }
    var M = 36;
    for (var j = 0; j < M; j++) {
      var b = (j / M) * Math.PI * 2 + R() * .2, rr = 168 + (R() - .5) * 26;
      var bx = cx + Math.cos(b) * rr, by = cy + Math.sin(b) * rr, c = d.dot[j % d.dot.length];
      if (d.shape === "petal") el("path", { d: "M0,0 C-6,-8 -3,-14 0,-10 C3,-14 6,-8 0,0Z", fill: c, transform: "translate(" + bx + " " + by + ") rotate(" + (R() * 360) + ") scale(1.6)" });
      else if (d.shape === "star") el("path", { d: "M0,-9 L2.6,-3 L9,-2.8 L4,1.4 L5.6,8 L0,4.4 L-5.6,8 L-4,1.4 L-9,-2.8 L-2.6,-3Z", fill: c, transform: "translate(" + bx + " " + by + ") rotate(" + (R() * 72) + ")" });
      else el("circle", { cx: bx, cy: by, r: 4.5 + R() * 3.5, fill: c, stroke: "rgba(0,0,0,.12)", "stroke-width": .8 });
    }
    if (theme === "christmas" || theme === "newyear") {
      /* てっぺんのリボン */
      el("path", { d: "M200,40 C180,20 160,22 162,40 C164,56 186,50 200,40 C214,50 236,56 238,40 C240,22 220,20 200,40Z M200,40 L188,72 L196,70 L200,40 L204,70 L212,72Z", fill: d.dot[0], stroke: "rgba(0,0,0,.15)", "stroke-width": 1 });
    }
  }

  /* ---------- 季節の飾り：ヒーローとページ見出しの上につるすガーランド ---------- */
  var HANG = { christmas: "ball", newyear: "knot", hina: "flower", spring: "flower", summer: "drop", halloween: "star" };
  function garland() {
    var theme = document.documentElement.dataset.theme, d = DECO[theme];
    $$(".garland").forEach(function (g) { g.remove(); });
    if (!d) return;
    var ns = "http://www.w3.org/2000/svg";
    $$(".hero, .phd, .sec--feature, .ft").forEach(function (host) {
      var W = host.clientWidth;
      if (W < 120) return; /* 非表示（hidden）の区画は幅0なので飾らない */
      var sp = W < 600 ? 2 : W < 1100 ? 3 : 4, H = W < 600 ? 74 : 92, sag = W < 600 ? 26 : 34;
      var svg = document.createElementNS(ns, "svg"), R = rnd(11), i = 0;
      svg.setAttribute("class", "garland"); svg.setAttribute("aria-hidden", "true");
      svg.setAttribute("viewBox", "0 0 " + W + " " + H); svg.setAttribute("width", W); svg.setAttribute("height", H);
      function el(tag, a, parent) { var e = document.createElementNS(ns, tag); for (var k in a) e.setAttribute(k, a[k]); (parent || svg).appendChild(e); return e; }
      var seg = W / sp;
      for (var s = 0; s < sp; s++) {
        var x0 = s * seg, x1 = x0 + seg;
        /* 葉を弧に沿って並べる */
        var n = Math.round(seg / 9);
        for (var k = 0; k <= n; k++) {
          var t = k / n, x = x0 + seg * t, y = 6 + Math.sin(Math.PI * t) * sag + (R() - .5) * 5;
          var rot = (R() - .5) * 120 + (t < .5 ? 60 : -60), col = d.leaf[k % d.leaf.length];
          if (d.shape === "holly") el("path", { d: "M0,-11 C3,-8 6,-9 5,-5 C8,-4 8,-1 5,0 C8,1 8,4 5,5 C6,9 3,8 0,11 C-3,8 -6,9 -5,5 C-8,4 -8,1 -5,0 C-8,-1 -8,-4 -5,-5 C-6,-9 -3,-8 0,-11Z", fill: col, transform: "translate(" + x + " " + y + ") rotate(" + rot + ")" });
          else el("ellipse", { cx: 0, cy: 0, rx: 4, ry: 9.5, fill: col, transform: "translate(" + x + " " + y + ") rotate(" + rot + ")" });
          if (k % 3 === 1) el("circle", { cx: x + (R() - .5) * 6, cy: y + (R() - .5) * 6, r: 2.6 + R() * 1.6, fill: d.dot[k % d.dot.length] });
        }
        /* 弧のいちばん下につるす飾り（ゆれる） */
        var cx = x0 + seg / 2, cy = 6 + sag, len = 10 + Math.round(R() * 10);
        var grp = el("g", { class: "garland__drop", style: "--d:" + (-(s * 1.3)).toFixed(1) + "s", transform: "translate(" + cx + " " + cy + ")" });
        el("line", { x1: 0, y1: 0, x2: 0, y2: len, stroke: "rgba(0,0,0,.35)", "stroke-width": 1 }, grp);
        var c = d.dot[s % d.dot.length], kind = HANG[theme];
        if (kind === "ball") { el("rect", { x: -3, y: len - 1, width: 6, height: 5, rx: 1, fill: "#C9A24D" }, grp); el("circle", { cx: 0, cy: len + 13, r: 10, fill: c }, grp); el("circle", { cx: -3.5, cy: len + 9, r: 3, fill: "rgba(255,255,255,.55)" }, grp); }
        else if (kind === "star") el("path", { d: "M0,-11 L3.2,-3.6 L11,-3.4 L4.9,1.7 L6.8,9.7 L0,5.4 L-6.8,9.7 L-4.9,1.7 L-11,-3.4 L-3.2,-3.6Z", fill: c, transform: "translate(0 " + (len + 11) + ")" }, grp);
        else if (kind === "drop") el("path", { d: "M0,-11 C6,-3 9,2 9,6 A9,9 0 0 1 -9,6 C-9,2 -6,-3 0,-11Z", fill: c, transform: "translate(0 " + (len + 9) + ")" }, grp);
        else if (kind === "flower") { var fg = el("g", { transform: "translate(0 " + (len + 10) + ")" }, grp); for (var p = 0; p < 5; p++) el("ellipse", { cx: 0, cy: -5.5, rx: 4.2, ry: 6, fill: c, transform: "rotate(" + p * 72 + ")" }, fg); el("circle", { cx: 0, cy: 0, r: 3, fill: "#F2D66B" }, fg); }
        else { el("circle", { cx: 0, cy: len + 10, r: 9, fill: "none", stroke: c, "stroke-width": 3 }, grp); el("circle", { cx: 0, cy: len + 10, r: 3.5, fill: d.dot[1] }, grp); }
        /* つなぎ目のリボン */
        if (s > 0 && (theme === "christmas" || theme === "newyear")) el("path", { d: "M0,0 C-8,-9 -15,-7 -14,0 C-13,6 -6,5 0,0 C6,5 13,6 14,0 C15,-7 8,-9 0,0Z M0,0 L-6,13 L-2,12 L0,2 L2,12 L6,13Z", fill: d.dot[0], transform: "translate(" + x0 + " 9)" });
      }
      host.classList.add("has-garland");
      host.insertBefore(svg, host.firstChild);
    });
  }

  /* ---------- 季節の演出：雪・花びら・光（ヒーローとページ見出し、動きを減らす設定では出さない） ---------- */
  function particles() {
    if (reduce) return;
    var theme = document.documentElement.dataset.theme;
    var kind = { christmas: "snow", newyear: "snow", hina: "petal", spring: "petal", summer: "bubble", halloween: "star" }[theme];
    if (!kind) return;
    $$(".phd, .sec--feature, .ft").forEach(function (h) { if (!$(".hero__fx", h)) { var c = document.createElement("canvas"); c.className = "hero__fx"; c.setAttribute("data-fx", ""); c.setAttribute("aria-hidden", "true"); h.insertBefore(c, h.firstChild); } });
    $$("[data-fx]").forEach(function (cv) { flakes(cv, kind); });
  }
  function flakes(cv, kind) {
    var ctx = cv.getContext("2d"), W, H, dpr = Math.min(devicePixelRatio || 1, 2), ps = [], run = true, raf;
    function size() { W = cv.clientWidth; H = cv.clientHeight; cv.width = W * dpr; cv.height = H * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0); }
    size(); addEventListener("resize", size);
    var count = Math.round(Math.max(26, Math.min(80, W * H / 9000)));
    for (var i = 0; i < count; i++) ps.push({ x: Math.random() * W, y: Math.random() * H, r: 2 + Math.random() * 3.6, v: .35 + Math.random() * .8, s: Math.random() * 6.28, w: .4 + Math.random(), c: Math.random() < .35 });
    var col = { snow: "#fff", petal: "rgba(236,150,168,.85)", bubble: "rgba(79,169,219,.35)", star: "rgba(242,165,65,.85)" }[kind];
    function crystal(p) {
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.s * .3);
      ctx.strokeStyle = "rgba(150,172,200,.9)"; ctx.lineWidth = 1.3; ctx.lineCap = "round"; ctx.beginPath();
      for (var a = 0; a < 6; a++) { ctx.rotate(Math.PI / 3); ctx.moveTo(0, 0); ctx.lineTo(0, -p.r * 1.8); ctx.moveTo(0, -p.r); ctx.lineTo(p.r * .55, -p.r * 1.45); ctx.moveTo(0, -p.r); ctx.lineTo(-p.r * .55, -p.r * 1.45); }
      ctx.stroke(); ctx.restore();
    }
    function draw() {
      ctx.clearRect(0, 0, W, H);
      ps.forEach(function (p) {
        p.y += p.v * (kind === "bubble" ? -1 : 1); p.s += .012; p.x += Math.sin(p.s) * p.w * .5;
        if (p.y > H + 10) { p.y = -10; p.x = Math.random() * W; }
        if (p.y < -10) { p.y = H + 10; p.x = Math.random() * W; }
        if (kind === "snow" && p.c) { crystal(p); return; }
        ctx.fillStyle = col; ctx.beginPath();
        if (kind === "petal") { ctx.ellipse(p.x, p.y, p.r * 1.5, p.r * .8, p.s, 0, 6.28); }
        else ctx.arc(p.x, p.y, p.r, 0, 6.28);
        if (kind === "snow") { ctx.shadowColor = "rgba(110,130,160,.55)"; ctx.shadowBlur = 4; }
        ctx.fill(); ctx.shadowBlur = 0;
      });
      if (run) raf = requestAnimationFrame(draw);
    }
    new IntersectionObserver(function (es) { run = es[0].isIntersecting; if (run) { cancelAnimationFrame(raf); draw(); } }).observe(cv);
    document.addEventListener("visibilitychange", function () { run = !document.hidden; if (run) { cancelAnimationFrame(raf); draw(); } });
  }

  /* ---------- スマホのメニュー ---------- */
  function menu() {
    var sheet = $("[data-sheet]"), openBtn = $("[data-menu-open]");
    if (!sheet || !openBtn) return;
    openBtn.addEventListener("click", function () { sheet.showModal(); openBtn.setAttribute("aria-expanded", "true"); });
    sheet.addEventListener("close", function () { openBtn.setAttribute("aria-expanded", "false"); });
    $$("[data-menu-close]", sheet).forEach(function (b) { b.addEventListener("click", function () { sheet.close(); }); });
    sheet.addEventListener("click", function (e) {
      if (e.target === sheet) sheet.close();
      var a = e.target.closest("a"); if (a && a.getAttribute("href").indexOf("#") >= 0) sheet.close();
    });
    var here = location.pathname.split("/").pop() || "index.html";
    $$(".sheet__nav a").forEach(function (a) { if (a.getAttribute("href") === here) a.setAttribute("aria-current", "page"); });
    addEventListener("resize", function () { if (innerWidth >= 1100 && sheet.open) sheet.close(); });
  }

  /* ---------- 画面下の固定ボタン（ファーストビューを過ぎたら出す） ---------- */
  function fab() {
    var f = $(".fab"); if (!f) return;
    var on = function () { f.classList.toggle("is-on", scrollY > innerHeight * .6); };
    on(); addEventListener("scroll", on, { passive: true });
  }

  /* ---------- 画像の拡大 ---------- */
  function lightbox() {
    var dlg = $("[data-lightbox-dialog]"); if (!dlg) return;
    var img = $("[data-lightbox-img]", dlg), cap = $("[data-lightbox-cap]", dlg);
    document.addEventListener("click", function (e) {
      var b = e.target.closest("[data-lightbox]"); if (!b) return;
      img.src = b.dataset.full; img.alt = b.dataset.title || ""; cap.textContent = b.dataset.title || "";
      dlg.showModal();
    });
    dlg.addEventListener("click", function (e) { if (e.target === dlg) dlg.close(); });
  }

  /* ---------- スクロールで表示 ---------- */
  function reveal() {
    var sel = ".sec-hd, .xm, .ring, .bub, .cake, .mc, .gift, .meal, .nb, .pick";
    var els = $$(sel);
    if (reduce || !("IntersectionObserver" in window)) return;
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add("is-in"); io.unobserve(e.target); } });
    }, { rootMargin: "0px 0px -8% 0px" });
    els.forEach(function (el) {
      var r = el.getBoundingClientRect();
      if (r.top < innerHeight) return;
      el.setAttribute("data-reveal", ""); io.observe(el);
    });
  }

  /* ---------- 種類のタブ（いま見ている場所を示す） ---------- */
  function tabs() {
    var links = $$(".tabs a[href^='#']"); if (!links.length) return;
    var map = links.map(function (a) { return [a, document.getElementById(a.getAttribute("href").slice(1))]; }).filter(function (x) { return x[1]; });
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (e) {
        if (!e.isIntersecting) return;
        links.forEach(function (a) { a.classList.remove("is-active"); });
        var hit = map.filter(function (x) { return x[1] === e.target; })[0];
        if (hit) { hit[0].classList.add("is-active"); var bar = hit[0].closest(".tabs__in"); bar.scrollTo({ left: hit[0].offsetLeft - bar.clientWidth / 2 + hit[0].offsetWidth / 2 }); }
      });
    }, { rootMargin: "-30% 0px -60% 0px" });
    map.forEach(function (x) { io.observe(x[1]); });
  }

  /* ---------- ギフトの予算 ---------- */
  function budget() {
    var box = $("[data-budget]"); if (!box) return;
    var items = $$("[data-gifts] .gift"), count = $("[data-budget-count]"), empty = $("[data-gifts-empty]");
    function apply(v) {
      var r = v === "all" ? [0, 1e9] : v.split("-").map(Number), n = 0;
      items.forEach(function (li) {
        var p = +li.dataset.price, show = p >= r[0] && p < r[1] && !li.dataset.off;
        li.hidden = !show; if (show) n++;
      });
      count.textContent = n + "種類"; empty.hidden = n > 0;
    }
    box.addEventListener("click", function (e) {
      var b = e.target.closest("[data-budget-v]"); if (!b) return;
      $$("[data-budget-v]", box).forEach(function (x) { x.setAttribute("aria-pressed", x === b ? "true" : "false"); });
      apply(b.dataset.budgetV);
    });
    apply("all");
  }

  /* ---------- 営業カレンダー ---------- */
  function calendars() {
    var box = $("[data-calendar]"); if (!box) return;
    var months = +box.dataset.count || 3, html = "";
    for (var k = 0; k < months; k++) {
      var first = new Date(NOW.getFullYear(), NOW.getMonth() + k, 1);
      var y = first.getFullYear(), m = first.getMonth();
      var days = new Date(y, m + 1, 0).getDate(), notes = [];
      var rows = "<tr>" + new Array(first.getDay() + 1).join("<td></td>");
      for (var d = 1; d <= days; d++) {
        var key = y + "-" + pad(m + 1) + "-" + pad(d), info = dayInfo(key), dt = new Date(y, m, d), cls = [], label = (m + 1) + "月" + d + "日";
        if (info.closed) { cls.push("is-closed"); label += " お休み"; }
        else {
          label += " 営業 " + t(info.open) + "〜" + info.close;
          if (info.short) { cls.push("is-short"); if (notes.indexOf(info.open + info.close) < 0) notes.push(info.open + info.close); }
          if (!info.cafe) { cls.push("is-nocafe"); label += "（カフェお休み）"; }
        }
        if (key === TODAY) cls.push("is-today");
        if (key < TODAY) cls.push("is-past");
        rows += '<td class="' + cls.join(" ") + '"><span aria-label="' + label + '">' + d + "</span></td>";
        if (dt.getDay() === 6 && d < days) rows += "</tr><tr>";
      }
      rows += "</tr>";
      var shortNote = notes.length ? '<p class="cal__note">緑の日は ' + notes.map(function (n) { return t(n.slice(0, 5)) + "〜" + n.slice(5); }).join("・") + " の営業です。</p>" : "";
      html += '<div class="cal"><p class="cal__title">' + y + "年" + (m + 1) + "月</p><table><thead><tr>" +
        WD.map(function (w) { return "<th scope=\"col\">" + w + "</th>"; }).join("") + "</tr></thead><tbody>" + rows + "</tbody></table>" + shortNote + "</div>";
    }
    box.innerHTML = html;
    if (location.hash === "#calendar") requestAnimationFrame(function () { document.getElementById("calendar").scrollIntoView(); });
  }

  /* ---------- 管理画面のプレビュー：商品・お知らせの上書き ---------- */
  function applyDraft() {
    if (!DRAFT || !DRAFT.items) return;
    Object.keys(DRAFT.items).forEach(function (pid) {
      var it = DRAFT.items[pid];
      $$('[data-pid="' + pid + '"]').forEach(function (el) {
        if (it.public === false) { el.hidden = true; el.dataset.off = "1"; return; }
        el.hidden = false; delete el.dataset.off;
        ["name", "desc", "content"].forEach(function (f) { if (it[f] != null) $$('[data-f="' + f + '"]', el).forEach(function (x) { x.textContent = it[f]; }); });
        if (it.price != null) $$('[data-f="price"]', el).forEach(function (x) { x.textContent = it.price_text || (Number(it.price).toLocaleString() + "円"); });
        if (it.prices) {
          Object.keys(it.prices).forEach(function (go) { var c = $('[data-f="p:' + go + '"] span', el); if (c) c.textContent = Number(it.prices[go]).toLocaleString() + "円"; });
          var low = Math.min.apply(null, Object.keys(it.prices).map(function (k) { return +it.prices[k]; }));
          $$('[data-f="low"]', el).forEach(function (x) { x.textContent = low.toLocaleString() + "円"; });
        }
        if (it.img) $$("img", el).slice(0, 1).forEach(function (im) { im.src = it.img; im.removeAttribute("srcset"); });
        var so = $(".soldout", el);
        if (it.soldout && !so) { so = document.createElement("span"); so.className = "soldout"; so.textContent = "本日完売"; so.style.cssText = "position:absolute;right:8px;top:8px;background:#1C1A19;color:#fff;font-weight:700;font-size:.8rem;padding:.15em .8em;border-radius:999px;z-index:2"; var ph = el.querySelector("[class$='__ph']") || el; ph.style.position = "relative"; ph.appendChild(so); }
        if (!it.soldout && so) so.remove();
        $$(".cake__go a", el).forEach(function (a) {
          if (it.soldout) { a.dataset.href = a.dataset.href || a.getAttribute("href"); a.removeAttribute("href"); a.setAttribute("aria-disabled", "true"); a.textContent = "ただいまWEB予約を休止しています"; }
          else if (a.dataset.href) { a.setAttribute("href", a.dataset.href); a.removeAttribute("aria-disabled"); a.textContent = "このケーキをWEB予約"; }
        });
        if (it.price != null && el.dataset.price) el.dataset.price = it.price;
      });
    });
  }
  function previewBanner() {
    var b = document.createElement("div");
    b.textContent = "プレビュー表示中（管理画面で編集中の内容です。まだ公開されていません）";
    b.style.cssText = "position:fixed;left:0;right:0;bottom:0;z-index:99;background:#2360C4;color:#fff;font:700 13px/1.4 sans-serif;padding:8px 12px;text-align:center";
    document.body.appendChild(b);
    addEventListener("storage", function (e) { if (e.key === "loop-admin-draft") { sessionStorage.setItem("loop-pv-y", scrollY); location.reload(); } });
    var y = +sessionStorage.getItem("loop-pv-y");
    if (y) { sessionStorage.removeItem("loop-pv-y"); scrollTo(0, y); }
  }
  /* 管理画面で書いた新着情報を一番上に差し込む */
  function draftNews() {
    if (!DRAFT || !DRAFT.news) return;
    var top = $(".nls"), all = $("[data-news]");
    DRAFT.news.slice().reverse().forEach(function (n) {
      var d = n.date.split("-"), dt = +d[0] + "." + +d[1] + "." + +d[2];
      if (top) { var li = document.createElement("li"); li.className = "nl"; li.innerHTML = '<a href="news.html"><span class="nl__ph"><span class="noimg noimg--sm"></span></span><span class="nl__meta"><time></time><span class="tag"></span></span><b class="nl__title"></b></a>'; fill(li, n, dt); top.insertBefore(li, top.firstChild); if (top.children.length > 4) top.lastElementChild.remove(); }
      if (all) { var ar = document.createElement("article"); ar.className = "nb"; ar.innerHTML = '<div class="nb__text"><p class="nb__meta"><time></time><span class="tag"></span></p><h2 class="nb__title"></h2><p class="nb__body"></p></div>'; fill(ar, n, dt); all.insertBefore(ar, all.firstChild); }
    });
    function fill(el, n, dt) { $("time", el).textContent = dt; $(".tag", el).textContent = n.tag; $("[class$='__title']", el).textContent = n.title; var b = $(".nb__body", el); if (b) b.textContent = n.body; }
  }

  /* ---------- サイズの目安：号数を選ぶと、重ねた円で大きさを比べる ---------- */
  function sizeCompare() {
    var box = $("[data-szc]");
    if (!box) return;
    function pick(b) {
      $$(".szc__btns button", box).forEach(function (x) { x.setAttribute("aria-pressed", x === b); });
      var go = b.dataset.go;
      $$("circle", box).forEach(function (c) { c.classList.toggle("is-on", c.dataset.go === go); c.classList.toggle("is-in", parseFloat(c.dataset.go) < parseFloat(go)); });
      $("[data-szc-go]", box).textContent = go + "号";
      $("[data-szc-text]", box).textContent = "直径" + b.dataset.cm + "cm・" + b.dataset.people;
      $("[data-szc-cm]", box).textContent = b.dataset.cm + "cm";
      $("[data-szc-web]", box).textContent = b.dataset.web === "1" ? "WEB予約で選べる大きさです（ケーキによって選べる号数が違います）。" : "この大きさはお電話・店頭で承ります。";
    }
    box.addEventListener("click", function (e) { var b = e.target.closest(".szc__btns button"); if (b) pick(b); });
    pick($('.szc__btns [aria-pressed="true"]', box) || $(".szc__btns button", box));
  }

  function init() {
    seasonal();
    if (PREVIEW) { applyDraft(); draftNews(); }
    renderToday(); renderNotice();
    buildWreath(); garland(); particles();
    var gw = innerWidth; addEventListener("resize", function () { if (Math.abs(innerWidth - gw) > 40) { gw = innerWidth; garland(); } });
    menu(); fab(); lightbox(); tabs(); budget(); calendars(); sizeCompare(); reveal();
    if (PREVIEW) previewBanner();
    setInterval(renderToday, 60000);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
})();
