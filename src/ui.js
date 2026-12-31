// ui.js — 화면 헬퍼, 상태, 이벤트 골격
const $ = (s) => document.querySelector(s);
const $$ = (s) => Array.from(document.querySelectorAll(s));
const esc = (x) => String(x ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

const S = {
  view: 'web',
  tab: 'find',
  mode: 'list',
  cat: '전체',
  dist: 500,
  only: true,
  origin: {
    name: DATA.campus.name,
    addr: DATA.campus.addr,
    lat: DATA.campus.lat,
    lon: DATA.campus.lon,
  },
  sel: null,
  open: false,
  modal: false,
  log: [],
  rep: null,
  pin: null,
  q: '', // 찾기 화면의 검색어
  more: false, menus: '', // menus: 메뉴를 모두 펼친 가게
  show: '' // 고른 결제 상태(ok, check, no). 지도 위 단추로 고른다,
};

const ICON = {
  pin: '<path d="M12 21s7-6.200 7-11.500A7 7 0 0 0 5 9.500C5 14.800 12 21 12 21z"/><circle cx="12" cy="9.700" r="2.500"/>',
  back: '<path d="M15 5l-7 7 7 7"/>',
  close: '<path d="M6.500 6.500l11 11M17.500 6.500l-11 11"/>',
  plus: '<path d="M12 5.500v13M5.500 12h13"/>',
  minus: '<path d="M5.500 12h13"/>',
  down: '<path d="M7 10l5 5 5-5"/>',
  next: '<path d="M9.500 6l6 6-6 6"/>',
  loc: '<circle cx="12" cy="12" r="6.500"/><circle cx="12" cy="12" r="2.200" fill="currentColor" stroke="none"/><path d="M12 2.500v3M12 18.500v3M2.500 12h3M18.500 12h3"/>',
  map: '<path d="M9 5L4 7v12l5-2 6 2 5-2V5l-5 2z"/><path d="M9 5v12M15 7v12"/>',
  list: '<path d="M8.500 6.500H20M8.500 12H20M8.500 17.500H20M4.200 6.500h.1M4.200 12h.1M4.200 17.500h.1"/>',
  walk: '<circle cx="13" cy="4.500" r="1.700"/><path d="M9.500 21l2.300-6.200-2.600-2.600 1.300-4.700 3 1.500 1.500 2.500 2.500 1M14 21l-1.500-5"/><path d="M10.500 7.500L8 9.500l-.5 3"/>',
  clock: '<circle cx="12" cy="12" r="8"/><path d="M12 7.500V12l3 2"/>',
  search: '<circle cx="11" cy="11" r="6"/><path d="M15.500 15.500L20 20"/>',
  send: '<path d="M12 19V6M6.500 11L12 5.500l5.500 5.500"/>',
  ok: '<path d="M5 12.500l4.700 4.700L19.500 7"/>',
  one: '<path d="M5 12.500l4.700 4.700L19.500 7"/>',
  check: '<path d="M8.300 8.800a3.900 3.900 0 1 1 5.600 3.500c-1.300.7-1.900 1.300-1.900 2.700M12 18.800v.1"/>',
  no: '<path d="M7 7l10 10M17 7L7 17"/>',
  shop: '<path d="M4.500 10v9.500h15V10M3 9.500L5 4.500h14l2 5a2.600 2.600 0 0 1-4.500 1 3 3 0 0 1-4.500 0 3 3 0 0 1-4.500 0 2.600 2.600 0 0 1-4.500-1z"/><path d="M9.500 19.500V15h5v4.500"/>',
  way: '<path d="M5 20l3.500-15M19 20L15.500 5M12 5v2.500M12 11v2.500M12 17v3"/>',
  whole: '<path d="M4 9V4.500h4.500M15.500 4.500H20V9M20 15v4.500h-4.500M8.500 19.500H4V15"/>',
  ticket: '<path d="M4 7h16v3.200a1.900 1.900 0 0 0 0 3.600V17H4v-3.200a1.900 1.900 0 0 0 0-3.600z"/><path d="M14 7.500v1.300M14 11.300v1.400M14 15.200v1.300"/>',
  bowl: '<path d="M3.5 11.5h17a8.5 8.5 0 0 1-5.5 8H9a8.5 8.5 0 0 1-5.5-8z"/><path d="M9 8c-1.3-1.3 1.3-2.4 0-4M14.5 8c-1.3-1.3 1.3-2.4 0-4"/>',
  report: '<path d="M4 5.5h16v11H11l-4.5 3.7v-3.7H4z"/><path d="M8.5 11l2.3 2.2 4.5-4.4"/>',
};

const icon = (n, c = '') => `<svg class="i ${c}" viewBox="0 0 24 24" aria-hidden="true">${ICON[n] || ''}</svg>`;

const chip = (status) => `<span class="st ${status}">${icon(status)}${Rules.LABEL[status]}</span>`;

const seg = (act, items, now) => {
  const n = items.length;
  const idx = items.findIndex(([v]) => v === now);
  const style = `--c:${n};--i:${idx >= 0 ? idx : 0}`;
  const buttons = items.map(([v, label]) =>
    `<button data-act="${act}" data-v="${v}" aria-pressed="${v === now}">${label}</button>`
  ).join('');
  return `<div class="seg" role="group" style="${style}">${buttons}</div>`;
};

/* dish가 있으면 가게보다 메뉴를 앞에 보여 준다 */
const card = ({ s, d, rank, why, dish, want }, n = 0, act = 'open') => {
  const [name, sub, price, some] = dish ? [dish.name, s.name, dish.price ? Rules.won(dish.price) : '가격 미확인', dish.price] : [s.name, Rules.menuText(s, want), Rules.priceText(s), Rules.priceOf(s)];
  const on = act === 'pin' ? S.pin === s.id : S.open && S.sel === s.id;
  return `<button class="card ${s.status}" data-act="${act}" data-v="${s.id}" style="--n:${n}" ${on ? 'aria-current="true"' : ''}>${Food.thumb(dish ? Food.pick(dish.name, s.cat) : Food.of(s)).replace('</span>', rank ? `<i class="rk">${rank}</i></span>` : '</span>')}<span class="bd"><span class="a"><b>${esc(name)}</b><i class="num">${d === null ? '위치 확인 중' : Rules.distText(d)}</i></span><span class="b"><span>${esc(sub)}</span><b class="num ${some ? '' : 'none'}">${price}</b></span><span class="c">${chip(s.status)}<small>${esc(Rules.when(s))}${!dish && s.menus && s.menus.length > 3 ? `, 메뉴 ${s.menus.length}개` : ''}</small></span></span>${why && !dish ? `<span class="why">${esc(why)}</span>` : ''}</button>`;
};

const row = (s, d) => `<button class="row" data-act="open" data-v="${s.id}">${Food.thumb(Food.of(s), 's')}<span><b>${esc(s.name)}</b><small>${esc(s.addr || '위치를 아직 몰라요')}</small></span>${d === null || d === undefined ? '' : `<i class="num">${Rules.distText(d)}</i>`}</button>`;

/* 아는 가게, 없으면 1.5km 안 음식점에서 찾는다 */
const storeById = (id) => DATA.stores.find(s => s.id === id) || Places.by(id);

const dOf = s => s.lat ? Rules.meters(s, S.origin) : null;

let toastTimer = null;
const toast = (msg) => {
  const el = $('.toast');
  if (!el) return;
  el.textContent = msg;
  el.classList.add('on');
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('on'), 2800);
};

const ACT = {};
const FORM = {};
const INPUT = {};
