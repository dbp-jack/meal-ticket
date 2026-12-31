/* wide.js: 휴대폰 지도, 제보 위치 지도, 웹의 넓은 지도와 그 위의 안내 */
const maps = {};
const mount = (sel, key, opt) => {
  const h = $(sel); if (!h) return null;
  if (!maps[key]) { const box = document.createElement('div'); box.className = 'mh'; h.replaceChildren(box); maps[key] = Object.assign(new TicketMap(box, opt), { host: box }); }
  if (maps[key].host.parentNode !== h) h.replaceChildren(maps[key].host);
  return maps[key];
};
const pinOf = (s, more = {}) => ({ id: s.id, name: s.name, lat: s.lat, lon: s.lon, status: s.status, art: Food.of(s), label: Rules.LABEL[s.status], price: Rules.priceOf(s) ? Rules.priceText(s) : '', ...more });
const spotsIn = () => [...visible(), ...(S.q ? Found.get().more.slice(0, 10) : [])].filter(x => x.s.lat);
const seenKey = {};
const moved = (name, ...key) => { const k = JSON.stringify(key), was = seenKey[name]; seenKey[name] = k; return was !== k; };

/* 휴대폰 '지도로 보기' */
function vMap(L, cats) {
  const none = S.dist < 1000 ? '<button class="btn s" data-act="dist" data-v="1000">1km까지 보기</button>' : '<button class="btn s" data-act="cat" data-v="전체">전체 보기</button>';
  return `<main class="mapm"><div class="pm" id="pmap"></div>${S.q || S.show ? '' : `<div class="fl">${control()}</div>`}<div class="mcats" ${S.q || S.show ? 'hidden' : ''} role="group" aria-label="음식 종류">${cats.map(c => `<button data-act="cat" data-v="${c}" aria-pressed="${S.cat === c}">${Food.thumb(CAT_ART[c])}${c}</button>`).join('')}</div><div class="zm"><span><button data-act="mzin" aria-label="확대">${icon('plus')}</button><button data-act="mzout" aria-label="축소">${icon('minus')}</button><button data-act="mzhome" aria-label="전체 보기">${icon('whole')}</button></span></div>${L.length ? `<div class="rail" id="rail">${L.map((x, i) => card(x, i, 'pin')).join('')}</div>` : `<div class="nomap"><span><b>${S.q ? '찾는 가게가 없어요' : Rules.distText(S.dist) + ' 안에는 없어요'}</b><small>${S.q ? '다른 이름이나 메뉴로 찾아보세요.' : S.dist < 1000 ? '거리를 넓히면 더 찾아볼 수 있어요.' : '다른 종류를 골라 보세요.'}</small></span>${S.q ? '' : none}</div>`}</main>`;
}
const phoneFit = m => { const L = spotsIn().map(x => x.s), low = m.el.clientHeight < 460; m.fit(L.length || S.q || S.show ? [S.origin, ...L] : [{ ...S.origin, rad: S.dist }], { l: 44, r: 74, t: low ? 124 : 150, b: low ? 138 : 160 }, 1.8); };
const callOf = r => {
  if (!r.pos || r.step !== 2) return null;
  const [t, p, b] = r.move ? [r.pos.moved ? '여기로 할까요?' : '지도를 눌러 핀을 옮겨 주세요', r.pick.name, r.pos.moved ? '<button class="btn s" data-act="here">이 위치로 할게요</button>' : ''] : [`${r.pick.name}, 여기 맞나요?`, r.pick.addr, '<button class="btn s sub" data-act="notspot">위치가 달라요</button><button class="btn s" data-act="yes">네, 여기예요</button>'];
  return { lat: r.pos.lat, lon: r.pos.lon, html: `<div class="cb"><b>${esc(t)}</b><small>${esc(p || '')}</small>${b ? `<div class="two">${b}</div>` : ''}</div>` };
};
const spotMap = (m, web) => { const r = S.rep; m.set({ origin: S.origin, mark: r.pos ? { ...r.pos, art: Food.of(r.pick) } : null, call: web ? callOf(r) : null }); m.el.classList.toggle('aim', r.move); };

