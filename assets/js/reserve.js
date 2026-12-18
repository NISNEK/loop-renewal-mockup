/* WEB予約（デコレーションケーキ）
   手順：ケーキ → サイズ・オプション → 受け取り日と時間 → お客様情報 → 確認
   ・受け取り日は、商品ごとの「何日前までに予約」・定休日・特別営業日・年末の受付停止を反映する
   ・この試作は送信しない。完了後の内容は管理画面の「予約一覧」で確認できるよう、このブラウザの中だけに保存する */
(function () {
  "use strict";
  function ready(fn) { if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", fn); else fn(); }
  ready(function () {
    var root = document.querySelector("[data-reserve]");
    if (!root || !window.LOOP) return;
    var L = window.LOOP, D = L.DATA, $ = function (s) { return root.querySelector(s); };
    var $$ = function (s) { return Array.prototype.slice.call(root.querySelectorAll(s)); };
    var yen = function (n) { return Number(n).toLocaleString() + "円"; };
    var esc = function (s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); };
    var SIZE = {}; D.sizes.forEach(function (s) { SIZE[s.go] = s; });
    var groups = { ichigo: "苺", choco: "チョコ", fruit: "フルーツ", tart: "タルト", special: "スペシャル", custom: "キャラクター・立体" };

    /* WEB予約できる商品（キャラチョコプレートは追加オプションなので一覧から外す） */
    var items = [];
    D.cakes.forEach(function (c) { if (c.web && c.web.length) items.push({ kind: "cakes", c: c, group: c.group, sizes: c.web }); });
    D.custom.forEach(function (c) { if (c.web && c.id !== "charachoco") items.push({ kind: "custom", c: c, group: "custom", sizes: Object.keys(c.prices) }); });
    var choco = D.custom.filter(function (c) { return c.id === "charachoco"; })[0];
    var CHOCO_PRICE = choco ? choco.prices.add : 1300;
    var MAIL_IDS = ["chara-photo", "award"];

    var st = { step: 1, item: null, size: null, variant: null, msg: "", choco: false, qty: 1, date: null, time: "", filter: "all" };
    var stepEls = $$("[data-step]"), ind = $$("[data-step-ind]");
    var next = $("[data-rnext]"), back = $("[data-rback]"), err = $("[data-rerr]");

    /* ---------- 1. ケーキ ---------- */
    function renderFilter() {
      var used = {}; items.forEach(function (it) { used[it.group] = 1; });
      var html = '<button type="button" data-g="all" aria-pressed="true">すべて</button>';
      Object.keys(groups).forEach(function (g) { if (used[g]) html += '<button type="button" data-g="' + g + '" aria-pressed="false">' + groups[g] + "</button>"; });
      $("[data-rfilter]").innerHTML = html;
    }
    function renderCakes() {
      $("[data-rcakes]").innerHTML = items.map(function (it, i) {
        var c = it.c, out = c.months && c.months.indexOf(new Date(L.parse(L.today)).getMonth() + 1) < 0 && c.months.indexOf((L.parse(L.today).getMonth() + 1) % 12 + 1) < 0;
        var off = c.public === false || c.soldout || out;
        var low = Math.min.apply(null, it.sizes.map(function (s) { return c.prices[s]; }));
        var badge = '<span class="rcake__lead">受け取りの' + (c.lead || (c.badge === "3day" ? 3 : 2)) + "日前まで</span>";
        return '<li class="rcake" data-g="' + it.group + '"' + (st.filter !== "all" && st.filter !== it.group ? " hidden" : "") + '><button type="button" data-i="' + i + '" aria-pressed="' + (st.item === it) + '"' + (off ? " disabled" : "") + ">" +
          '<span class="rcake__ph"><img src="assets/img/' + c.img.split(":")[1] + '.webp" alt="" loading="lazy"></span>' +
          "<b>" + esc(c.name) + '</b><span class="rcake__meta">' + badge + '<span class="rcake__price">' + yen(low) + "〜</span></span>" +
          (off ? '<span class="rcake__off">' + (c.soldout ? "ただいま受付を休止しています" : out ? "販売期間外です" : "受付していません") + "</span>" : "") + "</button></li>";
      }).join("");
    }
    root.addEventListener("click", function (e) {
      var f = e.target.closest("[data-rfilter] button");
      if (f) {
        st.filter = f.dataset.g;
        $$("[data-rfilter] button").forEach(function (b) { b.setAttribute("aria-pressed", b === f); });
        $$(".rcake").forEach(function (li) { li.hidden = st.filter !== "all" && li.dataset.g !== st.filter; });
        return;
      }
      var b = e.target.closest(".rcake button");
      if (b) {
        var it = items[+b.dataset.i];
        if (st.item !== it) { st.item = it; st.size = it.sizes.length === 1 ? it.sizes[0] : null; st.variant = null; st.date = null; st.time = ""; st.choco = false; }
        $$(".rcake button").forEach(function (x) { x.setAttribute("aria-pressed", x === b); });
        update();
        go(2);
      }
    });

    /* ---------- 2. サイズ・オプション ---------- */
    function renderSize() {
      var it = st.item, c = it.c;
      $("[data-rpick]").innerHTML = '<img src="assets/img/' + c.img.split(":")[1] + '.webp" alt=""><div><b>' + esc(c.name) + "</b><p class=\"small\">" + esc(c.catch || "") + "</p></div>";
      $("[data-rsizes]").innerHTML = it.sizes.map(function (go) {
        var s = SIZE[go], lab = go === "one" ? "1本" : go + "号";
        return '<label class="ropt"><input type="radio" name="size" value="' + go + '"' + (st.size === go ? " checked" : "") + "><span><b>" + lab + "</b>" +
          (s ? "<small>" + s.cm + "cm・" + s.people + "</small>" : "") + "<em>" + yen(c.prices[go]) + "</em></span></label>";
      }).join("");
      var vw = $("[data-rvariant-wrap]");
      if (c.variants && c.variants.length) {
        vw.hidden = false;
        $("[data-rvariants]").innerHTML = c.variants.map(function (v) {
          return '<label class="ropt"><input type="radio" name="variant" value="' + esc(v.name) + '"' + (st.variant === v.name ? " checked" : "") + "><span><b>" + esc(v.name) + "</b></span></label>";
        }).join("");
      } else { vw.hidden = true; st.variant = null; }
      $("[data-rmsg]").value = st.msg;
      $("[data-rqty]").value = st.qty;
      chocoState();
    }
    function chocoState() {
      var wrap = $("[data-rchoco-wrap]"), cb = $("[data-rchoco]");
      var ok = st.item && st.item.kind === "cakes" && st.size && parseFloat(st.size) >= 5;
      wrap.hidden = !(st.item && st.item.kind === "cakes");
      cb.disabled = !ok; if (!ok) st.choco = false; cb.checked = st.choco;
    }
    root.addEventListener("change", function (e) {
      var t = e.target;
      if (t.name === "size") { st.size = t.value; chocoState(); }
      if (t.name === "variant") st.variant = t.value;
      if (t.matches("[data-rchoco]")) st.choco = t.checked;
      if (t.matches("[data-rqty]")) st.qty = +t.value;
      if (t.matches("[data-rtime]")) st.time = t.value;
      update();
    });
    root.addEventListener("input", function (e) { if (e.target.matches("[data-rmsg]")) st.msg = e.target.value; });

    /* ---------- 3. 受け取り日 ---------- */
    var feature = (D.season && D.season.feature) || {};
    function lead() { return st.item.c.lead || (st.item.c.badge === "3day" ? 3 : 2); }
    function dateState(key) {
      var info = L.dayInfo(key), id = st.item.c.id, b = feature.blackout;
      if (info.closed) return "お休み";
      var ms = st.item.c.months;
      if (ms && ms.indexOf(+key.slice(5, 7)) < 0) return "販売期間外";
      var min = L.parse(L.today); min.setDate(min.getDate() + lead());
      if (key < L.iso(min)) return "受付期間外";
      if (b && key >= b.from && key <= b.to) {
        if (b.ids.indexOf(id) >= 0) return "この期間は受付していません";
        if (b.early && b.early.ids.indexOf(id) >= 0 && L.today > b.early.order_by) return "受付を締め切りました";
        if (st.choco && b.early && b.early.ids.indexOf("charachoco") >= 0 && L.today > b.early.order_by) return "キャラチョコの受付を締め切りました";
      }
      return "";
    }
    function renderCal() {
      var min = L.parse(L.today); min.setDate(min.getDate() + lead());
      $("[data-rlead]").textContent = "このケーキは " + (min.getMonth() + 1) + "月" + min.getDate() + "日（" + L.WD[min.getDay()] + "）から受け取れます（" + lead() + "日前までのご予約）。それより早い受け取りはお電話 " + D.shop.tel + " へ。";
      var html = "", base = L.parse(L.today);
      for (var k = 0; k < 2; k++) {
        var first = new Date(base.getFullYear(), base.getMonth() + k + (min.getMonth() !== base.getMonth() && k === 0 ? 0 : 0), 1);
        var y = first.getFullYear(), m = first.getMonth(), days = new Date(y, m + 1, 0).getDate();
        var rows = "<tr>" + new Array(first.getDay() + 1).join("<td></td>");
        for (var d = 1; d <= days; d++) {
          var key = y + "-" + (m < 9 ? "0" : "") + (m + 1) + "-" + (d < 10 ? "0" : "") + d, why = dateState(key);
          rows += "<td><button type=\"button\" data-date=\"" + key + "\"" + (why ? " disabled" : "") + ' aria-pressed="' + (st.date === key) + '" aria-label="' + (m + 1) + "月" + d + "日" + (why ? "（" + why + "）" : "") + '">' + d + "</button></td>";
          if (new Date(y, m, d).getDay() === 6 && d < days) rows += "</tr><tr>";
        }
        html += '<div class="cal"><p class="cal__title">' + y + "年" + (m + 1) + "月</p><table><thead><tr>" + L.WD.map(function (w) { return "<th>" + w + "</th>"; }).join("") + "</tr></thead><tbody>" + rows + "</tr></tbody></table></div>";
      }
      $("[data-rcal]").innerHTML = html;
      renderTimes();
    }
    function renderTimes() {
      var sel = $("[data-rtime]");
      if (!st.date) { sel.disabled = true; sel.innerHTML = '<option value="">先に日付を選んでください</option>'; return; }
      var info = L.dayInfo(st.date), out = ['<option value="">時間を選んでください</option>'];
      var h = +info.open.slice(0, 2), mi = +info.open.slice(3), endH = +info.close.slice(0, 2) - 1;
      if (mi > 0 && mi <= 30) mi = 30; else if (mi > 30) { h++; mi = 0; }
      for (; h < endH || (h === endH && mi === 0); ) {
        var v = h + ":" + (mi ? "30" : "00");
        out.push('<option' + (st.time === v ? " selected" : "") + ">" + v + "</option>");
        if (mi) { h++; mi = 0; } else mi = 30;
      }
      sel.innerHTML = out.join(""); sel.disabled = false;
      if (st.time && sel.value !== st.time) st.time = "";
    }
    root.addEventListener("click", function (e) {
      var b = e.target.closest("[data-date]");
      if (!b || b.disabled) return;
      st.date = b.dataset.date;
      $$("[data-date]").forEach(function (x) { x.setAttribute("aria-pressed", x === b); });
      renderTimes(); update();
    });

    /* ---------- 4. お客様情報 ---------- */
    var form = $("[data-rform]");
    function mailNote() {
      var n = $("[data-rmailnote]"), need = st.choco || (st.item && MAIL_IDS.indexOf(st.item.c.id) >= 0);
      n.hidden = !need;
      if (need) n.textContent = "ご予約のあと、お名前・お電話番号を書いたメールで" + (st.item.c.id === "award" ? "表彰状の文面" : "画像") + "を " + D.shop.email + " へお送りください。";
    }
    function checkForm() {
      var bad = null;
      Array.prototype.forEach.call(form.elements, function (f) {
        if (!f.name) return;
        var v = f.value.trim(), ok = true;
        if (f.required && !v) ok = false;
        if (ok && f.name === "tel") ok = /^0\d{9,10}$/.test(v.replace(/[-ー－\s]/g, ""));
        if (ok && f.name === "email") ok = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);
        if (ok && f.name === "kana") ok = /^[゠-ヿ\s　]+$/.test(v);
        f.setAttribute("aria-invalid", ok ? "false" : "true");
        if (!ok && !bad) bad = f;
      });
      return bad;
    }
    var formMsg = { name: "お名前を入力してください", kana: "フリガナをカタカナで入力してください", tel: "電話番号を数字で入力してください（例：09012345678）", email: "メールアドレスを正しく入力してください" };
    form.addEventListener("input", function (e) { if (e.target.getAttribute("aria-invalid") === "true") checkForm(); update(); });

    /* ---------- 5. 確認 ---------- */
    function total() {
      if (!st.item || !st.size) return 0;
      return (st.item.c.prices[st.size] + (st.choco ? CHOCO_PRICE : 0)) * st.qty;
    }
    function dateText(k) { var d = L.parse(k); return (d.getMonth() + 1) + "月" + d.getDate() + "日（" + L.WD[d.getDay()] + "）"; }
    function rows() {
      var c = st.item.c, f = form.elements, size = st.size === "one" ? "1本" : st.size + "号" + (SIZE[st.size] ? "（" + SIZE[st.size].cm + "cm）" : "");
      var r = [["ケーキ", c.name + (st.variant ? "（" + st.variant + "）" : "")], ["サイズ", size], ["個数", st.qty + "個"],
        ["メッセージ", st.msg || "なし"], ["キャラチョコ", st.choco ? "あり（＋" + yen(CHOCO_PRICE) + "）" : "なし"],
        ["受け取り", dateText(st.date) + " " + st.time + "　店頭"], ["お名前", f.name.value + "（" + f.kana.value + "）"],
        ["電話番号", f.tel.value], ["メール", f.email.value]];
      if (f.note.value.trim()) r.push(["ご要望", f.note.value.trim()]);
      r.push(["合計（税込）", yen(total())]);
      if (st.item.kind !== "cakes") r = r.filter(function (x) { return x[0] !== "キャラチョコ"; });
      return r;
    }
    function dl(rs) { return rs.map(function (x) { return "<div><dt>" + esc(x[0]) + "</dt><dd>" + esc(x[1]) + "</dd></div>"; }).join(""); }

    /* ---------- 手順の移動 ---------- */
    function valid(step) {
      if (step === 1) return st.item ? "" : "ケーキを選んでください";
      if (step === 2) {
        if (!st.size) return "サイズを選んでください";
        if (st.item.c.variants && st.item.c.variants.length && !st.variant) return "種類を選んでください";
        return "";
      }
      if (step === 3) { if (!st.date) return "受け取り日を選んでください"; if (!st.time) return "受け取り時間を選んでください"; return ""; }
      if (step === 4) { var b = checkForm(); return b ? formMsg[b.name] : ""; }
      return "";
    }
    function go(n) {
      st.step = n;
      stepEls.forEach(function (s) { s.hidden = +s.dataset.step !== n; });
      ind.forEach(function (li) {
        var k = +li.dataset.stepInd;
        if (k === n) li.setAttribute("aria-current", "step"); else li.removeAttribute("aria-current");
        li.classList.toggle("is-done", k < n);
      });
      if (n === 2) renderSize();
      if (n === 3) renderCal();
      if (n === 4) mailNote();
      if (n === 5) $("[data-rconfirm]").innerHTML = dl(rows());
      err.textContent = "";
      back.hidden = n === 1 || n === 6;
      next.textContent = n === 5 ? "この内容で予約する" : "次へ";
      update();
      var cur = stepEls.filter(function (s) { return +s.dataset.step === n; })[0];
      var y = root.getBoundingClientRect().top + scrollY - 90;
      if (scrollY > y) scrollTo({ top: y, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
      if (n > 1) { var h = cur.querySelector("h2"); h.setAttribute("tabindex", "-1"); h.focus({ preventScroll: true }); }
    }
    next.addEventListener("click", function () {
      var m = valid(st.step);
      if (m) {
        err.textContent = m;
        if (st.step === 4) { var b = checkForm(); if (b) b.focus(); }
        return;
      }
      if (st.step === 5) return finish();
      go(st.step + 1);
    });
    back.addEventListener("click", function () { if (st.step > 1) go(st.step - 1); });

    function finish() {
      var no = "L" + L.today.replace(/-/g, "").slice(2) + "-" + String(Math.floor(Math.random() * 9000) + 1000);
      var rs = rows(), f = form.elements;
      $("[data-rno]").textContent = no;
      $("[data-rdone]").innerHTML = dl(rs);
      try {
        var list = JSON.parse(localStorage.getItem("loop-reservations") || "[]");
        list.unshift({ no: no, created: new Date().toISOString(), id: st.item.c.id, name: st.item.c.name, variant: st.variant, size: st.size, qty: st.qty,
          msg: st.msg, choco: st.choco, date: st.date, time: st.time, total: total(), customer: f.name.value, kana: f.kana.value, tel: f.tel.value, email: f.email.value, note: f.note.value, status: "受付" });
        localStorage.setItem("loop-reservations", JSON.stringify(list.slice(0, 3000)));
      } catch (e) { /* 保存できなくても表示は続ける */ }
      document.body.classList.add("is-done");
      go(6);
    }

    /* ---------- 右の「ご予約の内容」 ---------- */
    function update() {
      var box = document.querySelector("[data-rsum-item]");
      if (!st.item) box.innerHTML = '<p class="rsum__empty">まだ選ばれていません</p>';
      else {
        var c = st.item.c, parts = [];
        if (st.size) parts.push(st.size === "one" ? "1本" : st.size + "号");
        if (st.variant) parts.push(st.variant);
        if (st.choco) parts.push("キャラチョコ");
        if (st.qty > 1) parts.push(st.qty + "個");
        if (st.date) parts.push(dateText(st.date) + (st.time ? " " + st.time : ""));
        box.innerHTML = '<img src="assets/img/' + c.img.split(":")[1] + '.webp" alt=""><b>' + esc(c.name) + "</b>" + (parts.length ? "<span>" + esc(parts.join("・")) + "</span>" : "");
      }
      document.querySelector("[data-rsum-total]").textContent = yen(total());
      next.disabled = st.step === 1 ? !st.item : false;
    }

    renderFilter(); renderCakes();
    /* decoration.html から「このケーキを予約」で来たとき */
    var want = new URLSearchParams(location.search).get("cake");
    if (want) items.forEach(function (it, i) { if (it.c.id === want && !(it.c.public === false || it.c.soldout)) { st.item = it; if (it.sizes.length === 1) st.size = it.sizes[0]; } });
    go(st.item ? 2 : 1);
  });
})();
