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
      (o.sample ? '<span class="tag tag--sample">見本</span>' : "") + "<span>" + esc(o.customer) + " 様・" + esc(o.tel) + (o.msg ? "・プレート「" + esc(o.msg) + "」" : "") + "・予約番号 " + esc(o.no) + "</span></div>" +
      '<div class="order__act"><span class="order__total">' + yen(o.total) + '</span><button type="button" class="btn btn--sm' + (o.status === "お渡し済み" ? " btn--ghost" : "") + '" data-done>' + (o.status === "お渡し済み" ? "お渡し済みを取り消す" : "お渡し済みにする") + "</button></div></li>";
  }
  var orderMode = "date";
  function cakeOptions(sel) {
    var cur = sel.value, seen = {}, opts = [];
    [].concat(P.cakes, P.custom).forEach(function (c) { if (!seen[c.id]) { seen[c.id] = 1; opts.push([c.id, c.name]); } });
    sel.innerHTML = '<option value="">すべてのケーキ</option>' + opts.map(function (o) { return '<option value="' + esc(o[0]) + '">' + esc(o[1]) + "</option>"; }).join("");
    sel.value = cur;
  }
  function sizeLabel(s) { return s === "one" ? "1本" : s + "号"; }
  function renderByCake(list) {
    var by = {};
    list.forEach(function (o) {
      var b = by[o.id] = by[o.id] || { id: o.id, name: o.name, orders: 0, qty: 0, total: 0, sizes: {}, next: "" };
      b.orders++; b.qty += o.qty || 1; b.total += o.total || 0;
      var sz = sizeLabel(o.size); b.sizes[sz] = (b.sizes[sz] || 0) + (o.qty || 1);
      if (o.date >= TODAY && o.status !== "お渡し済み" && (!b.next || o.date < b.next)) b.next = o.date;
    });
    var rows = Object.keys(by).map(function (k) { return by[k]; }).sort(function (a, b) { return b.qty - a.qty; });
    $("[data-bycake]").innerHTML = rows.length ? '<table class="tbl"><thead><tr><th scope="col">ケーキ</th><th scope="col">予約</th><th scope="col">個数</th><th scope="col">サイズの内訳</th><th scope="col">次の受け取り</th><th scope="col">金額</th><th scope="col"><span class="vh">一覧</span></th></tr></thead><tbody>' +
      rows.map(function (b) {
        return '<tr><th scope="row">' + esc(b.name) + "</th><td>" + b.orders + "件</td><td>" + b.qty + "個</td><td>" +
          Object.keys(b.sizes).map(function (s) { return esc(s) + "×" + b.sizes[s]; }).join("　") + "</td><td>" + (b.next ? esc(jp(b.next)) : "—") + "</td><td>" + yen(b.total) +
          '</td><td><button type="button" class="btn btn--ghost btn--sm" data-cake-pick="' + esc(b.id) + '">予約を見る</button></td></tr>';
      }).join("") + "</tbody></table>" : "";
  }
  function renderOrders() {
    var all = orders(), f = $("[data-order-filter]").value, cake = $("[data-order-cake]").value;
    var list = all.filter(function (o) {
      if (cake && o.id !== cake) return false;
      if (f === "future") return o.date >= TODAY && o.status !== "お渡し済み";
      if (f === "done") return o.status === "お渡し済み";
      return true;
    }).sort(function (a, b) { return (a.date + a.time).localeCompare(b.date + b.time); });
    $("[data-bycake]").hidden = orderMode !== "cake";
    if (orderMode === "cake") renderByCake(list);
    $("[data-orders]").hidden = orderMode === "cake";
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
    cakeOptions($("[data-order-cake]"));
    $("[data-order-cake]").addEventListener("change", renderOrders);
    $$("[data-order-mode]").forEach(function (b) {
      b.addEventListener("click", function () {
        orderMode = b.dataset.orderMode;
        $$("[data-order-mode]").forEach(function (x) { x.setAttribute("aria-pressed", x === b); });
        renderOrders();
      });
    });
    $("[data-bycake]").addEventListener("click", function (e) {
      var b = e.target.closest("[data-cake-pick]"); if (!b) return;
      $("[data-order-cake]").value = b.dataset.cakePick; orderMode = "date";
      $$("[data-order-mode]").forEach(function (x) { x.setAttribute("aria-pressed", x.dataset.orderMode === "date"); });
      renderOrders();
    });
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
  var FX = [["wreath", "ロゴのリース"], ["garland", "上につるす飾り"], ["snow", "舞う雪・花びら"], ["pattern", "背景の柄"], ["mark", "見出しの小さなリース"], ["stripe", "ヘッダー下の縞"], ["band", "区切りの帯"]];
  function season(t) {
    var o = (draft.seasons || {})[t.id] || {}, r = Object.assign({}, t, o);
    r.fx = Object.assign({}, t.fx || {}, o.fx || {});
    return r;
  }
  function activeTheme() {
    if (draft.theme) return draft.theme;
    var md = TODAY.slice(5), th = "";
    SE.themes.forEach(function (t) { var x = season(t); if (x.on === false || th) return; if (x.from <= x.to ? (md >= x.from && md <= x.to) : (md >= x.from || md <= x.to)) th = x.id; });
    return th;
  }
  function setSeason(id, key, val) {
    var t = SE.themes.filter(function (x) { return x.id === id; })[0];
    draft.seasons = draft.seasons || {};
    var o = draft.seasons[id] = draft.seasons[id] || {};
    if (key.indexOf("fx:") === 0) {
      var k = key.slice(3), orig = (t.fx || {})[k] !== false;
      o.fx = o.fx || {};
      if (val === orig) delete o.fx[k]; else o.fx[k] = val;
      if (!Object.keys(o.fx).length) delete o.fx;
    } else {
      var orig2 = key === "on" ? t.on !== false : t[key];
      if (val === orig2) delete o[key]; else o[key] = val;
    }
    if (!Object.keys(o).length) delete draft.seasons[id];
    if (!Object.keys(draft.seasons).length) delete draft.seasons;
  }
  function mdSelect(name, v) {
    var p = v.split("-"), m = "", d = "";
    for (var i = 1; i <= 12; i++) m += '<option value="' + pad(i) + '"' + (pad(i) === p[0] ? " selected" : "") + ">" + i + "月</option>";
    for (var j = 1; j <= 31; j++) d += '<option value="' + pad(j) + '"' + (pad(j) === p[1] ? " selected" : "") + ">" + j + "日</option>";
    return '<span class="md"><select data-md="' + name + ':m" aria-label="月">' + m + '</select><select data-md="' + name + ':d" aria-label="日">' + d + "</select></span>";
  }
  function renderSeasons() {
    var act = activeTheme(), name = (SE.themes.filter(function (t) { return t.id === act; })[0] || {}).name;
    $("[data-season-now]").textContent = "いまサイトに出ている飾り：" + (name || "なし（季節の飾りの期間外）") + (draft.theme ? "（手動で選んでいます）" : "（日付で自動）");
    $("[data-seasons]").innerHTML = SE.themes.map(function (t) {
      var x = season(t), sw = (SW[t.id] || SW.auto).map(function (c) { return '<i style="background:' + c + '"></i>'; }).join(""), chg = !!(draft.seasons || {})[t.id];
      return '<article class="season' + (x.on === false ? " is-off" : "") + (chg ? " is-changed" : "") + (act === t.id ? " is-now" : "") + '" data-season="' + t.id + '">' +
        '<header class="season__hd"><span class="theme__sw">' + sw + "</span><h3>" + esc(t.name) + "</h3>" + (act === t.id ? '<span class="tag tag--now">いま表示中</span>' : "") + (chg ? '<span class="tag tag--chg">未公開の変更</span>' : "") +
        '<label class="switch switch--sm"><input type="checkbox" data-s-on' + (x.on === false ? "" : " checked") + "><span>使う</span></label></header>" +
        '<div class="season__when"><span>期間</span>' + mdSelect("from", x.from) + "〜" + mdSelect("to", x.to) + "</div>" +
        '<fieldset class="season__fx"><legend>出す飾り</legend>' + FX.map(function (f) { return '<label class="check check--sm"><input type="checkbox" data-s-fx="' + f[0] + '"' + (x.fx[f[0]] === false ? "" : " checked") + "> " + f[1] + "</label>"; }).join("") + "</fieldset>" +
        '<p class="season__act"><button type="button" class="btn btn--ghost btn--sm" data-s-pv>プレビュー</button>' + (chg ? '<button type="button" class="btn btn--ghost btn--sm" data-s-revert>元に戻す</button>' : "") + "</p></article>";
    }).join("");
  }
  function previewTheme(id) {
    pvTheme = id;
    var n = $("[data-pv-theme]"), t = SE.themes.filter(function (x) { return x.id === id; })[0];
    n.hidden = !id; n.innerHTML = id ? esc(t.name) + "の見た目を表示中 <button type=\"button\" data-pv-theme-off>戻す</button>" : "";
    refreshPreview(true);
  }
  function bindThemes() {
    $("[data-themes]").addEventListener("click", function (e) {
      var b = e.target.closest("[data-theme]"); if (!b) return;
      if (b.dataset.theme === "auto") delete draft.theme; else draft.theme = b.dataset.theme;
      pvTheme = ""; previewTheme("");
      save("季節の飾りを変えました"); renderThemes(); renderSeasons(); setPage("index.html");
    });
    var box = $("[data-seasons]");
    box.addEventListener("change", function (e) {
      var art = e.target.closest("[data-season]"); if (!art) return;
      var id = art.dataset.season, el = e.target;
      if (el.matches("[data-s-on]")) setSeason(id, "on", el.checked);
      else if (el.matches("[data-s-fx]")) setSeason(id, "fx:" + el.dataset.sFx, el.checked);
      else if (el.matches("[data-md]")) {
        var w = el.dataset.md.split(":")[0];
        setSeason(id, w, $('[data-md="' + w + ':m"]', art).value + "-" + $('[data-md="' + w + ':d"]', art).value);
      }
      save("季節の設定を変えました"); renderSeasons(); previewTheme(id);
    });
    box.addEventListener("click", function (e) {
      var art = e.target.closest("[data-season]"); if (!art) return;
      if (e.target.closest("[data-s-pv]")) { setPage("index.html"); previewTheme(art.dataset.season); }
      if (e.target.closest("[data-s-revert]")) { delete draft.seasons[art.dataset.season]; if (!Object.keys(draft.seasons).length) delete draft.seasons; save("元に戻しました"); renderSeasons(); previewTheme(art.dataset.season); }
    });
    $("[data-pv-theme]").addEventListener("click", function (e) { if (e.target.closest("[data-pv-theme-off]")) previewTheme(""); });
  }

  /* ---------- 集計（WEB予約の数） ---------- */
  var stState = { unit: "month", metric: "orders", range: "", cake: "" };
  var MET = { orders: ["注文数", "件"], qty: ["個数", "個"], total: ["売上（税込）", "円"] };
  function val(o, m) { return m === "orders" ? 1 : m === "qty" ? (o.qty || 1) : (o.total || 0); }
  function fmt(n, m) { return m === "total" ? yen(n) : n.toLocaleString() + MET[m][1]; }
  function rangeOptions() {
    var all = orders(), years = {}, months = {};
    all.forEach(function (o) { years[o.date.slice(0, 4)] = 1; months[o.date.slice(0, 7)] = 1; });
    years[TODAY.slice(0, 4)] = 1; months[TODAY.slice(0, 7)] = 1;
    var sel = $("[data-st-range]"), wrap = $("[data-st-range-wrap]"), list;
    if (stState.unit === "day") list = Object.keys(months).sort().reverse().map(function (k) { return [k, k.replace("-", "年") + "月"]; });
    else if (stState.unit === "month") list = Object.keys(years).sort().reverse().map(function (k) { return [k, k + "年"]; });
    else list = [];
    wrap.hidden = !list.length;
    if (!list.some(function (x) { return x[0] === stState.range; })) stState.range = list.length ? (stState.unit === "day" ? TODAY.slice(0, 7) : TODAY.slice(0, 4)) : "";
    sel.innerHTML = list.map(function (x) { return '<option value="' + x[0] + '"' + (x[0] === stState.range ? " selected" : "") + ">" + x[1] + "</option>"; }).join("");
  }
  function buckets(list) {
    var u = stState.unit, out = [];
    if (u === "day") {
      var y = +stState.range.slice(0, 4), m = +stState.range.slice(5, 7), n = new Date(y, m, 0).getDate();
      for (var d = 1; d <= n; d++) out.push({ key: stState.range + "-" + pad(d), label: d + "", long: m + "月" + d + "日" });
    } else if (u === "month") {
      for (var i = 1; i <= 12; i++) out.push({ key: stState.range + "-" + pad(i), label: i + "月", long: stState.range + "年" + i + "月" });
    } else {
      var ys = list.map(function (o) { return +o.date.slice(0, 4); }).concat([+TODAY.slice(0, 4)]);
      for (var yy = Math.min.apply(null, ys); yy <= Math.max.apply(null, ys); yy++) out.push({ key: yy + "", label: yy + "年", long: yy + "年" });
    }
    out.forEach(function (b) { b.v = 0; b.n = 0; });
    list.forEach(function (o) { out.forEach(function (b) { if (o.date.indexOf(b.key) === 0) { b.v += val(o, stState.metric); b.n++; } }); });
    return out;
  }
  function niceMax(v) { if (v <= 0) return 1; var p = Math.pow(10, Math.floor(Math.log10(v))), f = v / p; return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * p; }
  function chartSVG(bs) {
    var W = 720, H = 260, L = 56, R = 8, T = 12, B = 30, iw = W - L - R, ih = H - T - B, max = niceMax(Math.max.apply(null, bs.map(function (b) { return b.v; })));
    var bw = iw / bs.length, g = "", m = stState.metric, fm = Math.round(max / Math.pow(10, Math.floor(Math.log10(max)))), ticks = max <= 5 ? max : fm === 2 ? 4 : 5;
    for (var t = 0; t <= ticks; t++) {
      var y = T + ih - ih * t / ticks, v = max * t / ticks;
      g += '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + y + '" y2="' + y + '" class="ch__grid"/><text x="' + (L - 8) + '" y="' + (y + 4) + '" class="ch__ax" text-anchor="end">' + (m === "total" ? (v >= 10000 ? (v / 10000) + "万" : v.toLocaleString()) : v) + "</text>";
    }
    var step = bs.length > 16 ? 5 : 1;
    bs.forEach(function (b, i) {
      var h = ih * b.v / max, x = L + i * bw, w = Math.max(3, Math.min(bw * .62, 44)), cx = x + bw / 2;
      if (b.v > 0) {
        var r = Math.min(4, w / 2, h), y0 = T + ih, y1 = y0 - h;
        g += '<path class="ch__bar" d="M' + (cx - w / 2) + "," + y0 + "V" + (y1 + r) + "Q" + (cx - w / 2) + "," + y1 + " " + (cx - w / 2 + r) + "," + y1 + "H" + (cx + w / 2 - r) + "Q" + (cx + w / 2) + "," + y1 + " " + (cx + w / 2) + "," + (y1 + r) + "V" + y0 + 'Z"/>';
      }
      g += '<rect class="ch__hit" x="' + x + '" y="' + T + '" width="' + bw + '" height="' + ih + '" data-tip="' + esc(b.long + "：" + fmt(b.v, m) + (m !== "orders" ? "（" + b.n + "件）" : "")) + '"/>';
      if (i % step === 0 || i === bs.length - 1) g += '<text x="' + cx + '" y="' + (H - 10) + '" class="ch__ax" text-anchor="middle">' + esc(b.label) + "</text>";
    });
    g += '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + (T + ih) + '" y2="' + (T + ih) + '" class="ch__base"/>';
    return '<svg viewBox="0 0 ' + W + " " + H + '" role="img" aria-label="' + esc($("[data-st-title]").textContent) + '">' + g + '</svg><div class="ch__tip" role="status" aria-live="polite" hidden></div>';
  }
  function renderStats() {
    rangeOptions(); cakeOptions($("[data-st-cake]")); $("[data-st-cake]").value = stState.cake;
    var all = orders(), m = stState.metric;
    var list = all.filter(function (o) { return !stState.cake || o.id === stState.cake; });
    var inRange = list.filter(function (o) { return !stState.range || o.date.indexOf(stState.range) === 0; });
    var bs = buckets(inRange);
    var unitName = { day: "日ごと", month: "月ごと", year: "年ごと" }[stState.unit];
    var rangeName = stState.range ? (stState.unit === "day" ? stState.range.replace("-", "年") + "月" : stState.range + "年") + "・" : "";
    $("[data-st-title]").textContent = rangeName + unitName + "の" + MET[m][0];
    $("[data-st-chart]").innerHTML = chartSVG(bs);
    $("[data-st-table]").innerHTML = '<table class="tbl"><thead><tr><th scope="col">期間</th><th scope="col">' + MET[m][0] + '</th><th scope="col">注文数</th></tr></thead><tbody>' +
      bs.filter(function (b) { return stState.unit !== "day" || b.n; }).map(function (b) { return '<tr><th scope="row">' + esc(b.long) + "</th><td>" + fmt(b.v, m) + "</td><td>" + b.n + "件</td></tr>"; }).join("") + "</tbody></table>";
    var sum = function (arr, mm) { return arr.reduce(function (a, o) { return a + val(o, mm); }, 0); };
    $("[data-st-kpis]").innerHTML = [["注文数", sum(inRange, "orders") + "件"], ["個数", sum(inRange, "qty") + "個"], ["売上（税込）", yen(sum(inRange, "total"))], ["1件あたり", inRange.length ? yen(Math.round(sum(inRange, "total") / inRange.length)) : "—"]]
      .map(function (k) { return '<div class="stat"><span>' + (rangeName ? rangeName.replace("・", "") + "の" : "全期間の") + k[0] + "</span><b>" + k[1] + "</b></div>"; }).join("");
    /* ケーキ別のランキング（横棒） */
    var by = {};
    inRange.forEach(function (o) { var b = by[o.id] = by[o.id] || { name: o.name, v: 0 }; b.v += val(o, m); });
    var rows = Object.keys(by).map(function (k) { return by[k]; }).sort(function (a, b) { return b.v - a.v; }), top = rows.length ? rows[0].v : 1;
    $("[data-st-rank-title]").textContent = "ケーキ別の" + MET[m][0] + (rangeName ? "（" + rangeName.replace("・", "") + "）" : "");
    $("[data-st-rank]").innerHTML = rows.length ? rows.map(function (r) { return '<div class="rank__row"><span class="rank__name">' + esc(r.name) + '</span><span class="rank__bar"><i style="width:' + Math.max(1, r.v / top * 100) + '%"></i></span><b>' + fmt(r.v, m) + "</b></div>"; }).join("") : '<p class="empty">この期間の予約はまだありません。</p>';
    var smp = all.filter(function (o) { return o.sample; }).length;
    $("[data-st-note]").textContent = smp ? "いま、確認用の見本データ " + smp + " 件が入っています（実際の予約ではありません）。確認が終わったら消してください。" : "予約がまだ少ないときは、見本データでグラフの見え方を確認できます。見本データは実際の予約一覧にも「見本」と表示され、いつでも消せます。";
    $("[data-st-sample]").hidden = !!smp; $("[data-st-sample-del]").hidden = !smp;
  }
  function makeSample() {
    var cakes = P.cakes.filter(function (c) { return c.web && c.web.length; }), R = 12345, out = [], now = parse(TODAY);
    function rnd() { R = (R * 16807) % 2147483647; return (R - 1) / 2147483646; }
    var start = new Date(now.getFullYear() - 1, 0, 1);
    for (var d = new Date(start); d <= now; d.setDate(d.getDate() + 1)) {
      if (d.getDay() === 1 || d.getDay() === 2) continue;
      var mo = d.getMonth(), base = mo === 11 && d.getDate() >= 20 ? 9 : d.getDay() === 0 || d.getDay() === 6 ? 2.4 : 1.1;
      var n = Math.floor(base * rnd() * 2);
      for (var i = 0; i < n; i++) {
        var c = cakes[Math.floor(Math.pow(rnd(), 1.6) * cakes.length)], sz = c.web[Math.floor(rnd() * c.web.length)], qty = rnd() < .1 ? 2 : 1;
        out.push({ no: "S" + iso(d).replace(/-/g, "") + i, sample: true, id: c.id, name: c.name, size: sz, qty: qty, date: iso(d), time: "14:00", total: c.prices[sz] * qty, customer: "見本", tel: "—", status: iso(d) < TODAY ? "お渡し済み" : "受付" });
      }
    }
    var list = orders().filter(function (o) { return !o.sample; }).concat(out);
    localStorage.setItem(RKEY, JSON.stringify(list));
  }

  function bindStats() {
    function seg(attr, key) {
      $$("[" + attr + "]").forEach(function (b) {
        b.addEventListener("click", function () {
          stState[key] = b.getAttribute(attr);
          $$("[" + attr + "]").forEach(function (x) { x.setAttribute("aria-pressed", x === b); });
          renderStats();
        });
      });
    }
    seg("data-st-unit", "unit"); seg("data-st-metric", "metric");
    $("[data-st-range]").addEventListener("change", function (e) { stState.range = e.target.value; renderStats(); });
    $("[data-st-cake]").addEventListener("change", function (e) { stState.cake = e.target.value; renderStats(); });
    $("[data-st-sample]").addEventListener("click", function () { makeSample(); renderStats(); renderOrders(); toast("見本データを入れました"); });
    $("[data-st-sample-del]").addEventListener("click", function () {
      localStorage.setItem(RKEY, JSON.stringify(orders().filter(function (o) { return !o.sample; })));
      renderStats(); renderOrders(); toast("見本データを消しました");
    });
    var ch = $("[data-st-chart]");
    function tip(e) {
      var r = e.target.closest && e.target.closest("[data-tip]"), t = $(".ch__tip", ch);
      if (!t) return;
      if (!r) { t.hidden = true; return; }
      var box = ch.getBoundingClientRect(), rb = r.getBoundingClientRect();
      t.textContent = r.dataset.tip; t.hidden = false;
      t.style.left = Math.min(box.width - t.offsetWidth, Math.max(0, rb.left - box.left + rb.width / 2 - t.offsetWidth / 2)) + "px";
      $$(".ch__hit.is-on", ch).forEach(function (x) { x.classList.remove("is-on"); }); r.classList.add("is-on");
    }
    ch.addEventListener("mousemove", tip); ch.addEventListener("click", tip);
    ch.addEventListener("mouseleave", function () { var t = $(".ch__tip", ch); if (t) t.hidden = true; });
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
    Object.keys(draft.seasons || {}).forEach(function (id) {
      var t = SE.themes.filter(function (x) { return x.id === id; })[0], o = draft.seasons[id], w = [];
      if (o.on != null) w.push(o.on ? "使う" : "使わない");
      if (o.from || o.to) { var x = season(t); w.push("期間を " + x.from.replace("-", "/") + "〜" + x.to.replace("-", "/") + " に"); }
      if (o.fx) Object.keys(o.fx).forEach(function (k) { var f = FX.filter(function (z) { return z[0] === k; })[0]; w.push(f[1] + "を" + (o.fx[k] ? "出す" : "出さない")); });
      out.push(["季節", t.name + "：" + w.join("、")]);
    });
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
      draft = {}; save("変更を取り消しました"); renderItems(); sel = null; renderDays(); renderThemes(); renderSeasons(); renderNews(); renderDiff();
      var n = S.notice; $("[data-notice-on]").checked = n.on; $("[data-notice-text]").value = n.text; $("[data-notice-link]").value = n.link;
    });
  }

  /* ---------- プレビュー ---------- */
  var pvPage = "index.html", pvTheme = "";
  function setPage(p) { if (p === pvPage && $("[data-pv-frame]").getAttribute("src")) return; pvPage = p; $("[data-pv-page]").value = p; refreshPreview(true); }
  function refreshPreview(nav) {
    var f = $("[data-pv-frame]");
    if (nav || !f.getAttribute("src")) f.setAttribute("src", "../" + pvPage + "?preview=1" + (pvTheme ? "&theme=" + pvTheme : ""));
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
    if (name === "stats") renderStats();
    if (name === "season") renderSeasons();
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
    renderKinds(); bindItems(); bindOrders(); bindNotice(); bindDays(); bindThemes(); bindStats(); bindPublish(); bindPreview();
    renderOrders(); renderThemes(); renderSeasons(); counts();
    refreshPreview(true);
  }

  draft = loadDraft();
  Promise.all(["products", "shop", "season"].map(function (n) { return fetch("../data/" + n + ".json", { cache: "no-store" }).then(function (r) { return r.json(); }); }))
    .then(function (r) { P = r[0]; S = r[1]; SE = r[2]; init(); })
    .catch(function () { document.getElementById("main").innerHTML = '<p class="empty">データを読み込めませんでした。サイトのフォルダをサーバーで開いてください（ファイルを直接開くと読み込めません）。</p>'; });
})();
