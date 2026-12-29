/* report.js: 제보 화면. 가게 고르기, 여기 맞나요, 결제 결과와 메뉴, 제보 완료 */
const newReport = () => ({ step: 1, q: '', pick: null, manual: false, name: '', addr: '', pos: null, move: false, spot: null, result: null, menu: '', price: '', sent: null, edit: null, more: false, wait: false, guess: '', cat: '전체', mine: null, was: null });
const SAID = { ok: '결제됐어요', no: '결제 안 됐어요' }, SHORT = { ok: '결제 가능', one: '가능 제보 1명', no: '결제 불가', check: '확인 필요' };
const josa = (w, a, b) => { const c = w.trim().charCodeAt(w.trim().length - 1) - 44032; return c >= 0 && c < 11172 && c % 28 ? a : b; };

const nearList = () => DATA.stores.map(s => ({ s, d: dOf(s) })).sort((a, b) => (a.d ?? 1e9) - (b.d ?? 1e9));
const prow = (s, d) => `<button class="row" data-act="pick" data-v="${s.id}">${Food.thumb(Food.of(s), 's')}<span><b>${esc(s.name)}</b><small><em class="pt ${s.status}">${SHORT[s.status]}</em>${esc(s.addr || '위치를 아직 몰라요')}</small></span>${d === null ? '' : `<i class="num">${d}m</i>`}</button>`;
/* 캠퍼스에서 1.5km 안 음식점. 결제 여부는 모르는 곳이라 추천에는 쓰지 않고 제보할 때 이름과 위치를 찾는 데만 쓴다 */
const Places = {
  list: [], asked: false,
  async load() {
    if (this.asked) return; this.asked = true;
    try { this.list = (await (await fetch('places.json')).json()).map(([name, addr, lat, lon, cat], i) => ({ id: 'p' + i, name, addr, lat, lon, cat, status: 'check', main: '', menus: [], log: [], check: '확인', place: true })); }
    catch (e) { return; } // 파일로 열었거나 받지 못하면 직접 적기로 이어진다
    const el = $('#rpbody'); if (el) el.innerHTML = pickBody();
  },
  find(k, cat) {
    const known = new Set(DATA.stores.map(s => plainName(s.name)));
    return this.list.filter(p => (cat === '전체' || p.cat === cat) && (!k || plainName(p.name).includes(k)) && !known.has(plainName(p.name))).map(s => ({ s, d: dOf(s) })).sort((a, b) => a.d - b.d);
  },
};
const inCat = x => S.rep.cat === '전체' || (x.s.cat || '기타') === S.rep.cat;
const catBar = () => `<div class="chips rc" role="group" aria-label="음식 종류">${['전체', ...CATS, '기타'].map(c => `<button data-act="repcat" data-v="${c}" aria-pressed="${S.rep.cat === c}">${c}</button>`).join('')}</div>`;
const around = (k, n) => { const L = Places.find(k, S.rep.cat); return L.length ? `<div class="sect"><h3>아직 결제 제보가 없는 곳 <em class="num">${L.length}</em></h3><small>1.5km 안, 가까운 순</small></div><p class="care">비플페이가 되는지 아직 몰라요. 주문 전에 물어보세요.</p><div class="rows">${L.slice(0, n).map(x => prow(x.s, x.d)).join('')}${L.length > n ? '<button class="more" data-act="repmore">더 보기</button>' : ''}</div>` : ''; };
const stepHead = (n, t) => `<h2><i class="n">${n}</i>${t}</h2>`;
const readDraft = () => { const q = S.rep.q.trim(); if (!q) return null; const p = Rules.readReport(q, DATA.stores), said = p.result !== 'check' || !!p.price; return { q, p, said, store: p.store, name: p.store ? p.store.name : p.name || (said ? '' : q) }; };
const plainName = t => String(t || '').replace(/[^0-9a-z가-힣]/gi, '').toLowerCase();
const hits = d => { const k = plainName(d.said ? d.name : d.q); return nearList().filter(({ s }) => (d.store && d.store.id === s.id) || (k && [s.name, ...(s.alias || [])].some(a => plainName(a).includes(k) || (plainName(a).length > 1 && k.includes(plainName(a)))))); };

