/* report.js: 제보 화면. 가게 고르기, 여기 맞나요, 결제 결과와 메뉴, 제보 완료 */
const newReport = () => ({ step: 1, q: '', pick: null, manual: false, name: '', addr: '', pos: null, move: false, spot: null, result: null, menu: '', price: '', sent: null, edit: null, more: false });
const SAID = { ok: '결제됐어요', no: '결제 안 됐어요' }, SHORT = { ok: '결제 가능', one: '가능 제보 1명', no: '결제 불가', check: '확인 필요' };
/* 제보와 '가 볼게요' 목록은 이 브라우저에만 저장한다. 이름은 저장하지 않는다 */
const BOX = { mem: {}, get(k) { try { return JSON.parse(localStorage.getItem(k) || '[]'); } catch (e) { return this.mem[k] || []; } }, set(k, v) { this.mem[k] = v; try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* 저장이 막힌 브라우저 */ } } };
const today = () => new Date(Date.now() + 9 * 36e5).toISOString().slice(0, 10);
const josa = (w, a, b) => { const c = w.trim().charCodeAt(w.trim().length - 1) - 44032; return c >= 0 && c < 11172 && c % 28 ? a : b; };
const FIRST = JSON.stringify(DATA.stores);

/* 제보 하나를 규칙대로 반영한다 */
function applyReport(r) {
  let s = storeById(r.id);
  if (!s) { s = { id: r.id, name: r.name, cat: '', status: 'check', last: '', addr: r.addr || '', lat: r.lat || null, lon: r.lon || null, check: r.lat ? '추정' : '모름', main: r.menu || '', price: null, ref: null, menus: [], src: '교육생 제보', tags: [], alias: [], note: '', no: 0, log: [] }; DATA.stores.push(s); }
  const before = s.status;
  Object.assign(s, Rules.reflect(s, r.result, r.date).after);
  if (!s.lat && r.lat) { s.lat = r.lat; s.lon = r.lon; s.check = '추정'; }
  if (r.menu) { const m = s.menus.find(x => x.name === r.menu); if (!m) s.menus.push({ name: r.menu, price: r.price || null }); else if (!m.price) m.price = r.price || null; }
  return { s, before, after: s.status };
}
function rebuild(list) { DATA.stores.splice(0, DATA.stores.length, ...JSON.parse(FIRST)); list.forEach(applyReport); }

const nearList = () => DATA.stores.map(s => ({ s, d: dOf(s) })).sort((a, b) => (a.d ?? 1e9) - (b.d ?? 1e9));
const prow = (s, d) => `<button class="row" data-act="pick" data-v="${s.id}">${Food.thumb(Food.of(s), 's')}<span><b>${esc(s.name)}</b><small><em class="pt ${s.status}">${SHORT[s.status]}</em>${esc(s.addr || '위치를 아직 몰라요')}</small></span>${d === null ? '' : `<i class="num">${d}m</i>`}</button>`;
const stepHead = (n, t) => `<h2><i class="n">${n}</i>${t}</h2>`;
const readDraft = () => { const q = S.rep.q.trim(); if (!q) return null; const p = Rules.readReport(q, DATA.stores), said = p.result !== 'check' || !!p.price; return { q, p, said, store: p.store, name: p.store ? p.store.name : p.name || (said ? '' : q) }; };
const plainName = t => String(t || '').replace(/[^0-9a-z가-힣]/gi, '').toLowerCase();
const hits = d => { const k = plainName(d.said ? d.name : d.q); return nearList().filter(({ s }) => (d.store && d.store.id === s.id) || (k && [s.name, ...(s.alias || [])].some(a => plainName(a).includes(k) || (plainName(a).length > 1 && k.includes(plainName(a)))))); };