/* 화면을 그린 뒤마다 지도를 맞춘다 */
function afterRender() {
  const s = storeById(S.sel);
  if (S.tab === 'find' && S.mode === 'map') { const m = mount('#pmap', 'phone', { act: 'pin' }); m.set({ pins: spotsIn().map(x => pinOf(x.s)), sel: S.pin, origin: S.origin, circle: S.q || S.show ? 0 : S.dist, group: true }); if (moved('phone', S.q, S.show, S.dist, S.cat, S.only, S.origin.lat, S.view)) phoneFit(m); }
  else seenKey.phone = '';
  if (S.tab === 'report' && S.rep && S.rep.step === 2) { const r = S.rep, m = mount('#rmap', 'spot', { tap: repSpot }); spotMap(m, false); if (moved('spot', r.pick.id, r.step)) m.fit([r.pos || DATA.campus], { l: 30, r: 30, t: 70, b: 20 }, r.pos ? 1.6 : 0.8, true); }
  else seenKey.spot = '';
  if (S.open && s && s.lat && !isWeb()) { const m = mount('#mini', 'mini', { still: true }); if (m) { m.set({ pins: [pinOf(s, { price: '' })], sel: s.id, origin: S.origin, route: s.id }); m.fit([s, S.origin], { l: 70, r: 70, t: 64, b: 40 }, 1.5, true); } }
  drawWide(s);
}

function drawWide(s) {
  if (!isWeb()) return;
  const W = $('#wide'), sd = $('#side'), side = S.open && !!s, m = maps.big || (maps.big = new TicketMap($('#wmap'), { tap: repSpot }));
  const left = $('.dev').getBoundingClientRect().right - W.getBoundingClientRect().left + 24 + (side ? sd.offsetWidth + 16 : 0), room = W.clientWidth - left;
  W.style.setProperty('--left', left + 'px');
  const t = S.log[S.log.length - 1], res = S.tab === 'reco' && t && t.res ? t.res : null, rep = S.tab === 'report' ? S.rep : null;
  put($('#hud'), hud(side, room, res, rep));
  if (rep && (rep.step === 2 || rep.step === 3) && !side) { spotMap(m, true); if (moved('big', 'rep', rep.pick.id, rep.step, W.clientWidth)) m.fit([rep.pos || DATA.campus], { l: left, r: 40, t: 200, b: 40 }, rep.pos ? 1.5 : 0.8); return; }
  m.el.classList.remove('aim');
  let pins, circle = 0, from = S.origin;
  if (res) { // 고른 곳에는 차례를 적고, 결제를 모르거나 뺀 곳은 흐리게 둔다
    const first = (res.page || 0) * 3, spot = (L, more) => (L || []).filter(x => x.s.lat).map((x, i) => pinOf(x.s, more(i))), dim = () => ({ dim: true });
    pins = [...spot(res.items || res.top, i => ({ rank: first + i + 1 })), ...spot(res.instead || res.far, () => ({})), ...spot(res.maybe, dim), ...spot(res.left, dim)].filter((p, i, L) => L.findIndex(x => x.id === p.id) === i);
    circle = res.q ? res.q.dist : 0; from = res.start || S.origin;
  }
  else if (rep) pins = DATA.stores.filter(x => x.lat).map(x => pinOf(x));
  else { pins = spotsIn().map(x => pinOf(x.s)); circle = S.q || S.show ? 0 : S.dist; }
  if (side && s.lat && !pins.some(p => p.id === s.id)) pins.push(pinOf(s));
  m.set({ pins, sel: side ? s.id : null, origin: from, circle, route: side && s.lat ? s.id : null, group: S.tab === 'find' });
  if (!moved('big', S.tab, S.q, S.show, S.q && pins.length, circle, side && s.id, from.lat, res && t.id, W.clientWidth)) return;
  const strip = $('.strip'), how = $('.how');
  if (side && s.lat) m.fit([from, s], { l: left + 40, r: 90, t: 130, b: 90 }, 1.5);
  else m.fit((res || S.q || S.show) && !circle ? [from, ...pins] : [{ ...from, rad: circle || 420 }], { l: left, r: how ? 330 : 80, t: (res || S.q || S.show) && !circle ? 170 : 84, b: strip ? strip.offsetHeight + 34 : 40 }, 1.4);
}

