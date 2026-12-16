/* patisserie LOOP — 共通スクリプト
   ・営業時間などの共通情報は SHOP に1か所でまとめる（CMS 導入までの暫定）
   ・JavaScript が動かなくても全ての情報は HTML に書いてある（ここは補助） */

const SHOP = {
  open: '09:30',
  close: '19:00',
  cafeClose: '18:00',
  closedDays: [1, 2], // 0=日 1=月 2=火 … 月曜・火曜が定休（祝日の場合は営業）
};

document.documentElement.classList.add('js');

/* ---------- メニュー開閉（スマホ） ---------- */
const menuBtn = document.querySelector('.menu-btn');
const gnav = document.getElementById('gnav');
if (menuBtn && gnav) {
  const setOpen = (open) => {
    menuBtn.setAttribute('aria-expanded', String(open));
    menuBtn.querySelector('.visually-hidden').textContent = open ? 'メニューを閉じる' : 'メニューを開く';
    gnav.classList.toggle('is-open', open);
  };
  menuBtn.addEventListener('click', () => setOpen(menuBtn.getAttribute('aria-expanded') !== 'true'));
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') setOpen(false); });
  gnav.addEventListener('click', (e) => { if (e.target.closest('a')) setOpen(false); });
}

/* ---------- 今日の営業状況（トップ） ---------- */
const today = document.querySelector('[data-today]');
if (today) {
  const now = new Date();
  const hm = now.getHours() * 60 + now.getMinutes();
  const toMin = (t) => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };
  const label = today.querySelector('[data-today-label]');
  let state, text;
  if (SHOP.closedDays.includes(now.getDay())) {
    state = 'closed'; text = '本日は定休日です（祝日の場合は営業）';
  } else if (hm < toMin(SHOP.open)) {
    state = 'before'; text = `本日は ${SHOP.open} から営業します`;
  } else if (hm < toMin(SHOP.close)) {
    state = 'open'; text = `ただいま営業中（${SHOP.close}まで）`;
  } else {
    state = 'closed'; text = '本日の営業は終了しました';
  }
  today.dataset.state = state;
  if (label) label.textContent = text;
}

/* ---------- 制作事例の絞り込み ---------- */
document.querySelectorAll('[data-filter-group]').forEach((group) => {
  const list = document.getElementById(group.dataset.filterGroup);
  const buttons = group.querySelectorAll('button[data-filter]');
  const status = document.querySelector(`[data-filter-status="${group.dataset.filterGroup}"]`);
  buttons.forEach((btn) => btn.addEventListener('click', () => {
    const key = btn.dataset.filter;
    buttons.forEach((b) => b.setAttribute('aria-pressed', String(b === btn)));
    let count = 0;
    list.querySelectorAll('li').forEach((li) => {
      const show = key === 'all' || li.dataset.cat === key;
      li.hidden = !show; if (show) count++;
    });
    if (status) status.textContent = `${btn.textContent.trim()}：${count}件を表示中`;
  }));
});

/* ---------- スクロール表示（ファーストビューには付けない） ---------- */
// IntersectionObserver だと、ページ内リンクで一気に移動したとき通り過ぎた要素が隠れたまま残るため、
// 「画面の下端より上にある要素はすべて表示」という判定にしている（通り過ぎた要素も必ず表示される）
let pending = [...document.querySelectorAll('[data-reveal]')];
const revealAll = () => { pending.forEach((el) => el.classList.add('is-visible')); pending = []; };
if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
  revealAll();
} else {
  let ticking = false;
  const check = () => {
    ticking = false;
    const limit = window.innerHeight * 0.92;
    pending = pending.filter((el) => {
      if (el.getBoundingClientRect().top < limit) { el.classList.add('is-visible'); return false; }
      return true;
    });
    if (!pending.length) window.removeEventListener('scroll', onScroll);
  };
  const onScroll = () => { if (!ticking) { ticking = true; requestAnimationFrame(check); } };
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', onScroll, { passive: true });
  check();
}

/* ---------- コピーライト年 ---------- */
document.querySelectorAll('[data-year]').forEach((el) => { el.textContent = new Date().getFullYear(); });