/* 1. 가게 고르기 */
function pickBody() {
  const d = readDraft();
  if (d) {
    const bits = d.said ? [SAID[d.p.result], d.p.menu, d.p.price && Rules.won(d.p.price)].filter(Boolean) : [], L = hits(d);
    return `${bits.length ? `<div class="read"><span>${icon('ok')}읽은 내용</span>${bits.map(t => `<span class="tag">${esc(t)}</span>`).join('')}</div>` : ''}<div class="sect"><h3>여기 중에 있나요?</h3></div><div class="rows">${L.length ? L.map(x => prow(x.s, x.d)).join('') : '<div class="empty"><b>목록에 없는 이름이에요</b><p>새 가게로 알려 주시면 추가할게요.</p></div>'}</div>`;
  }
  const ids = BOX.get('ticketPlan'), all = nearList(), plan = all.filter(x => ids.includes(x.s.id)), rest = all.filter(x => !ids.includes(x.s.id)), went = rest.filter(x => x.s.status !== 'check'), todo = rest.filter(x => x.s.status === 'check'), shown = S.rep.more ? went : went.slice(0, 5);
  return `${plan.length ? `<div class="sect"><h3>가 보셨나요?</h3><small>이 기기에만 저장돼요</small></div><div class="plans">${plan.map(({ s }) => `<div class="plan">${Food.thumb(Food.of(s), 's')}<span><b>${esc(s.name)}</b><small>비플페이로 결제됐나요?</small></span><button class="px" data-act="unplan" data-v="${s.id}" aria-label="${esc(s.name)} 확인하러 가기 취소">${icon('close')}</button><div class="two"><button class="btn s sub" data-act="planned" data-v="no:${s.id}">안 됐어요</button><button class="btn s" data-act="planned" data-v="ok:${s.id}">됐어요</button></div></div>`).join('')}</div>` : ''}
  <div class="sect"><h3>다녀온 곳 알려주기</h3><small>가까운 순</small></div><div class="rows">${shown.map(x => prow(x.s, x.d)).join('')}${went.length > shown.length ? '<button class="more" data-act="repmore">더 보기</button>' : ''}</div>
  ${todo.length ? `<div class="sect"><h3>확인이 필요한 곳</h3><small>가까운 순</small></div><p class="care">결제가 안 될 수 있어요. 주문 전에 비플페이가 되는지 물어보세요.</p><div class="rows">${todo.map(x => `<div class="rw">${prow(x.s, x.d)}<button class="go" data-act="plan" data-v="${x.s.id}" aria-label="${esc(x.s.name)}, 가서 확인해 볼게요">가 볼게요</button></div>`).join('')}</div>` : ''}`;
}
function vPick() {
  const r = S.rep;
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
  <div class="ask1">${stepHead(3, '비플페이로 결제됐나요?')}</div><div class="pay" role="radiogroup" aria-label="결제 결과">${[['ok', '됐어요', '식권으로 결제'], ['no', '안 됐어요', '결제가 막힘'], ['check', '몰라요', '결제는 안 해 봄']].map(([k, a, b]) => `<button class="${k}" role="radio" data-act="res" data-v="${k}" aria-checked="${r.result === k}"><span>${icon(k)}</span><b>${a}</b><small>${b}</small></button>`).join('')}</div>
  <div class="ask1 sm"><h3>무엇을 드셨어요? <small>안 적어도 돼요</small></h3></div>${menus.length ? `<div class="chips">${menus.map(m => `<button data-act="eat" data-v="${esc(m.name)}" aria-pressed="${r.menu === m.name}">${esc(m.name)}</button>`).join('')}</div>` : ''}
  <div class="eat"><input data-in="menu" value="${esc(r.menu)}" placeholder="메뉴 이름" aria-label="먹은 메뉴" autocomplete="off"><input data-in="price" class="num" value="${esc(r.price)}" placeholder="가격" aria-label="가격" inputmode="numeric" autocomplete="off"></div>
  <p class="hint c">이름은 저장하지 않아요. 가게, 위치, 결제 결과, 메뉴만 남겨요.</p><div class="sendbar"><button class="btn" data-act="send" ${r.result ? '' : 'disabled'}>${r.edit ? '고친 내용으로 보내기' : '제보 보내기'}</button></div>`;
}

/* 4. 제보 완료 */
function afterText(s, before, after, result) {
  const n = s.name, un = n + josa(n, '은', '는'), ul = n + josa(n, '을', '를'), i = n + josa(n, '이', '가');
  if (result === 'check') return `${n}에 메모로 남겼어요. 결제 여부는 바꾸지 않았어요.`;
  if (result === 'no') return before === 'no' ? `${un} 이미 '결제 불가'로 올라 있어요. 안 된다고 알린 사람 수에 더했어요.` : after === 'no' ? `${ul} '결제 불가'로 바꿨어요.` : `${un} 제보가 엇갈려서 '확인 필요'로 바꾸고 추천에서 뺐어요.`;
  if (after === 'one') return `${n}에 '가능 제보 1명'을 붙였어요. 한 명 더 확인하면 '결제 가능'으로 바뀌어요.`;
  if (after === 'check') return `${un} 제보가 엇갈려서 '확인 필요'로 바꿨어요. 한 명 더 됐다고 하면 다시 추천해요.`;
  return before === 'ok' ? `${n}의 마지막 결제 확인일을 오늘로 바꿨어요.` : `${i} '결제 가능'으로 바뀌었어요.`;
}
function vSent() {
  const r = S.rep, x = r.sent, s = storeById(x.id), near = Rules.usable(s) ? [] : Rules.recommend(DATA.stores, s.lat ? s : S.origin, { dist: 1000, words: [] }).top.filter(n => n.s.id !== s.id).slice(0, 2);
  const mine = [['결제', { ok: '됐어요', no: '안 됐어요', check: '몰라요' }[r.result]], ['메뉴', [r.menu, r.price].filter(Boolean).join(' ')], ['위치', r.spot === 'yes' ? '맞다고 확인했어요' : r.spot ? '지도에 찍었어요' : '']];
  return `<div class="sent"><svg class="okm" viewBox="0 0 72 72" aria-hidden="true"><circle cx="36" cy="36" r="32"/><path d="M22 37l10 10 19-21"/></svg><h2>제보 고마워요</h2><p>${esc(x.text)}</p><div class="ch">${x.before === x.after ? '' : chip(x.before) + icon('next')}${chip(x.after)}</div></div>
  ${near.length ? `<div class="sect"><h3>대신 여기는 어때요?</h3><small>${esc(s.name)}에서 가까운 순</small></div><div class="rows">${near.map(n => row(n.s, n.d)).join('')}</div>` : `<div class="list">${card({ s, d: dOf(s) })}</div>`}
  <section class="sentbox"><div><h3>내가 보낸 내용</h3><button data-act="edit">고치기</button></div><dl>${mine.map(([k, v]) => `<div><dt>${k}</dt><dd class="${v ? '' : 'none'}">${v ? esc(v) : '안 적었어요'}</dd></div>`).join('')}</dl></section>
  <div class="two"><button class="btn sub" data-act="again">${icon('plus')}하나 더 제보하기</button>${near.length ? '<button class="btn" data-act="tab" data-v="reco">다른 곳 추천받기</button>' : '<button class="btn" data-act="tab" data-v="find">가게 목록 보기</button>'}</div>
  <p class="oops">잘못 보냈나요? <button data-act="undo">제보 취소</button></p>`;
}
function vReport() {
  if (!S.rep) S.rep = newReport();
  const r = S.rep, k = r.step;
  return `<header class="top rp"><div class="tt">${k === 2 || k === 3 || (k === 1 && r.manual) ? `<button class="bk" data-act="back" aria-label="이전">${icon('back')}</button>` : ''}<h1>${k === 4 ? '제보 완료' : '제보하기'}</h1><span class="bar" role="img" aria-label="3단계 중 ${Math.min(k, 3)}단계">${[1, 2, 3].map(i => `<i class="${i < k ? 'on' : i === k ? 'now' : ''}"></i>`).join('')}</span></div></header><main class="scr rps" id="scr">${r.edit ? '<div class="fixing"><span>보낸 제보를 고치는 중이에요. 다시 보내야 바뀌어요.</span><button data-act="again">그만두기</button></div>' : ''}${[vPick, vSpot, vResult, vSent][k - 1]()}</main>`;
}

/* 누르기 */
function choose(x) {
  const r = S.rep, d = readDraft(), p = d && d.said ? d.p : null;
  Object.assign(r, { step: 2, pick: x, pos: x.lat ? { lat: x.lat, lon: x.lon } : null, move: !x.lat, spot: null }, p ? { result: p.result === 'check' ? null : p.result, menu: p.menu || '', price: p.price ? Rules.won(p.price) : '' } : {});
  S.open = false; render();
}
function startReport(id, result) { S.rep = newReport(); S.rep.result = result || null; S.tab = 'report'; choose(storeById(id)); }
function repSpot(p) { const r = S.rep; if (!r || r.step !== 2) return; if (!r.move) { toast("위치가 다르면 아래 '위치가 달라요'를 눌러 주세요."); return; } r.pos = { lat: p.lat, lon: p.lon, moved: true }; render(); }
const toStep = (n, more) => { Object.assign(S.rep, { step: n }, more); render(); };
INPUT.rq = v => { S.rep.q = v; $('#rpbody').innerHTML = pickBody(); };
INPUT.nm = v => { S.rep.name = v; }; INPUT.ad = v => { S.rep.addr = v; }; INPUT.menu = v => { S.rep.menu = v; }; INPUT.price = v => { S.rep.price = v; };
FORM.manual = () => { const r = S.rep; if (!r.name.trim()) { toast('가게 이름을 적어 주세요.'); return; } choose({ id: 'n' + Date.now(), name: r.name.trim(), addr: r.addr.trim(), cat: '', main: '', menus: [], lat: null, lon: null, check: '모름' }); };
ACT.repmore = () => { S.rep.more = true; render(); };
ACT.pick = v => choose(storeById(v));
ACT.newshop = () => { const d = readDraft(); Object.assign(S.rep, { manual: true, name: d ? d.name : '' }); render(); };
ACT.plan = v => { BOX.set('ticketPlan', [...BOX.get('ticketPlan').filter(x => x !== v), v]); toast('다녀오면 결과를 알려 주세요.'); render(); };
ACT.unplan = v => { BOX.set('ticketPlan', BOX.get('ticketPlan').filter(x => x !== v)); render(); };
ACT.planned = v => { const [result, id] = v.split(':'); startReport(id, result); };
ACT.yes = () => toStep(3, { spot: 'yes' });
ACT.notspot = () => { S.rep.move = true; render(); };
ACT.nospot = () => toStep(3, { spot: null });
ACT.here = () => toStep(3, { spot: 'new' });
ACT.res = v => { S.rep.result = v; render(); };
ACT.eat = v => { const m = S.rep.pick.menus.find(x => x.name === v), on = S.rep.menu === v; S.rep.menu = on ? '' : v; S.rep.price = !on && m && m.price ? Rules.won(m.price) : ''; render(); };
ACT.back = () => { const r = S.rep; if (r.step === 3) toStep(2, { move: !r.pick.lat && !(r.pos && r.pos.moved) }); else if (r.step === 2) toStep(1, { pick: null }); else { r.manual = false; render(); } };
ACT.again = () => { S.rep = newReport(); render(); };
ACT.send = () => {
  const r = S.rep, x = r.pick; if (!r.result) return;
  const list = BOX.get('ticketReports').filter(v => v.no !== r.edit), won = Number(String(r.price).replace(/[^0-9]/g, '')) || null;
  const one = { no: Date.now(), id: x.id, name: x.name, addr: x.addr || '', lat: r.spot === 'new' ? r.pos.lat : x.lat || null, lon: r.spot === 'new' ? r.pos.lon : x.lon || null, result: r.result, menu: r.menu.trim(), price: won, date: today() };
  rebuild(list); const out = applyReport(one);
  BOX.set('ticketReports', [...list, one]); BOX.set('ticketPlan', BOX.get('ticketPlan').filter(v => v !== x.id));
  toStep(4, { edit: null, price: won ? Rules.won(won) : '', sent: { no: one.no, id: x.id, before: out.before, after: out.after, text: afterText(out.s, out.before, out.after, r.result) } });
};
ACT.edit = () => toStep(3, { edit: S.rep.sent.no });
ACT.undo = () => { const list = BOX.get('ticketReports').filter(v => v.no !== S.rep.sent.no); BOX.set('ticketReports', list); rebuild(list); S.rep = newReport(); render(); toast('제보를 취소했어요.'); };
rebuild(BOX.get('ticketReports'));
