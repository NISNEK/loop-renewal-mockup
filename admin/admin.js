/* ループ 管理画面
   ・data/*.json を読み、変更は「下書き」としてこのブラウザ（localStorage）に保存する
   ・右のプレビューは ../ページ?preview=1 を開き、下書きを反映して表示する（site.js の applyDraft）
   ・WEB予約で受け付けた内容（reserve.js が保存）を予約一覧に出す */
(function () {
  "use strict";
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var esc = function (s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); };
  var yen = function (n) { return Number(n).toLocaleString() + "円"; };
  var KEY = "loop-admin-draft", RKEY = "loop-reservations";
  var WD = ["日", "月", "火", "水", "木", "金", "土"];
  var P, S, SE, draft;

  function pad(n) { return (n < 10 ? "0" : "") + n; }
  function iso(d) { return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); }
  function parse(s) { var p = s.split("-"); return new Date(+p[0], +p[1] - 1, +p[2]); }
  var TODAY = iso(new Date());
  function jp(k) { var d = parse(k); return (d.getMonth() + 1) + "月" + d.getDate() + "日（" + WD[d.getDay()] + "）"; }

  function loadDraft() { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { return {}; } }
  function save(msg) {
    draft.items = draft.items || {};
    if (!Object.keys(draft.items).length) delete draft.items;
    draft.shop = buildShop();
    localStorage.setItem(KEY, JSON.stringify(draft));
    refreshPreview();
    counts();
    if (msg) toast(msg);
  }
  function toast(t) { var el = $("[data-toast]"); el.textContent = t; el.classList.add("is-on"); clearTimeout(toast.t); toast.t = setTimeout(function () { el.classList.remove("is-on"); }, 1800); }
  function debounce(fn, ms) { var t; return function () { clearTimeout(t); t = setTimeout(fn, ms); }; }

  /* ---------- 商品の種類 ---------- */
  var KINDS;
  function kinds() {
    return [
      { k: "cakes", label: "デコレーション", list: P.cakes, multi: true, page: "decoration.html" },
      { k: "custom", label: "キャラクター・立体", list: P.custom, multi: true, page: "decoration.html" },
      { k: "gateau", label: "ガトー", list: P.gateau, page: "menu.html" },
      { k: "baked", label: "焼菓子", list: P.baked, page: "menu.html" },
      { k: "gifts", label: "ギフト", list: P.gifts, page: "gift.html", descKey: "content" },
      { k: "lunch", label: "ランチ", list: P.cafe.lunch.items, page: "menu.html" },
      { k: "sets", label: "カフェセット", list: P.cafe.sets, page: "menu.html" },
      { k: "drinks", label: "ドリンク", list: P.cafe.drinks, page: "menu.html" }
    ];
  }
  function cur(kind, it) {
    var dk = kind.descKey || "desc", d = ((draft.items || {})[kind.k + ":" + it.id]) || {};
    var o = {
      name: d.name != null ? d.name : it.name,
      desc: d[dk] != null ? d[dk] : (it[dk] || ""),
      public: d.public != null ? d.public : it.public !== false,
      soldout: d.soldout != null ? d.soldout : !!it.soldout
    };
    if (kind.multi) o.prices = Object.assign({}, it.prices, d.prices || {});
    else o.price = d.price != null ? d.price : it.price;
    return o;
  }
  function setItem(kind, it, field, val) {
    var pid = kind.k + ":" + it.id, dk = kind.descKey || "desc";
    draft.items = draft.items || {};
    var d = draft.items[pid] = draft.items[pid] || {};
    if (field.indexOf("p:") === 0) {
      var go = field.slice(2); d.prices = d.prices || {};
      if (+val === it.prices[go]) delete d.prices[go]; else d.prices[go] = +val;
      if (!Object.keys(d.prices).length) delete d.prices;
    } else {
      var key = field === "desc" ? dk : field;
      var orig = field === "desc" ? (it[dk] || "") : field === "public" ? it.public !== false : field === "soldout" ? !!it.soldout : it[field];
      var v = field === "price" ? +val : val;
      if (v === orig) delete d[key]; else d[key] = v;
    }
    if (!Object.keys(d).length) delete draft.items[pid];
  }

  var itemState = { kind: "cakes", q: "", soldout: false, open: null };
  function renderKinds() {
    $("[data-kinds]").innerHTML = KINDS.map(function (k) { return '<button type="button" data-kind="' + k.k + '" aria-pressed="' + (k.k === itemState.kind && !itemState.soldout) + '">' + k.label + "</button>"; }).join("");
  }
  function img(it) { var src = it.img ? "../assets/img/" + it.img.split(":")[1] + ".webp" : "../assets/img/logo-mark.svg"; return '<img src="' + src + '" alt="" loading="lazy">'; }
  function renderItems() {
    var kind = KINDS.filter(function (k) { return k.k === itemState.kind; })[0];
    var list = itemState.soldout ? [].concat.apply([], KINDS.map(function (k) { return k.list.map(function (it) { return [k, it]; }); }))
      : kind.list.map(function (it) { return [kind, it]; });
    var q = itemState.q.trim();
    list = list.filter(function (x) {
      var c = cur(x[0], x[1]);
      if (q && c.name.indexOf(q) < 0) return false;
      if (itemState.soldout && !c.soldout) return false;
      return true;
    });
    $("[data-items]").innerHTML = list.map(function (x) {
      var k = x[0], it = x[1], c = cur(k, it), pid = k.k + ":" + it.id, changed = !!(draft.items || {})[pid], open = itemState.open === pid;
      var price = k.multi ? yen(Math.min.apply(null, Object.keys(c.prices).map(function (g) { return c.prices[g]; }))) + "〜" : (it.price_text && c.price == null ? it.price_text : c.price != null ? yen(c.price) : "");
      var meta = '<span class="tag">' + k.label + "</span><span>" + esc(price) + "</span>" +
        (c.public ? "" : '<span class="tag tag--off">サイトに出していません</span>') + (c.soldout ? '<span class="tag tag--so">売り切れ</span>' : "") + (changed ? '<span class="tag tag--chg">未公開の変更</span>' : "");
      var edit = "";
      if (open) {
        var prices = k.multi ? '<div class="prices">' + Object.keys(c.prices).map(function (go) {
          var lab = go === "add" ? "追加料金" : go === "one" ? "1本" : go + "号";
          return "<label>" + lab + '<input type="number" inputmode="numeric" step="10" min="0" data-f="p:' + go + '" value="' + c.prices[go] + '"></label>';
        }).join("") + "</div>" : (it.price_text ? '<p class="hint">価格の表示：' + esc(it.price_text) + "（サイズ違いがあるため、価格はここでは変えられません）</p>" :
          (c.price != null ? '<label class="field">価格（税込・円）<input type="number" inputmode="numeric" step="1" min="0" data-f="price" value="' + c.price + '"></label>' : ""));
        edit = '<div class="item__edit"><label class="field">商品名<input data-f="name" value="' + esc(c.name) + '"></label>' + prices +
          '<label class="field">' + (k.descKey === "content" ? "内容" : "説明") + '<textarea rows="3" data-f="desc">' + esc(c.desc) + "</textarea></label>" +
          (changed ? '<p><button type="button" class="btn btn--ghost btn--sm" data-revert>この商品の変更を取り消す</button></p>' : "") + "</div>";
      }
      return '<li class="item' + (changed ? " is-changed" : "") + (c.public ? "" : " is-off") + '" data-pid="' + pid + '"><div class="item__head">' + img(it) +
        '<div><p class="item__name">' + esc(c.name) + '</p><p class="item__meta">' + meta + "</p></div>" +
        '<div class="item__toggles"><button type="button" class="pill pill--so" data-so aria-pressed="' + c.soldout + '">' + (c.soldout ? "売り切れ中" : "売り切れにする") + "</button>" +
        '<button type="button" class="pill pill--pub" data-pub aria-pressed="' + c.public + '">' + (c.public ? "サイトに出す" : "出していない") + "</button>" +
        '<button type="button" class="pill" data-open aria-expanded="' + open + '">' + (open ? "閉じる" : "編集") + "</button></div></div>" + edit + "</li>";
    }).join("") || '<li class="empty">該当する商品はありません。</li>';
  }
  function findItem(pid) {
    var p = pid.split(":"), k = KINDS.filter(function (x) { return x.k === p[0]; })[0];
    return [k, k.list.filter(function (it) { return String(it.id) === p[1]; })[0]];
  }
  function bindItems() {
    $("[data-kinds]").addEventListener("click", function (e) {
      var b = e.target.closest("[data-kind]"); if (!b) return;
      itemState.kind = b.dataset.kind; itemState.open = null; itemState.soldout = false; $("[data-only-soldout]").checked = false;
      renderKinds(); renderItems();
      setPage(KINDS.filter(function (k) { return k.k === itemState.kind; })[0].page);
    });
    $("[data-item-q]").addEventListener("input", function (e) { itemState.q = e.target.value; renderItems(); });
    $("[data-only-soldout]").addEventListener("change", function (e) { itemState.soldout = e.target.checked; renderKinds(); renderItems(); });
    var box = $("[data-items]");
    box.addEventListener("click", function (e) {
      var li = e.target.closest("[data-pid]"); if (!li) return;
      var x = findItem(li.dataset.pid), c = cur(x[0], x[1]);
      if (e.target.closest("[data-so]")) { setItem(x[0], x[1], "soldout", !c.soldout); save(c.soldout ? "売り切れを解除しました" : "売り切れにしました"); renderItems(); setPage(x[0].page); }
      else if (e.target.closest("[data-pub]")) { setItem(x[0], x[1], "public", !c.public); save(c.public ? "サイトに出さないようにしました" : "サイトに出すようにしました"); renderItems(); setPage(x[0].page); }
      else if (e.target.closest("[data-revert]")) { delete draft.items[li.dataset.pid]; save("変更を取り消しました"); renderItems(); }
      else if (e.target.closest("[data-open]")) { itemState.open = itemState.open === li.dataset.pid ? null : li.dataset.pid; renderItems(); setPage(x[0].page); }
    });
    var timer;
    box.addEventListener("input", function (e) {
      var f = e.target.dataset.f; if (!f) return;
      var li = e.target.closest("[data-pid]"), x = findItem(li.dataset.pid);
      if ((f === "price" || f.indexOf("p:") === 0) && e.target.value === "") return;
      setItem(x[0], x[1], f, e.target.value);
      clearTimeout(timer); timer = setTimeout(function () { save(); li.classList.toggle("is-changed", !!(draft.items || {})[li.dataset.pid]); }, 400);
    });
  }

  /* ---------- 予約一覧 ---------- */
  function orders() { try { return JSON.parse(localStorage.getItem(RKEY)) || []; } catch (e) { return []; } }
  function orderHTML(o) {
    var size = o.size === "one" ? "1本" : o.size + "号";
    var cls = o.status === "お渡し済み" ? " is-done" : o.date === TODAY ? " is-today" : "";
    return '<li class="order' + cls + '" data-no="' + esc(o.no) + '"><p class="order__when"><b>' + esc(jp(o.date)) + "</b>" + esc(o.time) + "</p>" +
      '<div class="order__what"><b>' + esc(o.name) + (o.variant ? "（" + esc(o.variant) + "）" : "") + " " + size + (o.qty > 1 ? " ×" + o.qty : "") + (o.choco ? " ＋キャラチョコ" : "") + "</b>" +
      "<span>" + esc(o.customer) + " 様・" + esc(o.tel) + (o.msg ? "・プレート「" + esc(o.msg) + "」" : "") + "・予約番号 " + esc(o.no) + "</span></div>" +
      '<div class="order__act"><span class="order__total">' + yen(o.total) + '</span><button type="button" class="btn btn--sm' + (o.status === "お渡し済み" ? " btn--ghost" : "") + '" data-done>' + (o.status === "お渡し済み" ? "お渡し済みを取り消す" : "お渡し済みにする") + "</button></div></li>";
  }
  function renderOrders() {
    var all = orders(), f = $("[data-order-filter]").value;
    var list = all.filter(function (o) {
      if (f === "future") return o.date >= TODAY && o.status !== "お渡し済み";
      if (f === "done") return o.status === "お渡し済み";
      return true;
    }).sort(function (a, b) { return (a.date + a.time).localeCompare(b.date + b.time); });
    $("[data-orders]").innerHTML = list.map(orderHTML).join("");
    $("[data-orders-empty]").hidden = list.length > 0;
    var tm = new Date(); tm.setDate(tm.getDate() + 1);
    var soon = all.filter(function (o) { return (o.date === TODAY || o.date === iso(tm)) && o.status !== "お渡し済み"; });
    $("[data-home-orders]").innerHTML = soon.map(orderHTML).join("") || '<li class="empty">今日・明日の受け取りはありません。</li>';
    $("[data-stat-today]").textContent = all.filter(function (o) { return o.date === TODAY && o.status !== "お渡し済み"; }).length;
    var fut = all.filter(function (o) { return o.date >= TODAY && o.status !== "お渡し済み"; }).length;
    $("[data-stat-future]").textContent = fut;
    var oc = $("[data-order-count]"); oc.textContent = fut; oc.hidden = !fut;
  }
  function bindOrders() {
    $("[data-order-filter]").addEventListener("change", renderOrders);
    $("[data-order-print]").addEventListener("click", function () { print(); });
    document.addEventListener("click", function (e) {
      var b = e.target.closest("[data-done]"); if (!b) return;
      var no = b.closest("[data-no]").dataset.no, list = orders();
      list.forEach(function (o) { if (o.no === no) o.status = o.status === "お渡し済み" ? "受付" : "お渡し済み"; });
      localStorage.setItem(RKEY, JSON.stringify(list)); renderOrders(); toast("更新しました");
    });
    addEventListener("storage", function (e) { if (e.key === RKEY) renderOrders(); });
  }

  /* ---------- お知らせ ---------- */
  function notice() { return draft.notice || S.notice; }
  function bindNotice() {
    var n = notice(), on = $("[data-notice-on]"), tx = $("[data-notice-text]"), ln = $("[data-notice-link]");
    on.checked = n.on; tx.value = n.text; ln.value = n.link; $("[data-notice-len]").textContent = tx.value.length;
    function upd() {
      var v = { on: on.checked, text: tx.value, link: ln.value };
      if (v.on === S.notice.on && v.text === S.notice.text && v.link === S.notice.link) delete draft.notice; else draft.notice = v;
      $("[data-notice-len]").textContent = tx.value.length; save();
    }
    on.addEventListener("change", function () { upd(); toast(on.checked ? "お知らせを表示します" : "お知らせを消しました"); });
    tx.addEventListener("input", debounce(upd, 400)); ln.addEventListener("change", upd);
    var form = $("[data-news-form]");
    form.date.value = TODAY;
    form.addEventListener("submit", function (e) {
      e.preventDefault();
      draft.news = draft.news || [];
      draft.news.unshift({ id: "d" + Date.now(), date: form.date.value, tag: form.tag.value, title: form.title.value.trim(), body: form.body.value.trim() });
      form.title.value = ""; form.body.value = "";
      save("新着情報に追加しました"); renderNews(); setPage("news.html");
    });
    $("[data-news-list]").addEventListener("click", function (e) {
      var b = e.target.closest("[data-del]"); if (!b) return;
      draft.news = draft.news.filter(function (x) { return x.id !== b.dataset.del; });
      if (!draft.news.length) delete draft.news;
      save("取り消しました"); renderNews();
    });
    renderNews();
  }
  function renderNews() {
    $("[data-news-list]").innerHTML = (draft.news || []).map(function (n) {
      return "<li><span><b>" + esc(n.date) + "</b>　" + esc(n.title) + '</span><span class="tag tag--chg">未公開</span><button type="button" class="btn btn--ghost btn--sm" data-del="' + n.id + '">取り消す</button></li>';
    }).join("");
  }

  /* ---------- 営業日 ---------- */
  var sel = null;
  function baseDay(k) {
    var d = parse(k), info = { closed: false, open: S.hours.open, close: S.hours.close, cafe: true };
    if (S.closed_weekdays.indexOf(d.getDay()) >= 0 && S.holidays.indexOf(k) < 0) info.closed = true;
    if (S.special_open.indexOf(k) >= 0) info.closed = false;
    if (S.special_closed.indexOf(k) >= 0) info.closed = true;
    var sh = S.special_hours[k]; if (sh && !info.closed) { info.open = sh[0]; info.close = sh[1]; info.short = true; }
    S.cafe_closed.forEach(function (r) { if (k >= r[0] && k <= r[1]) info.cafe = false; });
    if (info.closed) info.cafe = false;
    return info;
  }
  function day(k) {
    var b = baseDay(k), o = (draft.days || {})[k];
    if (!o) return b;
    var r = { closed: o.state === "closed", open: o.open || S.hours.open, close: o.close || S.hours.close, cafe: !o.nocafe && (b.cafe || b.closed), short: o.state === "short", chg: true };
    if (r.closed) r.cafe = false;
    return r;
  }
  function buildShop() {
    var sh = { notice: notice() }, dd = draft.days || {};
    if (Object.keys(dd).length) {
      var sc = S.special_closed.filter(function (k) { return !dd[k]; }), so = S.special_open.filter(function (k) { return !dd[k]; }), hours = {}, cafe = S.cafe_closed.slice();
      Object.keys(S.special_hours).forEach(function (k) { if (!dd[k]) hours[k] = S.special_hours[k]; });
      Object.keys(dd).forEach(function (k) {
        var o = dd[k];
        if (o.state === "closed") sc.push(k);
        else { so.push(k); if (o.state === "short") hours[k] = [o.open, o.close]; }
        if (o.nocafe) cafe.push([k, k]);
      });
      sh.special_closed = sc; sh.special_open = so; sh.special_hours = hours; sh.cafe_closed = cafe;
    }
    return sh;
  }
  function renderDays() {
    var now = new Date(), html = "";
    for (var m = 0; m < 2; m++) {
      var first = new Date(now.getFullYear(), now.getMonth() + m, 1), y = first.getFullYear(), mo = first.getMonth(), n = new Date(y, mo + 1, 0).getDate();
      var rows = "<tr>" + new Array(first.getDay() + 1).join("<td></td>");
      for (var d = 1; d <= n; d++) {
        var k = y + "-" + pad(mo + 1) + "-" + pad(d), i = day(k), cls = [];
        if (i.closed) cls.push("is-closed"); else if (i.short) cls.push("is-short");
        if (!i.cafe && !i.closed) cls.push("is-nocafe");
        if (i.chg) cls.push("is-chg"); if (sel === k) cls.push("is-sel");
        rows += '<td><button type="button" class="' + cls.join(" ") + '" data-day="' + k + '"' + (k < TODAY ? " disabled" : "") + ' aria-label="' + jp(k) + (i.closed ? " お休み" : " 営業") + '">' + d + "</button></td>";
        if (new Date(y, mo, d).getDay() === 6 && d < n) rows += "</tr><tr>";
      }
      html += '<div class="dmonth"><p>' + y + "年" + (mo + 1) + "月</p><table><thead><tr>" + WD.map(function (w) { return "<th>" + w + "</th>"; }).join("") + "</tr></thead><tbody>" + rows + "</tr></tbody></table></div>";
    }
    $("[data-dcal]").innerHTML = html;
    var ed = $("[data-day-edit]");
    if (!sel) { ed.hidden = true; return; }
    var i2 = day(sel); ed.hidden = false;
    $("[data-day-title]").textContent = jp(sel) + "　" + (i2.closed ? "お休み" : i2.short ? "時間を変えて営業" : "営業") + "（もう一度押すと切り替わります）";
    $("[data-day-open]").value = i2.open; $("[data-day-close]").value = i2.close; $("[data-day-nocafe]").checked = !i2.cafe && !i2.closed;
    $$("[data-day-open],[data-day-close],[data-day-nocafe]").forEach(function (x) { x.disabled = i2.closed; });
  }
  function bindDays() {
    $("[data-dcal]").addEventListener("click", function (e) {
      var b = e.target.closest("[data-day]"); if (!b) return;
      var k = b.dataset.day;
      if (sel === k) {
        var i = day(k), next = i.closed ? "open" : i.short ? "closed" : "short";
        draft.days = draft.days || {};
        var o = draft.days[k] || {};
        o.state = next;
        if (next === "short") { o.open = o.open && o.open !== S.hours.open ? o.open : "10:00"; o.close = o.close && o.close !== S.hours.close ? o.close : "17:00"; }
        if (next === "open") { o.open = S.hours.open; o.close = S.hours.close; }
        draft.days[k] = o;
        var b2 = baseDay(k);
        if ((next === "closed" && b2.closed) || (next === "open" && !b2.closed && !b2.short && !o.nocafe)) delete draft.days[k];
        if (!Object.keys(draft.days).length) delete draft.days;
        save(jp(k) + "：" + (next === "closed" ? "お休み" : next === "short" ? "時間を変えて営業" : "営業"));
      }
      sel = k; renderDays();
    });
    function upd() {
      if (!sel) return;
      draft.days = draft.days || {};
      var o = draft.days[sel] || { state: "open" };
      o.open = $("[data-day-open]").value; o.close = $("[data-day-close]").value; o.nocafe = $("[data-day-nocafe]").checked;
      o.state = o.open !== S.hours.open || o.close !== S.hours.close ? "short" : "open";
      draft.days[sel] = o; save("営業時間を変えました"); renderDays();
    }
    $$("[data-day-open],[data-day-close],[data-day-nocafe]").forEach(function (x) { x.addEventListener("change", upd); });
  }

  /* ---------- 季節 ---------- */
  var SW = { auto: ["#C62F3D", "#2E5A46", "#F6F0EA"], newyear: ["#C0262D", "#B58B3C", "#2C4A3A"], hina: ["#D2557F", "#6C8C4E", "#FBEFF2"], spring: ["#D9566E", "#4F7F4E", "#F5F6EC"], summer: ["#1E7BB8", "#22786A", "#EEF5F7"], halloween: ["#C9581A", "#5A3A78", "#2E2238"], christmas: ["#B3262E", "#1F4A38", "#B8964F"] };
  function renderThemes() {
    var list = [{ id: "auto", name: "日付で自動" }].concat(SE.themes), now = draft.theme || "auto";
    $("[data-themes]").innerHTML = list.map(function (t) {
      var sw = (SW[t.id] || SW.auto).map(function (c) { return '<i style="background:' + c + '"></i>'; }).join("");
      var when = t.from ? t.from.replace("-", "/") + "〜" + t.to.replace("-", "/") : "今日の日付に合わせます";
      return '<button type="button" class="theme" data-theme="' + t.id + '" aria-pressed="' + (now === t.id) + '"><span class="theme__sw">' + sw + "</span><b>" + esc(t.name) + "</b><small>" + when + "</small></button>";
    }).join("");
  }
  function bindThemes() {
    $("[data-themes]").addEventListener("click", function (e) {
      var b = e.target.closest("[data-theme]"); if (!b) return;
      if (b.dataset.theme === "auto") delete draft.theme; else draft.theme = b.dataset.theme;
      save("季節の飾りを変えました"); renderThemes(); setPage("index.html");
    });
  }

  /* ---------- 公開 ---------- */
  function changes() {
    var out = [];
    Object.keys(draft.items || {}).forEach(function (pid) {
      var x = findItem(pid); if (!x[1]) return;
      var d = draft.items[pid], what = [];
      if (d.name != null) what.push("名前を「" + d.name + "」に");
      if (d.price != null) what.push("価格を" + yen(d.price) + "に");
      if (d.prices) what.push("価格（" + Object.keys(d.prices).map(function (g) { return (g === "add" ? "追加" : g === "one" ? "1本" : g + "号") + " " + yen(d.prices[g]); }).join("・") + "）");
      if (d.desc != null || d.content != null) what.push("説明を変更");
      if (d.soldout != null) what.push(d.soldout ? "売り切れにする" : "売り切れを解除");
      if (d.public != null) what.push(d.public ? "サイトに出す" : "サイトに出さない");
      out.push(["商品", x[1].name + "：" + what.join("、")]);
    });
    if (draft.notice) out.push(["お知らせ", draft.notice.on ? "「" + draft.notice.text + "」を表示" : "お知らせを消す"]);
    (draft.news || []).forEach(function (n) { out.push(["新着情報", n.date + "「" + n.title + "」を追加"]); });
    Object.keys(draft.days || {}).sort().forEach(function (k) { var o = draft.days[k]; out.push(["営業日", jp(k) + "：" + (o.state === "closed" ? "お休み" : o.state === "short" ? o.open + "〜" + o.close + " 営業" : "営業") + (o.nocafe ? "・カフェお休み" : "")]); });
    if (draft.theme) out.push(["季節", ((SE.themes.filter(function (t) { return t.id === draft.theme; })[0]) || {}).name + "の飾りにする"]);
    return out;
  }
  function counts() {
    var n = changes().length, c = $("[data-change-count]");
    c.textContent = n; c.hidden = !n; $("[data-stat-changes]").textContent = n;
    if (!$("[data-view=publish]").hidden) renderDiff();
  }
  function renderDiff() {
    var list = changes();
    $("[data-diff]").innerHTML = list.map(function (x) { return "<li><b>" + esc(x[0]) + "</b><span>" + esc(x[1]) + "</span></li>"; }).join("") || '<li class="empty">まだ変更はありません。</li>';
    $("[data-publish]").disabled = !list.length;
  }
  function bindPublish() {
    $("[data-publish]").addEventListener("click", function () {
      var blob = new Blob([JSON.stringify(draft, null, 2)], { type: "application/json" });
      var a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = "loop-changes-" + TODAY + ".json"; a.click();
      toast("変更内容を書き出しました");
    });
    $("[data-discard]").addEventListener("click", function () {
      if (!changes().length || !confirm("まだ公開していない変更をすべて取り消します。よろしいですか？")) return;
      draft = {}; save("変更を取り消しました"); renderItems(); sel = null; renderDays(); renderThemes(); renderNews(); renderDiff();
      var n = S.notice; $("[data-notice-on]").checked = n.on; $("[data-notice-text]").value = n.text; $("[data-notice-link]").value = n.link;
    });
  }

  /* ---------- プレビュー ---------- */
  var pvPage = "index.html";
  function setPage(p) { if (p === pvPage && $("[data-pv-frame]").getAttribute("src")) return; pvPage = p; $("[data-pv-page]").value = p; refreshPreview(true); }
  function refreshPreview(nav) {
    var f = $("[data-pv-frame]");
    if (nav || !f.getAttribute("src")) f.setAttribute("src", "../" + pvPage + "?preview=1");
    /* 同じページを表示中なら、iframe 側が storage イベントで読み直す */
  }
  function bindPreview() {
    var pv = $("[data-pv]");
    $("[data-pv-page]").addEventListener("change", function (e) { pvPage = e.target.value; refreshPreview(true); });
    $$("[data-pv-w]").forEach(function (b) {
      b.addEventListener("click", function () {
        $$("[data-pv-w]").forEach(function (x) { x.setAttribute("aria-pressed", x === b); });
        pv.classList.toggle("is-pc", b.dataset.pvW === "pc");
      });
    });
    $("[data-pv-open]").addEventListener("click", function () { pv.classList.add("is-open"); });
    $("[data-pv-close]").addEventListener("click", function () { pv.classList.remove("is-open"); });
  }

  /* ---------- 画面の切り替え ---------- */
  function tab(name, opt) {
    $$("[data-tab]").forEach(function (b) { if (b.dataset.tab === name) b.setAttribute("aria-current", "page"); else b.removeAttribute("aria-current"); });
    $$("[data-view]").forEach(function (v) { v.hidden = v.dataset.view !== name; });
    if (name === "orders") renderOrders();
    if (name === "publish") renderDiff();
    if (name === "items") {
      if (opt && opt.kind) itemState.kind = opt.kind;
      if (opt && opt.q === "soldout") itemState.kind = "gateau";
      renderKinds(); renderItems(); setPage(KINDS.filter(function (k) { return k.k === itemState.kind; })[0].page);
    }
    if (name === "days") { renderDays(); setPage("info.html"); }
    if (name === "notice") setPage("index.html");
    if (name === "season") setPage("index.html");
    scrollTo(0, 0);
  }

  function init() {
    KINDS = kinds();
    var info = baseDay(TODAY), d = new Date();
    $("[data-home-today]").textContent = (d.getMonth() + 1) + "月" + d.getDate() + "日（" + WD[d.getDay()] + "）　" + (info.closed ? "今日はお休みです" : "今日の営業 " + info.open.replace(/^0/, "") + "〜" + info.close + (info.cafe ? "" : "・カフェはお休み"));
    $$("[data-tab]").forEach(function (b) { b.addEventListener("click", function () { tab(b.dataset.tab); }); });
    $$("[data-go]").forEach(function (b) { b.addEventListener("click", function () { tab(b.dataset.go, { kind: b.dataset.goKind, q: b.dataset.goQ }); }); });
    renderKinds(); bindItems(); bindOrders(); bindNotice(); bindDays(); bindThemes(); bindPublish(); bindPreview();
    renderOrders(); renderThemes(); counts();
    refreshPreview(true);
  }

  draft = loadDraft();
  Promise.all(["products", "shop", "season"].map(function (n) { return fetch("../data/" + n + ".json", { cache: "no-store" }).then(function (r) { return r.json(); }); }))
    .then(function (r) { P = r[0]; S = r[1]; SE = r[2]; init(); })
    .catch(function () { document.getElementById("main").innerHTML = '<p class="empty">データを読み込めませんでした。サイトのフォルダをサーバーで開いてください（ファイルを直接開くと読み込めません）。</p>'; });
})();