const KINDS = [['ok', '결제 가능'], ['check', '확인 필요'], ['no', '결제 불가']];
const countOf = k => DATA.stores.filter(s => inState(s, k)).length;
const light = s => /카페|편의점|베이커리/.test(s.cat) ? 1 : 0;
const menuCards = () => spotsIn().filter(x => Rules.usable(x.s)).sort((a, b) => light(a.s) - light(b.s) || a.d - b.d).flatMap(x => x.s.menus.filter(m => !(m.price > DATA.ticket) && !/오늘/.test(m.name)).slice(0, light(x.s) ? 1 : 2).map(m => ({ ...x, m }))).slice(0, 14);
function hud(side, room, res, rep) {
  const legend = room < 440 ? '' : `<div class="lg" role="group" aria-label="결제 상태">${KINDS.map(([k, a]) => `<button data-act="state" data-v="${k}" class="${k} ${!res && !rep && (S.show ? k !== S.show : k !== 'ok' && S.only) ? 'off' : ''}" aria-pressed="${!res && !rep && S.show === k}" title="${S.show === k ? '모든 가게 보기' : STATE[k] + ' 모두 보기'}"><i></i>${a}<b class="num">${countOf(k)}</b></button>`).join('')}</div>`;
  const zoom = `<div class="zm"><button data-act="locate" class="${S.origin.me ? 'on' : ''}" aria-label="내 위치에서 찾기">${icon('loc')}</button><span><button data-act="zin" aria-label="확대">${icon('plus')}</button><button data-act="zout" aria-label="축소">${icon('minus')}</button><button data-act="zhome" aria-label="전체 보기">${icon('whole')}</button></span></div>`;
  if (rep) return legend + zoom + (rep.step === 2 && rep.move && !rep.pos && !side ? `<div class="aimtip">${icon('pin')}지도를 눌러 가게 위치를 찍어 주세요</div>` : '');
  if (res && !side) return legend + zoom + (room < 620 || !res.steps ? '' : `<div class="how"><h3>이렇게 골랐어요</h3><ol>${res.steps.map(x => `<li><span>${esc(x.k)}</span><i style="--w:${Math.max(4, x.n / res.steps[0].n * 100)}%"></i><b class="num">${x.n}곳</b></li>`).join('')}</ol>${res.left.length ? `<h4>가깝지만 뺀 곳</h4>${res.left.slice(0, 4).map(({ s }) => `<button data-act="open" data-v="${s.id}"><span>${esc(s.name)}</span><em class="${s.status}">${s.status === 'no' ? '결제 불가' : '확인 필요'}</em></button>`).join('')}` : ''}</div>`);
  const M = side || S.q || S.show ? [] : menuCards();
  return legend + zoom + (M.length ? `<div class="strip"><h3>${esc(S.origin.name)} ${Rules.distText(S.dist)} 안에서 식권으로 먹을 수 있는 메뉴</h3><div class="mr">${M.map(({ s, d, m }) => `<button data-act="open" data-v="${s.id}">${Food.thumb(Food.pick(m.name, s.cat))}<span><b>${esc(m.name)}</b><i class="num ${m.price ? '' : 'none'}">${m.price ? Rules.won(m.price) : '가격 미확인'}</i><small>${esc(s.name)}, ${d}m</small></span></button>`).join('')}</div></div>` : '');
}

/* 지도 단추 */
const middle = () => { const W = $('#wide'), l = parseFloat(W.style.getPropertyValue('--left')) || 0; return [(l + W.clientWidth) / 2, W.clientHeight / 2]; };
const phoneZoom = f => { const m = maps.phone, { t = 0, b = 0 } = m.pad || {}; m.zoom(f, m.el.clientWidth / 2, (t + m.el.clientHeight - b) / 2, 260); };
ACT.zin = () => maps.big.zoom(1.5, ...middle(), 260);
ACT.zout = () => maps.big.zoom(1 / 1.5, ...middle(), 260);
ACT.zhome = () => { S.open = false; seenKey.big = ''; render(); };
ACT.mzin = () => phoneZoom(1.6);
ACT.mzout = () => phoneZoom(1 / 1.6);
ACT.mzhome = () => { S.pin = null; seenKey.phone = ''; render(); };
ACT.pin = v => { if (S.pin === v) { ACT.open(v); return; } S.pin = v; render(); const c = $(`#rail [data-v="${v}"]`); if (c) c.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' }); };