/* 1. 가게 고르기 */
function pickBody() {
  const d = readDraft();
  if (d) {
    const bits = d.said ? [SAID[d.p.result], d.p.menu, d.p.price && Rules.won(d.p.price)].filter(Boolean) : [], L = hits(d).filter(inCat), more = around(plainName(d.said ? d.name : d.q), S.rep.more ? 30 : 5);
    return `${catBar()}${bits.length ? `<div class="read"><span>${icon('ok')}읽은 내용</span>${bits.map(t => `<span class="tag">${esc(t)}</span>`).join('')}</div>` : ''}${L.length ? `<div class="sect"><h3>여기 중에 있나요?</h3></div><div class="rows">${L.map(x => prow(x.s, x.d)).join('')}</div>` : more ? '' : '<div class="rows"><div class="empty"><b>목록에 없는 이름이에요</b><p>새 가게로 알려 주시면 추가할게요.</p></div></div>'}${more}`;
  }
  const ids = BOX.get('ticketPlan'), near = nearList(), mine = near.filter(inCat).map(x => ({ s: x.s, m: Mine.of(x.s) })).filter(x => x.m && x.m.day === today()), all = near.filter(inCat).filter(x => !mine.some(y => y.s.id === x.s.id)), plan = all.filter(x => ids.includes(x.s.id)), rest = all.filter(x => !ids.includes(x.s.id)), went = rest.filter(x => x.s.status !== 'check'), todo = rest.filter(x => x.s.status === 'check'), shown = S.rep.more ? went : went.slice(0, 5);
  return `${plan.length ? `<div class="sect"><h3>가 보셨나요?</h3><small>이 기기에만 저장돼요</small></div><div class="plans">${plan.map(({ s }) => `<div class="plan">${Food.thumb(Food.of(s), 's')}<span><b>${esc(s.name)}</b><small>비플페이로 결제됐나요?</small></span><button class="px" data-act="unplan" data-v="${s.id}" aria-label="${esc(s.name)} 확인하러 가기 취소">${icon('close')}</button><div class="two"><button class="btn s sub" data-act="planned" data-v="no:${s.id}">안 됐어요</button><button class="btn s" data-act="planned" data-v="ok:${s.id}">됐어요</button></div></div>`).join('')}</div>` : ''}
  ${mine.length ? `<div class="sect"><h3>오늘 내가 알린 곳</h3><small>이 기기에서 보낸 제보</small></div><div class="plans">${mine.map(({ s, m }) => `<div class="plan">${Food.thumb(Food.of(s), 's')}<span><b>${esc(s.name)}</b><small>${esc(Mine.text(m))}</small></span><div class="two"><button class="btn s sub" data-act="myundo" data-v="${m.id}">제보 취소</button><button class="btn s sub" data-act="myedit" data-v="${esc(s.id)}">고치기</button></div></div>`).join('')}</div>` : ''}
  ${catBar()}${went.length ? `<div class="sect"><h3>다녀온 곳 알려주기</h3><small>가까운 순</small></div><div class="rows">${shown.map(x => prow(x.s, x.d)).join('')}${went.length > shown.length ? '<button class="more" data-act="repmore">더 보기</button>' : ''}</div>` : ''}
  ${todo.length ? `<div class="sect"><h3>확인이 필요한 곳</h3><small>가까운 순</small></div><p class="care">결제가 안 될 수 있어요. 주문 전에 비플페이가 되는지 물어보세요.</p><div class="rows">${todo.map(x => `<div class="rw">${prow(x.s, x.d)}<button class="go" data-act="plan" data-v="${x.s.id}" aria-label="${esc(x.s.name)}, 가서 확인해 볼게요">가 볼게요</button></div>`).join('')}</div>` : ''}${S.rep.cat === '전체' ? '' : around('', S.rep.more ? 30 : 5)}`;
}
/* 이미 알린 가게: 같은 내용이면 있다고 알리고, 고칠지 묻는다 */
function vMine() {
  const r = S.rep, m = r.mine, day = m.day === today();
  return `<button class="picked" data-act="back">${Food.thumb(Food.of(r.pick), 's')}<span><b>${esc(r.pick.name)}</b><small>${esc(r.pick.addr || '위치 모름')}</small></span></button>
  <div class="ask1"><h2>이미 알려 주신 곳이에요</h2><p>${day ? '오늘' : Rules.md(m.day)} 알린 내용이에요.</p></div>
  <section class="sentbox"><dl><div><dt>결제</dt><dd>${esc(Mine.said[m.result])}</dd></div><div><dt>메뉴</dt><dd class="${m.menu || m.price ? '' : 'none'}">${esc([m.menu, m.price && Rules.won(m.price)].filter(Boolean).join(' ') || '안 적었어요')}</dd></div></dl></section>
  <div class="two"><button class="btn sub" data-act="myundo" data-v="${m.id}">제보 취소</button><button class="btn ${day ? '' : 'sub'}" data-act="myedit" data-v="${esc(r.pick.id)}">고치기</button></div>${day ? '' : '<div class="sendbar"><button class="btn" data-act="anew">다시 결제해 봤어요</button></div>'}`;
}
const nowOf = r => ({ result: r.result, menu: r.menu.trim(), price: Number(String(r.price).replace(/[^0-9]/g, '')) || null });
const wasBox = r => r.was ? `<section class="sentbox was" id="was"><dl><div><dt>수정 전</dt><dd>${esc(Mine.text(r.was))}</dd></div><div><dt>수정 후</dt><dd>${r.result ? esc(Mine.text(nowOf(r))) : '결제 결과를 골라 주세요'}</dd></div></dl></section>` : '';
function vPick() {
  const r = S.rep;
  if (r.mine) return vMine();
  if (r.manual) return `<div class="ask1">${stepHead(1, '새 가게 알려 주기')}<p>목록에 없는 곳이에요. 이름과 주소를 적어 주세요.</p></div><form class="form" data-form="manual"><label>가게 이름<input data-in="nm" value="${esc(r.name)}" placeholder="예: 가산초밥" autocomplete="off"></label><label>주소<input data-in="ad" value="${esc(r.addr)}" placeholder="예: 시흥대로 399" autocomplete="off"></label><p class="hint">주소를 모르면 비워 두세요. 다음 화면에서 지도에 찍으면 돼요.</p><button class="btn">위치 확인하기</button></form>`;
  return `<div class="ask1">${stepHead(1, '어느 가게를 다녀오셨어요?')}<p>가게를 고르면 위치와 결제 결과를 차례로 물어봐요.</p><label class="find">${icon('shop')}<input data-in="rq" value="${esc(r.q)}" placeholder="다녀온 가게 이름을 적어 주세요" aria-label="다녀온 가게 이름" autocomplete="off"></label><p class="eg">‘가비당 안 됐어요’처럼 결과까지 한 줄로 적어도 돼요.</p></div><div id="rpbody">${pickBody()}</div><button class="new" data-act="newshop">${icon('plus')}<span><b>찾는 가게가 없어요</b><small>이름과 위치를 직접 알려 주기</small></span></button>`;
}

