/* patisserie LOOP v2 — サイト全体の動き
   データは <script id="loop-data">（tools/build.py が data/*.json から埋め込む）を使う */
(() => {
  "use strict";
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const DATA = JSON.parse($("#loop-data")?.textContent || "{}");
  const SHOP = DATA.shop || {};
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const yen = (n) => n.toLocaleString("ja-JP") + "円";
  const WD = ["日", "月", "火", "水", "木", "金", "土"];

  /* ---------- 日本時間の「今」 ---------- */
  function nowJST() {
    const p = Object.fromEntries(new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Tokyo", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false, weekday: "short",
    }).formatToParts(new Date()).map((x) => [x.type, x.value]));
    const date = new Date(Date.UTC(+p.year, +p.month - 1, +p.day));
    return { date, min: (+p.hour % 24) * 60 + +p.minute };
  }
  const ymd = (d) => d.toISOString().slice(0, 10);
  const addDays = (d, n) => new Date(d.getTime() + n * 864e5);
  const toMin = (t) => { const [h, m] = t.split(":").map(Number); return h * 60 + m; };
  const fmtDate = (d) => `${d.getUTCMonth() + 1}月${d.getUTCDate()}日（${WD[d.getUTCDay()]}）`;

  function isOpenDay(d) {
    const k = ymd(d);
    if ((SHOP.special_closed || []).includes(k)) return false;
    if ((SHOP.special_open || []).includes(k)) return true;
    if ((SHOP.holidays || []).includes(k)) return true;
    return !(SHOP.closed_weekdays || []).includes(d.getUTCDay());
  }
  function nextOpen(d) { for (let i = 1; i < 30; i++) { const n = addDays(d, i); if (isOpenDay(n)) return n; } return null; }

  /* ---------- 今日の営業 ---------- */
  function today() {
    if (!SHOP.hours) return;
    const { date, min } = nowJST();
    const o = toMin(SHOP.hours.open), c = toMin(SHOP.hours.close), cc = toMin(SHOP.hours.cafe_close);
    const openTxt = SHOP.hours.open.replace(/^0/, "");
    let state, sub, open = false, progress = 0;
    if (!isOpenDay(date)) {
      const n = nextOpen(date);
      state = "本日は定休日です"; sub = n ? `次の営業日は ${fmtDate(n)}` : "";
    } else if (min < o) {
      state = `本日は ${openTxt} から営業`; sub = `${SHOP.hours.close} まで（カフェ ${SHOP.hours.cafe_close} まで）`;
    } else if (min < c) {
      open = true; progress = Math.round(((min - o) / (c - o)) * 100);
      state = `営業中　${SHOP.hours.close} まで`;
      sub = min < cc ? `カフェは ${SHOP.hours.cafe_close} まで` : "カフェの営業は終了しました";
    } else {
      const n = nextOpen(date);
      state = "本日の営業は終了しました"; sub = n ? `次の営業日は ${fmtDate(n)}` : ""; progress = 100;
    }
    $$("[data-today]").forEach((el) => {
      el.classList.toggle("is-open", open); el.classList.toggle("is-closed", !open);
      const t = $("[data-today-text]", el); if (t) t.textContent = sub && !el.classList.contains("today--hd") ? `${state}（${sub}）` : state;
    });
    const clock = $("[data-clock]");
    if (clock) {
      clock.classList.toggle("is-closed", !open);
      $("[data-clock-state]", clock).textContent = state;
      $("[data-clock-sub]", clock).textContent = sub;
      requestAnimationFrame(() => {
        $("[data-clock-arc]", clock).style.strokeDasharray = `${progress} 100`;
        $("[data-clock-now]", clock).style.transform = `rotate(${progress * 3.6}deg)`;
      });
    }
    $$("[data-season]").forEach((el) => {
      const [f, t] = el.dataset.season.split("/");
      const md = ymd(date).slice(5);
      el.textContent = md >= f && md <= t ? "販売期間中" : "";
    });
  }

  /* ---------- ヘッダー・メニュー ---------- */
  function header() {
    const hd = $("[data-header]"), btn = $("[data-menu-btn]"), nav = $("#gnav");
    const onScroll = () => hd?.classList.toggle("is-scrolled", scrollY > 8);
    addEventListener("scroll", onScroll, { passive: true }); onScroll();
    if (!btn || !nav) return;
    const set = (open) => {
      btn.setAttribute("aria-expanded", String(open)); nav.classList.toggle("is-open", open);
      document.body.classList.toggle("is-menu-open", open);
      $(".menu-btn__label", btn).textContent = open ? "閉じる" : "メニュー";
    };
    btn.addEventListener("click", () => set(btn.getAttribute("aria-expanded") !== "true"));
    addEventListener("keydown", (e) => { if (e.key === "Escape" && nav.classList.contains("is-open")) { set(false); btn.focus(); } });
    $$("a", nav).forEach((a) => a.addEventListener("click", () => set(false)));
  }

  /* ---------- スクロール表示（通り過ぎた要素も必ず表示する） ---------- */
  function reveal() {
    const els = $$("[data-reveal]");
    if (reduce) { els.forEach((e) => e.classList.add("is-in")); return; }
    let ticking = false;
    const check = () => {
      ticking = false; const lim = innerHeight * 0.92;
      for (const el of els) if (!el.classList.contains("is-in") && el.getBoundingClientRect().top < lim) el.classList.add("is-in");
    };
    addEventListener("scroll", () => { if (!ticking) { ticking = true; requestAnimationFrame(check); } }, { passive: true });
    addEventListener("resize", check); check();
  }

  /* ---------- 控えめな視差 ---------- */
  function parallax() {
    if (reduce) return;
    const els = $$("[data-parallax]"); if (!els.length) return;
    const mq = matchMedia("(min-width: 900px)");
    const run = () => {
      for (const el of els) {
        const img = $("img", el); if (!img) continue;
        if (!mq.matches) { img.style.transform = ""; continue; }
        const r = el.getBoundingClientRect(); if (r.bottom < 0 || r.top > innerHeight) continue;
        img.style.transform = `translateY(${(-r.top * 0.08).toFixed(1)}px) scale(1.08)`;
      }
    };
    addEventListener("scroll", () => requestAnimationFrame(run), { passive: true }); run();
  }

  /* ---------- 絞り込み（ギャラリー・カフェメニュー） ---------- */
  function filters() {
    $$("[data-filter]").forEach((group) => {
      const targets = group.dataset.filter.split(" ").map((id) => document.getElementById(id)).filter(Boolean);
      const status = $(`[data-filter-status="${group.dataset.filter.split(" ")[0]}"]`);
      const btns = $$("button[data-value]", group);
      const apply = (v, announce = true) => {
        btns.forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.value === v)));
        let n = 0;
        targets.forEach((t) => {
          t.classList.remove("is-filtering"); void t.offsetWidth; t.classList.add("is-filtering");
          $$("[data-cat]", t).forEach((it) => { const hit = v === "all" || it.dataset.cat.split(" ").includes(v); it.classList.toggle("is-out", !hit); if (hit) n++; });
        });
        if (status && announce) status.textContent = `${btns.find((b) => b.dataset.value === v)?.textContent.trim()}：${n}件`;
      };
      btns.forEach((b) => b.addEventListener("click", () => apply(b.dataset.value)));
      const q = new URLSearchParams(location.search).get(group.dataset.param || "cat");
      if (q && btns.some((b) => b.dataset.value === q)) apply(q);
    });
  }

  /* ---------- 写真の拡大 ---------- */
  function lightbox() {
    const dlg = $("[data-lightbox-dialog]"); if (!dlg) return;
    const img = $("[data-lb-img]", dlg), title = $("[data-lb-title]", dlg), note = $("[data-lb-note]", dlg);
    let list = [], idx = 0, opener = null;
    const show = (i) => {
      idx = (i + list.length) % list.length; const b = list[idx];
      img.src = b.dataset.full; img.alt = b.dataset.title; title.textContent = b.dataset.title; note.textContent = b.dataset.note || "";
      $$("[data-lb-prev],[data-lb-next]", dlg).forEach((x) => (x.hidden = list.length < 2));
    };
    document.addEventListener("click", (e) => {
      const b = e.target.closest("[data-lightbox]"); if (!b) return;
      const scope = b.closest("ul, ol, section") || document;
      list = $$("[data-lightbox]", scope).filter((x) => !x.closest(".is-out"));
      opener = b; show(list.indexOf(b)); dlg.showModal();
    });
    $("[data-lb-prev]", dlg).addEventListener("click", () => show(idx - 1));
    $("[data-lb-next]", dlg).addEventListener("click", () => show(idx + 1));
    $("[data-lb-close]", dlg).addEventListener("click", () => dlg.close());
    dlg.addEventListener("click", (e) => { if (e.target === dlg) dlg.close(); });
    dlg.addEventListener("keydown", (e) => { if (e.key === "ArrowLeft") show(idx - 1); if (e.key === "ArrowRight") show(idx + 1); });
    dlg.addEventListener("close", () => opener?.focus());
    let sx = null;
    dlg.addEventListener("touchstart", (e) => (sx = e.touches[0].clientX), { passive: true });
    dlg.addEventListener("touchend", (e) => { if (sx == null) return; const dx = e.changedTouches[0].clientX - sx; if (Math.abs(dx) > 50) show(idx + (dx < 0 ? 1 : -1)); sx = null; });
  }

  /* ---------- ケーキのサイズ比較 ---------- */
  function sizeCompare() {
    const root = $("[data-size]"); if (!root) return;
    const sizes = DATA.sizes, cakes = DATA.cakes.concat(DATA.custom.filter((c) => !c.option && !c.prices.one));
    const btns = $("[data-size-btns]", root), svg = $("[data-size-svg]", root), out = $("[data-size-out]", root);
    const SCALE = 9; // 1cm = 9px（A4 の短辺 21cm と比べる）
    sizes.forEach((s, i) => {
      const b = document.createElement("button");
      b.type = "button"; b.dataset.go = s.go; b.innerHTML = `<b>${s.go}</b>号`; b.setAttribute("aria-pressed", "false");
      b.addEventListener("click", () => draw(s)); btns.append(b);
      if (i === 2) setTimeout(() => draw(s));
    });
    function draw(s) {
      $$("button", btns).forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.go === s.go)));
      const d = s.cm * SCALE, W = 21 * SCALE, H = 29.7 * SCALE;
      svg.setAttribute("viewBox", `0 0 ${Math.max(W, d) + 24} ${H + 24}`);
      svg.innerHTML = `
        <rect x="12" y="12" width="${W}" height="${H}" rx="2" class="sz-paper"/>
        <text x="${12 + W / 2}" y="${12 + H - 12}" class="sz-paper-t" text-anchor="middle">A4 用紙（21×29.7cm）</text>
        <circle cx="${12 + W / 2}" cy="${12 + H / 2 - 10}" r="${d / 2}" class="sz-cake"/>
        <line x1="${12 + W / 2 - d / 2}" x2="${12 + W / 2 + d / 2}" y1="${12 + H / 2 - 10}" y2="${12 + H / 2 - 10}" class="sz-dia"/>
        <text x="${12 + W / 2}" y="${12 + H / 2 - 18}" class="sz-cake-t" text-anchor="middle">直径 ${s.cm}cm</text>`;
      const avail = cakes.filter((c) => c.prices[s.go] != null);
      const prices = avail.map((c) => c.prices[s.go]);
      out.innerHTML = `
        <p class="sz-big"><b>${s.go}</b>号　<span>直径 ${s.cm}cm</span></p>
        <p class="sz-people">${s.people}が目安</p>
        ${avail.length ? `<p class="sz-price">このサイズのケーキ <b>${avail.length}</b>種類　${yen(Math.min(...prices))}〜${yen(Math.max(...prices))}</p>
        <ul class="sz-list">${avail.map((c) => `<li>${c.name}<span>${yen(c.prices[s.go])}</span></li>`).join("")}</ul>`
        : `<p class="sz-price">このサイズはWEB予約の一覧にありません。お電話か店頭でご相談ください。</p>`}`;
      out.setAttribute("aria-label", `${s.go}号の情報`);
    }
  }

  /* ---------- 注文シミュレーター（注文はしない。WEB予約・電話へ案内する） ---------- */
  function simulator() {
    const root = $("[data-sim]"); if (!root) return;
    const items = DATA.cakes.concat(DATA.custom.filter((c) => !c.option));
    const plate = DATA.custom.find((c) => c.option);
    const selCake = $("[name=sim-cake]", root), selSize = $("[name=sim-size]", root), chkPlate = $("[name=sim-plate]", root), out = $("[data-sim-out]", root);
    const groups = { deco: "デコレーションケーキ", tart: "タルト", custom: "キャラクター・立体・特注" };
    Object.entries(groups).forEach(([g, label]) => {
      const og = document.createElement("optgroup"); og.label = label;
      items.filter((c) => (c.group || "custom") === g).forEach((c) => og.append(new Option(c.name, c.id)));
      selCake.append(og);
    });
    if (plate) $("[data-sim-plate-price]", root).textContent = yen(plate.prices.option);
    const sizeLabel = (k) => ({ one: "1台" }[k] || `${k}号`);
    function fillSizes() {
      const c = items.find((x) => x.id === selCake.value); selSize.innerHTML = "";
      Object.keys(c.prices).forEach((k) => {
        const s = DATA.sizes.find((x) => x.go === k);
        selSize.append(new Option(`${sizeLabel(k)}${s ? `（${s.cm}cm・${s.people}）` : ""}`, k));
      });
      chkPlate.disabled = c.group !== "deco" && c.group !== "tart";
      if (chkPlate.disabled) chkPlate.checked = false;
      calc();
    }
    function earliest(lead) {
      const { date } = nowJST(); let d = addDays(date, lead);
      for (let i = 0; i < 14 && !isOpenDay(d); i++) d = addDays(d, 1);
      return d;
    }
    function calc() {
      const c = items.find((x) => x.id === selCake.value), k = selSize.value;
      const base = c.prices[k], add = chkPlate.checked && plate ? plate.prices.option : 0;
      const d = earliest(c.lead);
      out.innerHTML = `
        <p class="sim__label">目安の金額</p>
        <p class="sim__total"><b>${(base + add).toLocaleString("ja-JP")}</b>円</p>
        <p class="sim__break">${c.name} ${sizeLabel(k)} ${yen(base)}${add ? ` ＋ キャラチョコプレート ${yen(add)}` : ""}</p>
        <dl class="sim__facts">
          <div><dt>注文方法</dt><dd>${c.web ? '<span class="pill pill--web">WEB予約できます</span>' : '<span class="pill pill--tel">電話・店頭で注文</span>'}</dd></div>
          <div><dt>いちばん早い受け取り</dt><dd>${fmtDate(d)} ごろ<small>注文日の${c.lead}日後から（定休日を除く）</small></dd></div>
        </dl>
        <div class="btns">
          ${c.web ? `<a class="btn btn--berry" href="${SHOP.weborder}" target="_blank" rel="noopener">WEB予約で注文する<span class="ext" aria-label="（別のサイトが開きます）"></span></a>` : ""}
          <a class="btn ${c.web ? "btn--line" : "btn--berry"}" href="tel:${SHOP.tel.replace(/-/g, "")}">電話で相談する ${SHOP.tel}</a>
        </div>`;
    }
    selCake.addEventListener("change", fillSizes);
    selSize.addEventListener("change", calc);
    chkPlate.addEventListener("change", calc);
    fillSizes();
  }

  /* ---------- ギフト：カテゴリー・予算・キーワード・詳細 ---------- */
  function gifts() {
    const root = $("[data-gifts]"); if (!root) return;
    const list = $("#gift-list"), q = $("[name=gift-q]", root), status = $("[data-gift-status]", root);
    const state = { cat: "all", budget: "all" };
    const inBudget = (p) => ({ all: true, 2000: p <= 2000, 3000: p > 2000 && p <= 3000, 5000: p > 3000 && p <= 5000, over: p > 5000 }[state.budget]);
    function apply() {
      let n = 0; const kw = q.value.trim();
      $$(".gift", list).forEach((li) => {
        const hit = (state.cat === "all" || li.dataset.cat === state.cat) && inBudget(+li.dataset.price) && (!kw || li.dataset.name.includes(kw));
        li.classList.toggle("is-out", !hit); if (hit) n++;
      });
      status.textContent = n ? `${n}件の商品` : "条件に合う商品がありません。条件を変えるか、お店にご相談ください。";
      list.classList.remove("is-filtering"); void list.offsetWidth; list.classList.add("is-filtering");
    }
    $$("[data-gift-filter]", root).forEach((g) => {
      const key = g.dataset.giftFilter;
      $$("button", g).forEach((b) => b.addEventListener("click", () => {
        state[key] = b.dataset.value; $$("button", g).forEach((x) => x.setAttribute("aria-pressed", String(x === b))); apply();
      }));
    });
    q.addEventListener("input", apply);
    const pb = new URLSearchParams(location.search).get("budget");
    if (pb) $(`[data-gift-filter="budget"] button[data-value="${pb}"]`, root)?.click(); else apply();
    // 詳細
    const dlg = $("[data-gift-dialog]"); let opener;
    list.addEventListener("click", (e) => {
      const b = e.target.closest("[data-gift]"); if (!b) return;
      const g = DATA.gifts.find((x) => x.id === b.dataset.gift); opener = b;
      const img = $(".gift__media img", b);
      $("[data-dlg-media]", dlg).innerHTML = img ? `<img src="${img.getAttribute("src")}" alt="${g.name}">` : `<span class="gift__noimg gift__noimg--lg" aria-hidden="true">${g.name[0]}</span>`;
      $("[data-dlg-title]", dlg).textContent = g.name;
      $("[data-dlg-content]", dlg).textContent = g.content || "内容は店頭でご確認ください";
      $("[data-dlg-price]", dlg).textContent = yen(g.price);
      dlg.showModal();
    });
    $("[data-dlg-close]", dlg).addEventListener("click", () => dlg.close());
    dlg.addEventListener("click", (e) => { if (e.target === dlg) dlg.close(); });
    dlg.addEventListener("close", () => opener?.focus());
  }

  /* ---------- 営業日カレンダー ---------- */
  function calendar() {
    const root = $("[data-calendar]"); if (!root) return;
    const { date } = nowJST();
    const months = [0, 1].map((i) => new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + i, 1)));
    root.innerHTML = months.map((m) => {
      const y = m.getUTCFullYear(), mo = m.getUTCMonth();
      const days = new Date(Date.UTC(y, mo + 1, 0)).getUTCDate();
      let cells = "<tr>" + "<td></td>".repeat(m.getUTCDay());
      for (let d = 1; d <= days; d++) {
        const dt = new Date(Date.UTC(y, mo, d)); const wd = dt.getUTCDay();
        const open = isOpenDay(dt), isToday = ymd(dt) === ymd(date);
        cells += `<td class="${open ? "" : "is-closed"}${isToday ? " is-today" : ""}"><span>${d}</span>${open ? "" : '<span class="visually-hidden">定休日</span>'}${isToday ? '<span class="visually-hidden">今日</span>' : ""}</td>`;
        if (wd === 6 && d < days) cells += "</tr><tr>";
      }
      cells += "</tr>";
      return `<div class="cal"><p class="cal__m"><b>${mo + 1}</b>月 <span>${y}</span></p>
        <table><thead><tr>${WD.map((w) => `<th scope="col">${w}</th>`).join("")}</tr></thead><tbody>${cells}</tbody></table></div>`;
    }).join("");
  }

  document.documentElement.classList.remove("no-js");
  header(); today(); reveal(); parallax(); filters(); lightbox(); sizeCompare(); simulator(); gifts(); calendar();
  setInterval(today, 60_000);
})();
