/* find.js: 찾기 화면과 출발지 창 */
const CATS = ['한식', '분식', '중식', '일식', '양식', '패스트푸드', '베이커리', '편의점', '카페'];
const CAT_ART = { 전체: 'bapsang', 한식: 'gomtang', 분식: 'gimbap', 중식: 'jjamppong', 일식: 'plate', 양식: 'plate', 패스트푸드: 'burger', 베이커리: 'bread', 편의점: 'dosirak', 카페: 'coffee', 기타: 'plate' };
const kindOf = s => CATS.includes(s.cat) ? s.cat : '기타';
const PLACES = [{ name: DATA.campus.name, addr: DATA.campus.addr, lat: DATA.campus.lat, lon: DATA.campus.lon }, { name: '독산역 1호선', addr: '독산역', lat: 37.466069, lon: 126.889476 }];
const visible = () => DATA.stores.map(s => ({ s, d: dOf(s) })).filter(x => (!S.only || Rules.usable(x.s)) && (S.cat === '전체' || kindOf(x.s) === S.cat) && (x.d === null ? !S.only : x.d <= S.dist)).sort((a, b) => (a.d ?? 1e9) - (b.d ?? 1e9));
const control = () => `<div class="ctl">${seg('dist', [[300, '300m'], [500, '500m'], [1000, '1km']], S.dist)}<button class="sw" role="switch" aria-checked="${S.only}" data-act="only"><span>결제되는 곳만</span><i></i></button></div>`;
const head = () => `<header class="top"><div class="tt"><h1>식권 어디서 써?</h1><span class="tkt">${icon('ticket')}<b class="num">12,000원</b></span></div><div class="org"><button data-act="origin" aria-label="출발지 ${esc(S.origin.name)}, 바꾸기"><span class="dot">${icon('pin')}</span><span><b>${esc(S.origin.name)}</b><small>${esc(S.origin.addr)}에서 출발</small></span>${icon('down', 'dn')}</button><button class="mloc" data-act="locate" aria-label="내 위치에서 찾기">${icon('loc')}</button></div></header>`;
const vFind = () => {
  const L = visible(), cats = ['전체', ...[...CATS, '기타'].filter(c => DATA.stores.some(s => kindOf(s) === c && (!S.only || Rules.usable(s))))], onMap = S.mode === 'map' && typeof vMap === 'function';
  const fab = `<button class="fab ${onMap ? 'onmap' : ''}" data-act="mode">${icon(onMap ? 'list' : 'map')}<span>${onMap ? '목록으로' : '지도로 보기'}</span></button>`;
  if (onMap) return head() + vMap(L, cats) + fab;
  return `${head()}<main class="scr" id="scr"><div class="cats" role="group" aria-label="음식 종류">${cats.map(c => `<button class="cat" data-act="cat" data-v="${c}" aria-pressed="${S.cat === c}">${Food.thumb(CAT_ART[c])}<b>${c}</b></button>`).join('')}</div>${control()}<div class="sect"><h2>${S.only ? '식권으로 결제되는 곳' : '모든 가게'} <em class="num">${L.length}</em></h2><small>가까운 순</small></div>${L.length ? `<div class="list find-list">${L.map((x, i) => card(x, i)).join('')}</div>` : `<div class="empty">${Food.thumb('plate', 'xl')}<b>${Rules.distText(S.dist)} 안에는 없어요</b><p>거리를 넓히거나 다른 종류를 골라 보세요.</p>${S.dist < 1000 ? '<button class="btn s" data-act="dist" data-v="1000">1km까지 보기</button>' : '<button class="btn s" data-act="cat" data-v="전체">전체 종류 보기</button>'}</div>`}</main>${fab}`;
};
const vOrigin = () => `<div class="shade" data-act="shut"></div><div class="pop" role="dialog" aria-label="출발지 고르기"><i class="grab"></i><h2>어디서 출발해요?</h2><button class="btn blue" data-act="locate">${icon('loc')}내 위치로 찾기</button><p class="hint c">누를 때만 확인하고, 위치는 저장하지 않아요.</p><div class="rows">${PLACES.map((p, i) => `<button class="row" data-act="place" data-v="${i}"><span class="pp">${icon('pin')}</span><span><b>${esc(p.name)}</b><small>${esc(p.addr)}</small></span></button>`).join('')}</div></div>`;
ACT.tab = v => { if (v === 'report' && typeof newReport === 'function' && (!S.rep || S.rep.step === 4 || S.rep.known)) S.rep = newReport(); S.tab = v; S.open = false; S.mode = 'list'; render(); };
ACT.cat = v => { S.cat = v; S.pin = null; render(); };
ACT.dist = v => { S.dist = Number(v); render(); };
ACT.only = () => { S.only = !S.only; S.cat = '전체'; render(); };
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