/* 2. 여기 맞나요 */
function vSpot() {
  const r = S.rep, x = r.pick, d = r.pos ? Rules.meters(r.pos, DATA.campus) : null;
  return `<div class="ask1">${stepHead(2, r.move ? '어디에 있나요?' : '여기 맞나요?')}<p>${r.move ? (x.lat ? '지도를 눌러 핀을 옮겨 주세요.' : '아직 위치를 모르는 가게예요. 지도를 눌러 알려 주세요.') : x.check === '추정' ? '이름이 같은 가게가 여러 곳이라 가장 가까운 곳을 골랐어요.' : '다녀온 가게가 이 위치가 맞는지 확인해 주세요.'}</p></div>
  <div class="spot"><div class="rm" id="rmap"></div><div class="sp">${Food.thumb(Food.of(x), 's')}<span><b>${esc(x.name)}</b><small>${esc(r.pos && r.pos.moved ? '지도에서 찍은 곳' : x.addr || '위치를 찍어 주세요')}</small>${d === null ? '' : `<small class="g">${d < 15 ? '캠퍼스와 같은 건물이에요' : `캠퍼스에서 ${d}m, 걸어서 약 ${Rules.walkMin(d)}분`}</small>`}</span></div></div>
  <div class="two">${r.move ? `<button class="btn sub" data-act="nospot">위치는 몰라요</button><button class="btn" data-act="here" ${r.pos && r.pos.moved ? '' : 'disabled'}>이 위치로 할게요</button>` : `<button class="btn sub" data-act="notspot">위치가 달라요</button><button class="btn" data-act="yes">${icon('ok')}네, 여기예요</button>`}</div>`;
}

