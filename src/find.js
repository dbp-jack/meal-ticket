/* find.js: 찾기 화면과 출발지 창 */
const CATS = ['한식', '분식', '중식', '일식', '양식', '패스트푸드', '베이커리', '편의점', '카페'];
const CAT_ART = { 전체: 'bapsang', 한식: 'gomtang', 분식: 'gimbap', 중식: 'jjamppong', 일식: 'plate', 양식: 'plate', 패스트푸드: 'burger', 베이커리: 'bread', 편의점: 'dosirak', 카페: 'coffee', 기타: 'plate' };
const kindOf = s => CATS.includes(s.cat) ? s.cat : '기타';
const PLACES = [{ name: DATA.campus.name, addr: DATA.campus.addr, lat: DATA.campus.lat, lon: DATA.campus.lon }, { name: '독산역 1호선', addr: '독산역', lat: 37.466069, lon: 126.889476 }];
/* 검색: 거리와 종류에 상관없이 아는 가게와 1.5km 안 음식점을 이름, 메뉴, 종류로 찾는다 */
const Found = {
  key: '', got: null,
  get() {
    const k = JSON.stringify([S.q, S.origin.lat, S.origin.lon, Share.rev, Share.words, Places.list.length]);
    if (k !== this.key) { const at = L => L.map(s => ({ s, d: dOf(s) })), r = Ask.search(Places.all(), S.q); this.key = k; this.got = { known: at(r.known), more: at(r.more) }; }
    return this.got;
  },
};
/* 위치를 아직 모르는 가게도 빼지 않고 맨 뒤에 보여 준다 */
const STATE = { ok: '식권으로 결제되는 곳', check: '확인이 필요한 곳', no: '결제가 안 되는 곳' };
const inState = (s, k) => k === 'ok' ? Rules.usable(s) : s.status === k;
const visible = () => S.q ? Found.get().known : S.show ? DATA.stores.filter(s => inState(s, S.show)).map(s => ({ s, d: dOf(s) })).sort((a, b) => (a.d ?? 1e9) - (b.d ?? 1e9)) : DATA.stores.map(s => ({ s, d: dOf(s) })).filter(x => (!S.only || Rules.usable(x.s)) && (S.cat === '전체' || kindOf(x.s) === S.cat) && (x.d === null || x.d <= S.dist)).sort((a, b) => (a.d ?? 1e9) - (b.d ?? 1e9));
const control = () => `<div class="ctl">${seg('dist', [[300, '300m'], [500, '500m'], [1000, '1km']], S.dist)}<button class="sw" role="switch" aria-checked="${S.only}" data-act="only"><span>결제되는 곳만</span><i></i></button></div>`;
const head = () => `<header class="top"><div class="tt"><h1>식권 어디서 써?</h1><span class="tkt">${icon('ticket')}<b class="num">12,000원</b></span></div><div class="org"><button data-act="origin" aria-label="출발지 ${esc(S.origin.name)}, 바꾸기"><span class="dot">${icon('pin')}</span><span><b>${esc(S.origin.name)}</b><small>${esc(S.origin.addr)}에서 출발</small></span>${icon('down', 'dn')}</button><button class="mloc" data-act="locate" aria-label="내 위치에서 찾기">${icon('loc')}</button></div></header>`;
const finder = () => `<form class="find look" data-form="look" role="search">${icon('search')}<input data-in="look" value="${esc(S.q)}" placeholder="가게나 메뉴 검색" aria-label="가게나 메뉴 검색" autocomplete="off" enterkeyhint="search" maxlength="40"><button type="button" data-act="unlook" aria-label="검색어 지우기">${icon('close')}</button></form>`;
const vFound = () => {
  const { known, more } = Found.get(), n = known.length + more.length, max = S.more ? 60 : 10;
  if (!n) return `<main class="scr" id="scr"><div class="empty">${Food.thumb('plate', 'xl')}<b>찾는 가게가 없어요</b><p>캠퍼스에서 1.5km 안의 가게 이름과 메뉴에서 찾아봤어요.</p><button class="btn s" data-act="tellnew">새 가게로 알려 주기</button></div></main>`;
  return `<main class="scr" id="scr"><div class="sect"><h2>검색 결과 <em class="num">${n}</em></h2><small>1.5km 안</small></div>${known.length ? `<div class="list">${known.map((x, i) => card(x, i)).join('')}</div>` : ''}${more.length ? `<div class="sect"><h3>아직 결제 제보가 없는 곳 <em class="num">${more.length}</em></h3><small>가까운 순</small></div><p class="care">비플페이가 되는지 아직 몰라요. 주문 전에 물어보세요.</p><div class="rows">${more.slice(0, max).map(x => row(x.s, x.d)).join('')}${more.length > max && !S.more ? '<button class="more" data-act="lookmore">더 보기</button>' : ''}</div>` : ''}<i class="gap"></i></main><button class="fab" data-act="mode">${icon('map')}<span>지도로 보기</span></button>`;
};
const vFind = () => head().replace('</header>', finder() + '</header>') + findBody();
const findBody = () => {
  const L = visible(), cats = ['전체', ...[...CATS, '기타'].filter(c => DATA.stores.some(s => kindOf(s) === c && (!S.only || Rules.usable(s))))], onMap = S.mode === 'map' && typeof vMap === 'function';
  const fab = `<button class="fab ${onMap ? 'onmap' : ''}" data-act="mode">${icon(onMap ? 'list' : 'map')}<span>${onMap ? '목록으로' : '지도로 보기'}</span></button>`;
  if (onMap) return vMap(S.q ? [...L, ...Found.get().more.slice(0, 10)] : L, cats) + fab;
  if (S.q) return vFound();
  if (S.show) return `<main class="scr" id="scr"><div class="sect"><h2>${STATE[S.show]} <em class="num">${L.length}</em></h2><button class="txt" data-act="state" data-v="${S.show}">모두 보기</button></div><p class="care">${S.show === 'check' ? '비플페이가 되는지 아직 몰라요. 결제해 봤다면 가게를 눌러 알려 주세요.' : S.show === 'no' ? '비플페이가 안 된다는 제보가 있는 곳이에요.' : '거리와 상관없이 모두 보여 드려요.'}</p><div class="list">${L.map((x, i) => card(x, i)).join('')}</div><i class="gap"></i></main>${fab}`;
  return `<main class="scr" id="scr"><div class="cats" role="group" aria-label="음식 종류">${cats.map(c => `<button class="cat" data-act="cat" data-v="${c}" aria-pressed="${S.cat === c}">${Food.thumb(CAT_ART[c])}<b>${c}</b></button>`).join('')}</div>${control()}<div class="sect"><h2>${S.only ? '식권으로 결제되는 곳' : '모든 가게'} <em class="num">${L.length}</em></h2><small>가까운 순</small></div>${L.length ? `<div class="list find-list">${L.map((x, i) => card(x, i)).join('')}</div>` : `<div class="empty">${Food.thumb('plate', 'xl')}<b>${Rules.distText(S.dist)} 안에는 없어요</b><p>거리를 넓히거나 다른 종류를 골라 보세요.</p>${S.dist < 1000 ? '<button class="btn s" data-act="dist" data-v="1000">1km까지 보기</button>' : '<button class="btn s" data-act="cat" data-v="전체">전체 종류 보기</button>'}</div>`}</main>${fab}`;
};
const vOrigin = () => `<div class="shade" data-act="shut"></div><div class="pop" role="dialog" aria-label="출발지 고르기"><i class="grab"></i><h2>어디서 출발해요?</h2><button class="btn blue" data-act="locate">${icon('loc')}내 위치로 찾기</button><p class="hint c">누를 때만 확인하고, 위치는 저장하지 않아요.</p><div class="rows">${PLACES.map((p, i) => `<button class="row" data-act="place" data-v="${i}"><span class="pp">${icon('pin')}</span><span><b>${esc(p.name)}</b><small>${esc(p.addr)}</small></span></button>`).join('')}</div></div>`;
ACT.tab = v => { if (v === 'report' && typeof newReport === 'function' && (!S.rep || S.rep.step === 4 || S.rep.known)) S.rep = newReport(); Object.assign(S, { tab: v, open: false, mode: 'list', q: '', more: false, show: '' }); render(); };
ACT.state = k => { const on = S.tab === 'find' && S.show === k && !S.q; Object.assign(S, { tab: 'find', show: on ? '' : k, q: '', cat: '전체', pin: null, open: false, more: false }); render(); const m = $('#scr'); if (m) m.scrollTop = 0; };
ACT.cat = v => { S.cat = v; S.pin = null; S.q = S.show = ''; render(); };
ACT.dist = v => { S.dist = Number(v); S.q = S.show = ''; render(); };
ACT.only = () => { S.only = !S.only; S.cat = '전체'; S.q = S.show = ''; render(); };
/* 글자를 적는 동안에는 검색칸을 두고 아래만 바꾼다. 그래야 한글 입력이 끊기지 않는다 */
const redrawFind = () => {
  const pg = $('#pg'), inside = pg.querySelector('[data-form=look]'); if (S.tab !== 'find' || !inside) return;
  pg.classList.add('calm'); clearTimeout(calmTimer); calmTimer = setTimeout(() => pg.classList.remove('calm'), 900);
  pg.querySelectorAll(':scope > main, :scope > .fab').forEach(el => el.remove());
  pg.insertAdjacentHTML('beforeend', findBody()); pg.kept = null; afterRender();
};
INPUT.look = v => { S.q = v.trim(); S.show = ''; S.pin = null; S.more = false; if (S.q && !Places.raw.length) Places.load().then(redrawFind); redrawFind(); };
FORM.look = f => { const i = f.querySelector('input'); if (i) i.blur(); };
ACT.unlook = () => { S.q = ''; S.pin = null; render(); const i = $('[data-in=look]'); if (i) i.focus(); };
ACT.lookmore = () => { S.more = true; render(); };
ACT.tellnew = () => { const name = S.q; ACT.tab('report'); S.rep = { ...newReport(), manual: true, name }; render(); };
ACT.mode = () => { S.mode = S.mode === 'map' ? 'list' : 'map'; S.pin = null; render(); };
ACT.origin = () => { S.modal = true; render(); };
ACT.shut = () => { S.modal = false; render(); };
ACT.place = v => { S.origin = { ...PLACES[Number(v)] }; S.modal = false; render(); };
ACT.open = v => { S.open = !(S.open && S.sel === v && isWeb()); S.sel = v; render(); };
ACT.close = () => { S.open = false; render(); };
ACT.view = v => { S.view = v; S.open = false; render(); };
ACT.locate = (v, b, then = () => {}) => {
  const fail = () => { toast('위치를 찾지 못했어요. 위치 허용을 확인해 주세요.'); then(); };
  if (!navigator.geolocation) { fail(); return; }
  navigator.geolocation.getCurrentPosition(p => {
    const at = { lat: p.coords.latitude, lon: p.coords.longitude };
    if (Rules.meters(at, DATA.campus) > 2000) { toast('캠퍼스에서 2km 안에서만 찾을 수 있어요.'); then(); return; }
    S.origin = { name: '내 위치', addr: '지금 있는 곳', me: true, ...at }; S.modal = false; render(); then();
  }, fail, { enableHighAccuracy: true, timeout: 8000 });
};
