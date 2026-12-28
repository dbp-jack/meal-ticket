/* main.js: 화면을 그리고 누르기를 받는 곳 */
const isWeb = () => S.view === 'web' && innerWidth >= 900;
const TABS = [['find', 'pin', '찾기'], ['reco', 'bowl', '추천'], ['report', 'report', '제보']];
const WAIT = '<main class="scr" id="scr"><div class="empty"><b>준비 중이에요</b></div></main>';
const VIEW = { find: () => vFind(), reco: () => typeof vReco === 'function' ? vReco() : WAIT, report: () => typeof vReport === 'function' ? vReport() : WAIT };
/* 내용이 바뀐 곳만 다시 그린다 */
const put = (el, html) => { if (el.kept === html) return false; el.innerHTML = html; el.kept = html; return true; };
let drawn = '', calmTimer = 0;
function render() {
  const web = isWeb(), s = storeById(S.sel), key = [S.tab, S.mode, S.rep ? S.rep.step : 0].join(), same = key === drawn, old = $('#scr'), top = same && old ? old.scrollTop : 0;
  document.body.dataset.view = S.view;
  const v = $('#views'); v.style.cssText = `--c:2;--i:${S.view === 'web' ? 0 : 1}`;
  put(v, [['web', '웹'], ['mobile', '모바일']].map(([k, t]) => `<button data-act="view" data-v="${k}" aria-pressed="${S.view === k}">${t}</button>`).join(''));
  const pg = $('#pg'); pg.classList.toggle('calm', same); clearTimeout(calmTimer); calmTimer = setTimeout(() => pg.classList.remove('calm'), 900);
  if (put(pg, VIEW[S.tab]()) && top && $('#scr')) $('#scr').scrollTop = top;
  drawn = key;
  const t = $('#tabs'); t.style.setProperty('--i', TABS.findIndex(x => x[0] === S.tab));
  put(t, TABS.map(([k, i, n]) => `<button data-act="tab" data-v="${k}" ${S.tab === k ? 'aria-current="page"' : ''}>${icon(i)}<span>${n}</span></button>`).join(''));
  const m = $('#modal'); put(m, vOrigin()); m.dataset.on = S.modal; m.inert = !S.modal;
  const has = !!s && typeof vStore === 'function', sheet = $('#sheet'), onSheet = S.open && has && !web, side = $('#side'), inner = $('#side .in'), onSide = S.open && has && web;
  if (onSheet && put(sheet, vStore(s, false))) sheet.scrollTop = 0;
  sheet.dataset.on = onSheet; sheet.inert = !onSheet;
  if (onSide && put(inner, vStore(s, true))) inner.scrollTop = 0;
  side.dataset.on = onSide; side.inert = !onSide;
  if (typeof afterRender === 'function') afterRender();
}
document.addEventListener('click', e => { const b = e.target.closest('[data-act]'); if (b && !b.disabled && ACT[b.dataset.act]) ACT[b.dataset.act](b.dataset.v, b); });
document.addEventListener('submit', e => { const f = e.target.closest('[data-form]'); if (!f) return; e.preventDefault(); if (FORM[f.dataset.form]) FORM[f.dataset.form](f); });
document.addEventListener('input', e => { const i = e.target.closest('[data-in]'); if (i && INPUT[i.dataset.in]) INPUT[i.dataset.in](i.value, i); });
document.addEventListener('keydown', e => { if (e.key !== 'Escape') return; if (S.modal) ACT.shut(); else if (S.open) ACT.close(); });
addEventListener('resize', render);
const clock = () => { const n = new Date(); $('.clk').textContent = n.getHours() + ':' + String(n.getMinutes()).padStart(2, '0'); };
document.body.insertAdjacentHTML('afterbegin', Food.defs);
clock(); setInterval(clock, 10000); render(); Share.start();