/* 3. 결제 결과와 메뉴 */
function vResult() {
  const r = S.rep, x = r.pick, menus = (x.menus || []).filter(m => !/오늘/.test(m.name)).slice(0, 5);
  return `<button class="picked" data-act="back">${Food.thumb(Food.of(x), 's')}<span><b>${esc(x.name)}</b><small>${esc(r.spot === 'new' ? '지도에서 찍은 곳' : x.addr || '위치 모름')}</small></span><i class="${r.spot ? '' : 'q'}">${icon(r.spot ? 'ok' : 'check')}${r.spot === 'yes' ? '위치 확인함' : r.spot ? '새 위치로 알리기' : '위치는 확인 안 함'}</i></button>
  <div class="ask1">${stepHead(3, '비플페이로 결제됐나요?')}${r.guess ? `<p>적어 주신 문장을 ‘${r.guess}’로 읽었어요. 맞나요?</p>` : ''}</div><div class="pay" role="radiogroup" aria-label="결제 결과">${[['ok', '됐어요', '식권으로 결제'], ['no', '안 됐어요', '결제가 막힘'], ['check', '몰라요', '결제는 안 해 봄']].map(([k, a, b]) => `<button class="${k}" role="radio" data-act="res" data-v="${k}" aria-checked="${r.result === k}"><span>${icon(k)}</span><b>${a}</b><small>${b}</small></button>`).join('')}</div>
  <div class="ask1 sm"><h3>무엇을 드셨어요? <small>안 적어도 돼요</small></h3></div>${menus.length ? `<div class="chips">${menus.map(m => `<button data-act="eat" data-v="${esc(m.name)}" aria-pressed="${r.menu === m.name}">${esc(m.name)}</button>`).join('')}</div>` : ''}
  <div class="eat"><input data-in="menu" value="${esc(r.menu)}" placeholder="메뉴 이름" aria-label="먹은 메뉴" autocomplete="off"><input data-in="price" class="num" value="${esc(r.price)}" placeholder="가격" aria-label="가격" inputmode="numeric" autocomplete="off"></div>
  ${wasBox(r)}
  <p class="hint c">이름은 저장하지 않아요. 가게, 위치, 결제 결과, 메뉴만 남겨요.</p><div class="sendbar"><button class="btn" data-act="send" ${r.result ? '' : 'disabled'} ${r.wait ? 'aria-busy="true"' : ''}>${r.wait ? '보내는 중이에요' : r.edit ? '고친 내용으로 보내기' : '제보 보내기'}</button></div>`;
}

/* 4. 제보 완료 */
function vSent() {
  const r = S.rep, x = r.sent, s = storeById(x.id) || { ...r.pick, status: 'check', log: [] }, near = Rules.usable(s) ? [] : Rules.recommend(DATA.stores, s.lat ? s : S.origin, { dist: 1000, words: [] }).top.filter(n => n.s.id !== s.id).slice(0, 2);
  const mine = [['결제', { ok: '됐어요', no: '안 됐어요', check: '몰라요' }[r.result]], ['메뉴', [r.menu, r.price].filter(Boolean).join(' ')], ['위치', r.spot === 'yes' ? '맞다고 확인했어요' : r.spot ? '지도에 찍었어요' : '']];
  return `<div class="sent"><svg class="okm" viewBox="0 0 72 72" aria-hidden="true"><circle cx="36" cy="36" r="32"/><path d="M22 37l10 10 19-21"/></svg><h2>${r.was ? '제보를 고쳤어요' : '제보 고마워요'}</h2><p>${r.was ? '앞의 제보를 새 내용으로 바꿨어요.' : esc(x.text)}</p><div class="ch">${x.before === x.after ? '' : (x.before ? chip(x.before) + icon('next') : r.was ? '' : '<span class="st none">목록에 없던 곳</span>' + icon('next'))}${chip(x.after)}</div></div>
  ${near.length ? `<div class="sect"><h3>대신 여기는 어때요?</h3><small>${esc(s.name)}에서 가까운 순</small></div><div class="rows">${near.map(n => row(n.s, n.d)).join('')}</div>` : `<div class="list">${card({ s, d: dOf(s) })}</div>`}
  ${wasBox(r)}<section class="sentbox"><div><h3>내가 보낸 내용</h3><button data-act="edit">고치기</button></div><dl>${mine.map(([k, v]) => `<div><dt>${k}</dt><dd class="${v ? '' : 'none'}">${v ? esc(v) : '안 적었어요'}</dd></div>`).join('')}</dl></section>
  <div class="two"><button class="btn sub" data-act="again">${icon('plus')}하나 더 제보하기</button>${near.length ? '<button class="btn" data-act="tab" data-v="reco">다른 곳 추천받기</button>' : '<button class="btn" data-act="tab" data-v="find">가게 목록 보기</button>'}</div>
  <p class="oops">잘못 보냈나요? <button data-act="undo">제보 취소</button></p>`;
}
function vReport() {
  if (!S.rep) S.rep = newReport();
  const r = S.rep, k = r.step;
  return `<header class="top rp"><div class="tt">${k === 2 || k === 3 || (k === 1 && r.manual) ? `<button class="bk" data-act="back" aria-label="이전">${icon('back')}</button>` : ''}<h1>${k === 4 ? '제보 완료' : '제보하기'}</h1><span class="bar" role="img" aria-label="3단계 중 ${Math.min(k, 3)}단계">${[1, 2, 3].map(i => `<i class="${i < k ? 'on' : i === k ? 'now' : ''}"></i>`).join('')}</span></div></header><main class="scr rps" id="scr">${r.edit ? '<div class="fixing"><span>보낸 제보를 고치는 중이에요. 다시 보내야 바뀌어요.</span><button data-act="again">그만두기</button></div>' : ''}${[vPick, vSpot, vResult, vSent][k - 1]()}</main>`;
}

