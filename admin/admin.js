/* 管理画面モックアップ
 * - ../data/*.json を読み込み、変更はこのブラウザの localStorage にだけ保存する
 * - サーバーへの送信・公開はしない（「公開する」ボタンはそのことを明示する）
 */
(() => {
  const KEY = 'loop-admin-mock-v1';
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const yen = (n) => (n == null ? '確認中' : n.toLocaleString('ja-JP') + '円');
  const WD = ['日', '月', '火', '水', '木', '金', '土'];
  const SEG_LABEL = { cakes: '予約ケーキ', custom: '特注', cafe: 'カフェ', gifts: 'ギフト', baked: '焼き菓子', seasonal: '季節' };

  let state = null; // { shop, products, log: [] }
  let seg = 'cakes';
  let editing = null; // { seg, index }
  let photoURL = null;

  const imgSrc = (key) => {
    if (!key) return null;
    if (key.startsWith('blob:') || key.startsWith('data:')) return key;
    if (key.startsWith('shop:')) return '../assets/img/' + key.slice(5) + '.webp';
    if (key.startsWith('u:')) return '../assets/img/unsplash/' + key.slice(2) + '-800.webp';
    return null;
  };

  const save = () => {
    // blob: URL は再読み込みで消えるため保存しない（本番ではアップロードされる想定）
    const clone = JSON.parse(JSON.stringify(state, (k, v) => (typeof v === 'string' && v.startsWith('blob:') ? undefined : v)));
    try { localStorage.setItem(KEY, JSON.stringify(clone)); } catch (e) { /* 容量超過などは無視 */ }
  };
  const addLog = (text) => {
    state.log.unshift({ at: new Date().toISOString(), text });
    state.log = state.log.slice(0, 50);
    save();
    renderLogs();
  };
  const toast = (msg) => {
    const t = $('[data-toast]');
    t.textContent = msg;
    t.classList.add('is-on');
    clearTimeout(toast.t);
    toast.t = setTimeout(() => t.classList.remove('is-on'), 2600);
  };

  async function load() {
    const saved = localStorage.getItem(KEY);
    if (saved) {
      try { state = JSON.parse(saved); return; } catch (e) { /* 壊れていたら読み直す */ }
    }
    const [shop, products] = await Promise.all([
      fetch('../data/shop.json').then((r) => r.json()),
      fetch('../data/products.json').then((r) => r.json()),
    ]);
    state = { shop, products, log: [] };
  }

  /* ---------- タブ ---------- */
  function go(tab) {
    $$('.tabs button').forEach((b) => (b.dataset.tab === tab ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current')));
    $$('[data-view]').forEach((v) => (v.hidden = v.dataset.view !== tab));
    if (tab === 'publish') renderChanges();
    $('#main').focus?.();
    window.scrollTo(0, 0);
  }

  /* ---------- ホーム ---------- */
  function renderHome() {
    const now = new Date();
    const closed = isClosed(now);
    const h = state.shop.hours;
    $('[data-home-today]').textContent = `${now.getMonth() + 1}月${now.getDate()}日（${WD[now.getDay()]}）は、サイト上で「${closed ? '定休日' : `営業日 ${h.open}〜${h.close}`}」と表示されています。`;
  }
  function renderLogs() {
    const html = state.log.slice(0, 8).map((l) => `<li><time>${new Date(l.at).toLocaleString('ja-JP', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })}</time><span>${esc(l.text)}</span></li>`).join('');
    $('[data-log]').innerHTML = html;
  }

  /* ---------- 商品 ---------- */
  const list = () => state.products[seg];
  function priceText(it) {
    if (it.prices) {
      const v = Object.values(it.prices).filter((n) => n != null);
      return v.length ? yen(Math.min(...v)) + '〜' : '確認中';
    }
    if ('price' in it) return yen(it.price);
    return it.period || '';
  }
  function renderItems() {
    $$('[data-seg]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.seg === seg)));
    const hasSold = seg === 'cafe';
    $('[data-items]').innerHTML = list().map((it, i) => {
      const src = imgSrc(it.img);
      const isPublic = it.public !== false;
      return `<li class="item${isPublic ? '' : ' is-hidden'}">
        ${src ? `<img class="item__img" src="${src}" alt="" loading="lazy" width="64" height="64">` : '<span class="item__img">写真なし</span>'}
        <div class="item__main">
          <span class="item__name">${esc(it.name)}</span>
          <span class="item__meta"><span>${esc(priceText(it))}</span>
            ${isPublic ? '' : '<span class="badge badge--off">非公開</span>'}
            ${it.soldout ? '<span class="badge badge--sold">売り切れ</span>' : ''}
            ${it.checked === false ? '<span class="badge">内容確認中</span>' : ''}</span>
        </div>
        <div class="item__toggles">
          <button type="button" class="tgl" data-act="public" data-i="${i}" aria-pressed="${isPublic}">公開</button>
          ${hasSold ? `<button type="button" class="tgl tgl--sold" data-act="soldout" data-i="${i}" aria-pressed="${!!it.soldout}">売り切れ</button>` : ''}
          <button type="button" class="tgl" data-act="edit" data-i="${i}">編集</button>
        </div>
        <div class="item__order">
          <button type="button" data-act="up" data-i="${i}" aria-label="${esc(it.name)}を上へ" ${i === 0 ? 'disabled' : ''}>↑</button>
          <button type="button" data-act="down" data-i="${i}" aria-label="${esc(it.name)}を下へ" ${i === list().length - 1 ? 'disabled' : ''}>↓</button>
        </div>
      </li>`;
    }).join('');
  }
  function onItemAct(e) {
    const b = e.target.closest('[data-act]');
    if (!b) return;
    const i = +b.dataset.i;
    const arr = list();
    const it = arr[i];
    switch (b.dataset.act) {
      case 'public':
        it.public = it.public === false;
        addLog(`「${it.name}」を${it.public ? '公開' : '非公開'}にしました`);
        break;
      case 'soldout':
        it.soldout = !it.soldout;
        addLog(`「${it.name}」を${it.soldout ? '売り切れ' : '販売中'}にしました`);
        break;
      case 'up':
      case 'down': {
        const j = b.dataset.act === 'up' ? i - 1 : i + 1;
        [arr[i], arr[j]] = [arr[j], arr[i]];
        addLog(`「${it.name}」の並び順を変えました`);
        renderItems();
        $(`[data-act="${b.dataset.act}"][data-i="${j}"]`)?.focus();
        return;
      }
      case 'edit':
        openEditor(i);
        return;
    }
    renderItems();
    $(`[data-act="${b.dataset.act}"][data-i="${i}"]`)?.focus();
  }

  /* ---------- 編集ドロワー ---------- */
  const drawer = $('[data-drawer]');
  const form = $('[data-edit-form]');
  function openEditor(i) {
    const isNew = i == null;
    const it = isNew ? blankItem() : list()[i];
    editing = { seg, index: i, item: it };
    photoURL = null;
    $('#d-title').textContent = isNew ? `${SEG_LABEL[seg]}を追加` : '商品を編集';
    form.name.value = it.name || '';
    form.desc.value = it.desc || it.content || '';
    form.public.checked = it.public !== false;
    form.soldout.checked = !!it.soldout;
    $('[data-soldout-row]').hidden = seg !== 'cafe';
    $('[data-delete]').hidden = isNew;
    renderPhoto(imgSrc(it.img));
    const pf = $('[data-price-fields]');
    if (it.prices) {
      pf.innerHTML = `<fieldset class="fld"><legend>号数ごとの価格（空欄はその号数なし）</legend><div class="prices">${Object.keys(it.prices).sort((a, b) => a - b).map((g) => `<label class="fld"><span>${g}号</span><input inputmode="numeric" pattern="[0-9]*" name="p-${g}" value="${it.prices[g] ?? ''}"></label>`).join('')}</div></fieldset>`;
    } else if ('price' in it || isNew) {
      pf.innerHTML = `<label class="fld"><span>価格（円）・空欄なら「確認中」と表示</span><input inputmode="numeric" pattern="[0-9]*" name="price" value="${it.price ?? ''}"></label>`;
    } else {
      pf.innerHTML = `<label class="fld"><span>販売期間</span><input name="period" value="${esc(it.period || '')}"></label>`;
    }
    drawer.showModal();
    form.name.focus();
  }
  function blankItem() {
    const base = { id: 'new-' + Date.now().toString(36), name: '', desc: '', img: null, public: false };
    if (seg === 'cakes' || seg === 'custom') base.prices = { 4: null, 5: null, 6: null };
    else if (seg === 'seasonal') base.period = '';
    else base.price = null;
    if (seg === 'cafe') base.soldout = false;
    return base;
  }
  function renderPhoto(src) {
    $('[data-photo-preview]').innerHTML = src ? `<img src="${src}" alt="選択中の写真">` : '写真なし';
  }
  $('[data-photo]').addEventListener('change', (e) => {
    const f = e.target.files[0];
    if (!f) return;
    if (photoURL) URL.revokeObjectURL(photoURL);
    photoURL = URL.createObjectURL(f);
    renderPhoto(photoURL);
  });
  const num = (v) => (v === '' || v == null ? null : Math.max(0, parseInt(String(v).replace(/[^0-9]/g, ''), 10) || 0));
  form.addEventListener('submit', (e) => {
    if (e.submitter?.value !== 'save') return;
    if (!form.name.value.trim()) { e.preventDefault(); form.name.reportValidity(); return; }
    const it = editing.item;
    it.name = form.name.value.trim();
    if ('content' in it) it.content = form.desc.value; else it.desc = form.desc.value;
    it.public = form.public.checked;
    if (seg === 'cafe') it.soldout = form.soldout.checked;
    if (it.prices) Object.keys(it.prices).forEach((g) => (it.prices[g] = num(form['p-' + g].value)));
    else if (form.price) it.price = num(form.price.value);
    else if (form.period) it.period = form.period.value;
    if (photoURL) it.img = photoURL;
    if (editing.index == null) { list().push(it); addLog(`「${it.name}」を追加しました（${SEG_LABEL[seg]}）`); }
    else addLog(`「${it.name}」を編集しました`);
    renderItems();
    toast('このブラウザに保存しました（サイトにはまだ反映されていません）');
  });
  $('[data-close]').addEventListener('click', () => drawer.close());
  $('[data-delete]').addEventListener('click', async () => {
    const it = editing.item;
    if (!(await confirmDlg(`「${it.name}」を削除しますか？`))) return;
    list().splice(editing.index, 1);
    addLog(`「${it.name}」を削除しました`);
    drawer.close();
    renderItems();
  });
  function confirmDlg(text) {
    const d = $('[data-confirm]');
    $('[data-confirm-text]').textContent = text;
    d.returnValue = '';
    d.showModal();
    return new Promise((res) => d.addEventListener('close', () => res(d.returnValue === 'yes'), { once: true }));
  }

  /* ---------- お知らせ ---------- */
  function renderNews() {
    $('[data-news]').innerHTML = state.shop.news.map((n, i) => `<li><time>${esc(n.date)}</time><span>${n.draft ? '<span class="badge">下書き</span> ' : ''}${esc(n.title)}</span><button type="button" class="btn btn--sm btn--danger" data-news-del="${i}">削除</button></li>`).join('');
  }
  $('[data-news-form]').addEventListener('submit', (e) => {
    e.preventDefault();
    const f = e.target;
    state.shop.news.unshift({ date: f.date.value, title: f.title.value.trim(), tag: f.tag.value, body: f.body.value, draft: true });
    addLog(`お知らせ「${f.title.value.trim()}」を下書きに追加しました`);
    f.reset();
    f.date.valueAsDate = new Date();
    renderNews();
    toast('下書きに追加しました');
  });
  $('[data-news]').addEventListener('click', async (e) => {
    const b = e.target.closest('[data-news-del]');
    if (!b) return;
    const n = state.shop.news[+b.dataset.newsDel];
    if (!(await confirmDlg(`お知らせ「${n.title}」を削除しますか？`))) return;
    state.shop.news.splice(+b.dataset.newsDel, 1);
    addLog(`お知らせ「${n.title}」を削除しました`);
    renderNews();
  });

  /* ---------- 営業日 ---------- */
  const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  function isClosed(d) {
    const s = state.shop, k = ymd(d);
    if ((s.special_open || []).includes(k)) return false;
    if ((s.special_closed || []).includes(k)) return true;
    if ((s.holidays || []).includes(k)) return false; // 祝日は営業
    return (s.closed_weekdays || []).includes(d.getDay());
  }
  function renderDays() {
    const s = state.shop, f = $('[data-hours-form]');
    f.open.value = s.hours.open; f.close.value = s.hours.close; f.cafe_close.value = s.hours.cafe_close;
    $('[data-wd]').innerHTML = WD.map((w, i) => `<label><input type="checkbox" value="${i}" ${s.closed_weekdays.includes(i) ? 'checked' : ''}>${w}</label>`).join('');
    const sp = [...(s.special_closed || []).map((d) => [d, '臨時休業', 'special_closed']), ...(s.special_open || []).map((d) => [d, '特別営業', 'special_open'])].sort();
    $('[data-sp-list]').innerHTML = sp.length ? sp.map(([d, l, k]) => `<li><span>${d}　${l}</span><button type="button" class="btn btn--sm btn--danger" data-sp-del="${k}|${d}">取り消す</button></li>`).join('') : '<li>登録はありません</li>';
    renderMiniCal();
  }
  function renderMiniCal() {
    const now = new Date(), y = now.getFullYear(), m = now.getMonth();
    const first = new Date(y, m, 1).getDay(), days = new Date(y, m + 1, 0).getDate();
    let html = `<p><b>${y}年${m + 1}月</b>　<span class="badge" style="background:#F3D9D3">休み</span> <span class="badge" style="background:#D8EEDF">特別営業</span></p><table><tr>${WD.map((w) => `<th>${w}</th>`).join('')}</tr><tr>`;
    for (let i = 0; i < first; i++) html += '<td></td>';
    for (let d = 1; d <= days; d++) {
      const dt = new Date(y, m, d), k = ymd(dt);
      const cls = (state.shop.special_open || []).includes(k) ? 'sp' : isClosed(dt) ? 'off' : '';
      html += `<td class="${cls}"><span>${d}</span></td>`;
      if ((first + d) % 7 === 0) html += '</tr><tr>';
    }
    $('[data-mini-cal]').innerHTML = html + '</tr></table>';
  }
  $('[data-hours-form]').addEventListener('change', (e) => {
    const s = state.shop, f = e.currentTarget;
    if (e.target.closest('[data-wd]')) {
      s.closed_weekdays = $$('[data-wd] input:checked').map((i) => +i.value);
      addLog(`定休日を「${s.closed_weekdays.map((i) => WD[i]).join('・') || 'なし'}」にしました`);
      renderMiniCal();
    } else {
      s.hours = { open: f.open.value, close: f.close.value, cafe_close: f.cafe_close.value };
      addLog(`営業時間を ${s.hours.open}〜${s.hours.close}（カフェ ${s.hours.cafe_close} まで）にしました`);
    }
    renderHome();
  });
  $('[data-sp-add]').addEventListener('click', () => {
    const d = $('[data-sp-date]').value, k = $('[data-sp-kind]').value;
    if (!d) { $('[data-sp-date]').focus(); toast('日付を選んでください'); return; }
    const s = state.shop;
    s[k] = [...new Set([...(s[k] || []), d])];
    const other = k === 'special_open' ? 'special_closed' : 'special_open';
    s[other] = (s[other] || []).filter((x) => x !== d);
    addLog(`${d} を${k === 'special_open' ? '特別営業' : '臨時休業'}にしました`);
    renderDays();
    renderHome();
  });
  $('[data-sp-list]').addEventListener('click', (e) => {
    const b = e.target.closest('[data-sp-del]');
    if (!b) return;
    const [k, d] = b.dataset.spDel.split('|');
    state.shop[k] = state.shop[k].filter((x) => x !== d);
    addLog(`${d} の登録を取り消しました`);
    renderDays();
    renderHome();
  });

  /* ---------- 公開 ---------- */
  function renderChanges() {
    $('[data-changes]').innerHTML = state.log.map((l) => `<li><time>${new Date(l.at).toLocaleString('ja-JP', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })}</time><span>${esc(l.text)}</span></li>`).join('');
    $('[data-publish-msg]').textContent = '';
  }
  $('[data-publish]').addEventListener('click', () => {
    $('[data-publish-msg]').textContent = 'このモックアップには公開の仕組みがないため、公開していません。変更はこのブラウザの中だけに保存されています。本番の管理画面では、ここからサイトに反映される予定です。';
  });
  $('[data-export]').addEventListener('click', () => {
    const blob = new Blob([JSON.stringify({ shop: state.shop, products: state.products }, null, 2)], { type: 'application/json' });
    const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: 'loop-data-export.json' });
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  });
  $('[data-reset]').addEventListener('click', async () => {
    const d = $('[data-confirm]');
    $('[data-confirm-text]').textContent = 'このブラウザに保存した変更をすべて消して、最初の状態に戻しますか？';
    d.querySelector('[value="yes"]').textContent = '戻す';
    d.returnValue = '';
    d.showModal();
    d.addEventListener('close', () => {
      d.querySelector('[value="yes"]').textContent = '削除する';
      if (d.returnValue !== 'yes') return;
      localStorage.removeItem(KEY);
      location.reload();
    }, { once: true });
  });

  /* ---------- 初期化 ---------- */
  document.addEventListener('click', (e) => {
    const t = e.target.closest('[data-tab]');
    if (t) go(t.dataset.tab);
    const q = e.target.closest('[data-go]');
    if (q) { if (q.dataset.goFilter) { seg = q.dataset.goFilter; renderItems(); } go(q.dataset.go); if (q.dataset.go === 'days') setTimeout(() => $('[data-sp-date]').focus(), 50); }
    const s = e.target.closest('[data-seg]');
    if (s) { seg = s.dataset.seg; renderItems(); }
  });
  $('[data-items]').addEventListener('click', onItemAct);
  $('[data-add-item]').addEventListener('click', () => openEditor(null));

  load().then(() => {
    $('#main').tabIndex = -1;
    $('[data-news-form]').date.valueAsDate = new Date();
    renderHome(); renderLogs(); renderItems(); renderNews(); renderDays();
  }).catch(() => {
    $('#main').innerHTML = '<div class="card"><h1>データを読み込めませんでした</h1><p>このページはWebサーバー経由で開いてください（ファイルを直接開くと読み込めません）。</p></div>';
  });
})();