/* 누르기 */
function choose(x, anew) {
  const r = S.rep, d = readDraft(), p = d && d.said ? d.p : null, m = anew || !storeById(x.id) ? null : Mine.of(x);
  if (m) { // 이미 알린 가게: 다르게 적었으면 수정 전과 후를, 아니면 알린 내용을 보여 준다
    const said = p && p.result !== 'check' ? { result: p.result, menu: p.menu, price: p.price } : r.result ? { result: r.result } : null, c = said && State.compare(m, said);
    if (c && !c.same) { ACT.myedit(x.id); Object.assign(S.rep, { result: c.now.result, menu: c.now.menu, price: c.now.price ? Rules.won(c.now.price) : '' }); }
    else Object.assign(r, { mine: m, pick: x });
    S.open = false; render(); return;
  }
  Object.assign(r, { step: 2, pick: x, pos: x.lat ? { lat: x.lat, lon: x.lon } : null, move: !x.lat, spot: null }, p ? { result: p.result === 'check' ? null : p.result, menu: p.menu || '', price: p.price ? Rules.won(p.price) : '' } : {});
  S.open = false; render(); guess(r, r.q);
}
/* 적은 문장에서 규칙이 놓친 결과를 물어본다. 사용자가 이미 고른 것은 바꾸지 않는다 */
async function guess(r, text) {
  const x = text.trim() && await Share.read('제보', text.trim());
  if (!x || x.by !== 'Solar' || S.rep !== r || r.step === 4 || r.touched) return;
  if (x.result === 'check') r.result = null; else { r.result = x.result; r.guess = SAID[x.result]; }
  if (!r.menu && x.menu) r.menu = x.menu;
  if (!r.price && x.price) r.price = Rules.won(x.price);
  if (r.manual && !r.pick && !r.name && x.name) r.name = x.name;
  if (r.step > 1 || r.manual) Share.redraw();
}
function startReport(id, result, anew) { S.rep = newReport(); S.rep.result = result || null; S.tab = 'report'; choose(storeById(id), anew); }
function repSpot(p) { const r = S.rep; if (!r || r.step !== 2) return; if (!r.move) { toast("위치가 다르면 아래 '위치가 달라요'를 눌러 주세요."); return; } r.pos = { lat: p.lat, lon: p.lon, moved: true }; render(); }
const toStep = (n, more) => { Object.assign(S.rep, { step: n }, more); render(); };
INPUT.rq = v => { S.rep.q = v; Places.load(); $('#rpbody').innerHTML = pickBody(); };
ACT.repcat = v => { Object.assign(S.rep, { cat: v, more: false }); Places.load(); render(); const on = $('.rc [aria-pressed=true]'); if (on) on.scrollIntoView({ inline: 'center', block: 'nearest' }); };
ACT.anew = () => { const x = S.rep.pick; S.rep = newReport(); choose(x, true); };
INPUT.nm = v => { S.rep.name = v; }; INPUT.ad = v => { S.rep.addr = v; }; 
const redoWas = () => { const el = $('#was'); if (el) el.outerHTML = wasBox(S.rep); }; // 글자를 적는 동안에는 이 칸만 바꾼다
INPUT.menu = v => { S.rep.menu = v; redoWas(); }; INPUT.price = v => { S.rep.price = v; redoWas(); };
FORM.manual = () => { const r = S.rep; if (!r.name.trim()) { toast('가게 이름을 적어 주세요.'); return; } choose({ id: 'n' + Date.now(), name: r.name.trim(), addr: r.addr.trim(), cat: '', main: '', menus: [], lat: null, lon: null, check: '모름' }); };
ACT.repmore = () => { S.rep.more = true; render(); };
ACT.pick = v => choose(storeById(v) || Places.list.find(p => p.id === v));
ACT.newshop = () => { const d = readDraft(); Object.assign(S.rep, { manual: true, name: d ? d.name : '' }); render(); guess(S.rep, S.rep.q); };
ACT.plan = v => { BOX.set('ticketPlan', [...BOX.get('ticketPlan').filter(x => x !== v), v]); toast('다녀오면 결과를 알려 주세요.'); render(); };
ACT.unplan = v => { BOX.set('ticketPlan', BOX.get('ticketPlan').filter(x => x !== v)); render(); };
ACT.planned = v => { const [result, id] = v.split(':'); startReport(id, result); };
ACT.yes = () => toStep(3, { spot: 'yes' });
ACT.notspot = () => { S.rep.move = true; render(); };
ACT.nospot = () => toStep(3, { spot: null });
ACT.here = () => toStep(3, { spot: 'new' });
ACT.res = v => { Object.assign(S.rep, { result: v, touched: true, guess: '' }); render(); };
ACT.eat = v => { const m = S.rep.pick.menus.find(x => x.name === v), on = S.rep.menu === v; S.rep.menu = on ? '' : v; S.rep.price = !on && m && m.price ? Rules.won(m.price) : ''; render(); };
ACT.back = () => { const r = S.rep; if (r.mine) { r.mine = null; toStep(1, { pick: null }); } else if (r.step === 3) toStep(2, { move: !r.pick.lat && !(r.pos && r.pos.moved) }); else if (r.step === 2) toStep(1, { pick: null }); else { r.manual = false; render(); } };
ACT.again = () => { S.rep = newReport(); render(); };
ACT.send = async () => {
  const r = S.rep, x = r.pick; if (!r.result || r.wait) return;
  if (r.edit && r.was && State.compare(r.was, nowOf(r)).same && (r.was.menu || '') === r.menu.trim() && r.was.spot === r.spot) { toast('바뀐 내용이 없어요.'); return; }
  const known = storeById(r.edit ? r.sent.id : x.id), price = Number(String(r.price).replace(/[^0-9]/g, '')) || null;
  r.wait = true; render();
  try {
    const out = await Share.send({ store: known ? known.id : null, name: x.name, addr: x.addr || '', result: r.result, menu: r.menu.trim(), price, spot: r.spot === 'new' || (r.spot === 'yes' && x.place && !known) ? { lat: r.pos.lat, lon: r.pos.lon } : r.spot, replace: r.edit });
    BOX.set('ticketPlan', BOX.get('ticketPlan').filter(v => v !== x.id));
    Mine.add({ id: out.id, result: r.result, menu: r.menu.trim(), price, spot: r.spot, pos: r.spot === 'new' ? { lat: r.pos.lat, lon: r.pos.lon } : null, day: today() });
    Object.assign(r, { step: 4, edit: null, price: price ? Rules.won(price) : '', sent: { no: out.id, id: out.store, before: out.before, after: out.after, text: State.say(out) } });
  } catch (e) { toast(e.message); }
  r.wait = false; render();
};
ACT.edit = () => { const r = S.rep; toStep(3, { edit: r.sent.no, was: { ...nowOf(r), spot: r.spot } }); };
ACT.undo = async () => {
  try { await Share.undo(S.rep.sent.no); S.rep = newReport(); toast('제보를 취소했어요.'); } catch (e) { toast(e.message); }
  render();
};
/* 가게 화면과 제보 첫 화면에서 내 제보를 고치거나 취소한다 */
ACT.myedit = id => {
  const s = storeById(id), m = s && Mine.of(s); if (!m) return;
  S.rep = { ...newReport(), step: 3, pick: s, pos: m.pos ? { ...m.pos, moved: true } : s.lat ? { lat: s.lat, lon: s.lon } : null, spot: m.spot, result: m.result, menu: m.menu, price: m.price ? Rules.won(m.price) : '', edit: m.id, was: m, sent: { no: m.id, id } };
  S.tab = 'report'; S.open = false; render();
};
ACT.myundo = async (v, b) => {
  b.disabled = true;
  try { await Share.undo(Number(v)); if (S.rep && (S.rep.sent || S.rep.mine)) S.rep = newReport(); toast('제보를 취소했어요.'); } catch (e) { b.disabled = false; toast(e.message); }
  render();
};
