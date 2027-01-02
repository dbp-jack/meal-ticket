/* report.js: 제보 화면. 가게 고르기, 여기 맞나요, 결제 결과와 메뉴, 제보 완료 */
const newReport = () => ({ step: 1, q: '', pick: null, manual: false, name: '', addr: '', pos: null, move: false, spot: null, result: null, menu: '', price: '', sent: null, edit: null, more: false, moreZero: false, wait: false, guess: '', cat: '전체', kind: '', mine: null, was: null, known: false, trouble: false, why: null, asked: '', asking: false });
const SAID = { ok: '결제됐어요', no: '결제 안 됐어요' }, SHORT = { ok: '결제 가능', one: '가능 제보 1명', no: '결제 불가', check: '확인 필요' };
const josa = (w, a, b) => { const c = w.trim().charCodeAt(w.trim().length - 1) - 44032; return c >= 0 && c < 11172 && c % 28 ? a : b; };

const nearList = () => DATA.stores.map(s => ({ s, d: dOf(s) })).sort((a, b) => (a.d ?? 1e9) - (b.d ?? 1e9));
/* 제로페이가 되는 곳만 모은 목록(inZero)에서는 표시를 빼고 메뉴와 가격을 보여 준다 */
const prow = (s, d, inZero) => { const zero = Rules.zeroOnly(s); return `<button class="row" data-act="pick" data-v="${s.id}">${Food.thumb(Food.of(s), 's')}<span><b>${esc(s.name)}</b><small>${inZero ? '' : `<em class="pt ${zero ? 'zero' : s.status}">${zero ? '제로페이 됨' : SHORT[s.status]}</em>`}${esc(zero ? `${s.main} ${Rules.priceText(s)}` : s.addr || '위치를 아직 몰라요')}</small></span>${d === null ? '' : `<i class="num">${Rules.distText(d)}</i>`}</button>`; };
/* 캠퍼스에서 1.5km 안 음식점. 결제 여부는 모르는 곳이라 제보할 때 이름과 위치를 찾고, 추천할 곳이 모자랄 때 따로 보여 주는 데만 쓴다 */
const Places = {
  raw: [], list: [], got: null, kept: ['', []],
  load() {
    if (!this.got && /^http/.test(location.protocol)) this.got = fetch('places.json').then(r => r.json()).then(x => { this.raw = Names.places(x); this.tell(); const el = $('#rpbody'); if (el) el.innerHTML = pickBody(); }).catch(() => { this.got = null; }); // 받지 못하면 직접 적기로 이어진다
    return this.got || Promise.resolve();
  },
  /* 배운 별명을 붙인다. 가게 목록이 바뀔 때마다 부른다 */
  tell() { this.list = Names.nick(this.raw, Share.words); this.kept = ['', []]; },
  /* 번호로 찾기. 그 사이 제보로 등록된 곳이면 등록된 가게를 준다 */
  by(id) { const p = this.list.find(x => x.id === id); return p ? DATA.stores.find(s => Names.same(p, s, Rules.meters)) || p : null; },
  /* 아는 가게와 음식점을 가까운 순으로 함께. 아는 가게와 같은 음식점은 빠진다 */
  all() {
    const k = [S.origin.lat, S.origin.lon].join();
    if (this.kept[0] !== k) this.kept = [k, Ask.all(DATA.stores, this.list, S.origin)];
    return this.kept[1];
  },
};
const inCat = x => S.rep.cat === '전체' || kindOf(x.s) === S.rep.cat;
const catBar = () => `<div class="chips rc" role="group" aria-label="음식 종류">${['전체', ...CATS, '기타'].map(c => `<button data-act="repcat" data-v="${c}" aria-pressed="${S.rep.cat === c}">${c}</button>`).join('')}</div>`;
const around = (L, n) => L.length ? `<div class="sect"><h3>아직 결제 제보가 없는 곳 <em class="num">${L.length}</em></h3><small>1.5km 안, 가까운 순</small></div><p class="care">비플페이가 되는지 아직 몰라요. 주문 전에 물어보세요.</p><div class="rows">${L.slice(0, n).map(x => prow(x.s, x.d)).join('')}${L.length > n ? '<button class="more" data-act="repmore">더 보기</button>' : ''}</div>` : '';
const stepHead = (n, t) => `<h2><i class="n">${n}</i>${t}</h2>`;
/* 적은 한 줄에서 읽은 것. 가게는 아는 곳과 음식점 목록에서 함께 찾는다 */
const readDraft = () => { const q = S.rep.q.trim(); return q ? { q, ...Ask.line(Places.all(), DATA.stores, q) } : null; };
const hits = d => d.list.map(s => ({ s, d: dOf(s) })).filter(inCat);

const goRows = (L, inZero) => L.map(x => `<div class="rw">${prow(x.s, x.d, inZero)}<button class="go" data-act="plan" data-v="${x.s.id}" aria-label="${esc(x.s.name)}, 가서 확인해 볼게요">가 볼게요</button></div>`).join('');

/* 1. 가게 고르기 */
function pickBody() {
  const d = readDraft();
  if (d) {
    const bits = d.said ? [d.p.menu, d.p.price && Rules.won(d.p.price)].filter(Boolean) : [], all = hits(d), L = all.filter(x => !x.s.place), more = around(all.filter(x => x.s.place), S.rep.more ? 30 : 5);
    return `${catBar()}${bits.length ? `<div class="read"><span>${icon('ok')}읽은 내용</span>${bits.map(t => `<span class="tag">${esc(t)}</span>`).join('')}</div>` : ''}${L.length ? `<div class="sect"><h3>${L.length > 1 || more ? '여기 중에 있나요?' : '여기인가요?'}</h3></div><div class="rows">${L.map(x => prow(x.s, x.d)).join('')}</div>` : more ? '' : '<div class="rows"><div class="empty"><b>목록에 없는 이름이에요</b><p>새 가게로 알려 주시면 추가할게요.</p></div></div>'}${more}`;
  }
  const ids = BOX.get('ticketPlan'), near = nearList().filter(inCat), mine = near.map(x => ({ s: x.s, m: Mine.now(x.s) })).filter(x => x.m), all = near.filter(x => !mine.some(y => y.s.id === x.s.id)), ask = all.filter(x => x.s.status === 'check'), plan = ask.filter(x => ids.includes(x.s.id)), wait = ask.filter(x => !ids.includes(x.s.id)), todo = wait.filter(x => !Rules.zeroOnly(x.s)), zero = wait.filter(x => Rules.zeroOnly(x.s)), known = all.filter(x => x.s.status !== 'check'), shown = S.rep.more ? known : known.slice(0, 5);
  return `${plan.length ? `<div class="sect"><h3>가 보셨나요?</h3><small>이 기기에만 저장돼요</small></div><div class="plans">${plan.map(({ s }) => `<div class="plan">${Food.thumb(Food.of(s), 's')}<span><b>${esc(s.name)}</b><small>비플페이로 결제됐나요?</small></span><button class="px" data-act="unplan" data-v="${s.id}" aria-label="${esc(s.name)} 확인하러 가기 취소">${icon('close')}</button><div class="two"><button class="btn s sub" data-act="planned" data-v="no:${s.id}">안 됐어요</button><button class="btn s" data-act="planned" data-v="ok:${s.id}">됐어요</button></div></div>`).join('')}</div>` : ''}
  ${mine.length ? `<div class="sect"><h3>오늘 내가 알린 곳</h3><small>이 기기에서 보낸 제보</small></div><div class="plans">${mine.map(({ s, m }) => `<div class="plan">${Food.thumb(Food.of(s), 's')}<span><b>${esc(s.name)}</b><small>${esc(Mine.text(m))}</small></span><div class="two"><button class="btn s sub" data-act="myundo" data-v="${m.id}">제보 취소</button><button class="btn s sub" data-act="myedit" data-v="${esc(s.id)}">고치기</button></div></div>`).join('')}</div>` : ''}
  ${catBar()}${todo.length ? `<div class="sect"><h3>확인이 필요한 곳</h3><small>가까운 순</small></div><p class="care">결제가 안 될 수 있어요. 주문 전에 비플페이가 되는지 물어보세요.</p><div class="rows">${goRows(todo)}</div>` : ''}
  ${zero.length ? `<div class="sect"><h3>제로페이가 되는 곳 <em class="num">${zero.length}</em></h3><small>가까운 순</small></div><p class="care">비플페이도 되는지는 아직 몰라요. 결제해 봤다면 알려 주세요.</p><div class="rows">${goRows(S.rep.moreZero ? zero : zero.slice(0, 5), true)}${zero.length > 5 && !S.rep.moreZero ? `<button class="more" data-act="repmore" data-v="zero">${zero.length - 5}곳 더 보기</button>` : ''}</div>` : ''}
  ${known.length ? `<div class="sect"><h3>이미 알려진 곳</h3><small>가까운 순</small></div><p class="care q">가 보니 달랐을 때만 알려 주세요.</p><div class="rows">${shown.map(x => prow(x.s, x.d)).join('')}${known.length > shown.length ? '<button class="more" data-act="repmore">더 보기</button>' : ''}</div>` : ''}${S.rep.cat === '전체' ? '' : around(Places.all().filter(s => s.place).map(s => ({ s, d: dOf(s) })).filter(inCat), S.rep.more ? 30 : 5)}`;
}
const pickedBar = (x, mark = '') => `<button class="picked" data-act="back">${Food.thumb(Food.of(x), 's')}<span><b>${esc(x.name)}</b><small>${esc(S.rep.spot === 'new' ? '지도에서 찍은 곳' : x.addr || '위치 모름')}</small></span>${mark}</button>`;
/* 오늘 이미 알린 가게: 알린 내용을 보여 주고 고치거나 취소하게 한다 */
function vMine() {
  const r = S.rep, m = r.mine;
  return `${pickedBar(r.pick)}
  <div class="ask1"><h2>이미 알려 주신 곳이에요</h2><p>오늘 알린 내용이에요.</p></div>
  <section class="sentbox"><dl><div><dt>결제</dt><dd>${esc(State.tell({ result: m.result, why: m.why }))}</dd></div><div><dt>메뉴</dt><dd class="${m.menu || m.price ? '' : 'none'}">${esc([m.menu, m.price && Rules.won(m.price)].filter(Boolean).join(' ') || '안 적었어요')}</dd></div></dl></section>
  <div class="two"><button class="btn sub" data-act="myundo" data-v="${m.id}">제보 취소</button><button class="btn" data-act="myedit" data-v="${esc(r.pick.id)}">고치기</button></div>`;
}
/* 이미 알려진 가게: 됐는지 다시 묻지 않는다. 올라 있는 내용과 다를 때만 알린다 */
function vKnown() {
  const s = S.rep.pick, good = Rules.usable(s), head = { ok: '이미 결제되는 곳이에요', one: '이미 결제된다고 알려진 곳이에요', no: '결제가 안 된다고 알려진 곳이에요' }[s.status];
  return `${pickedBar(s)}
  <div class="ask1"><h2>${head}</h2><p>${S.rep.asking ? '적어 주신 문장을 읽고 있어요. 이 내용과 다르면 이어서 물어볼게요.' : good ? `${esc(Rules.when(s))}. 따로 제보하지 않아도 돼요.` : `${s.no || 1}명이 안 된다고 알렸어요. 결제해 보고 됐을 때만 알려 주세요.`}</p></div>
  <div class="two"><button class="btn sub" data-act="open" data-v="${esc(s.id)}">가게 정보 보기</button>${good ? `<button class="btn sub no" data-act="trouble">${icon('no')}결제가 안 됐어요</button>` : `<button class="btn sub ok" data-act="nowok">${icon('ok')}이제 결제돼요</button>`}</div>${good ? '<p class="hint c">가 보니 안 됐을 때만 눌러 주세요. 확인할 때까지 추천에서 뺄게요.</p>' : ''}`;
}
const nowOf = r => ({ ...State.judge(r), spot: r.spot, menu: r.menu.trim(), price: Number(String(r.price).replace(/[^0-9]/g, '')) || null });
const wasBox = r => r.was ? `<section class="sentbox was" id="was"><dl><div><dt>수정 전</dt><dd>${esc(Mine.text(r.was))}</dd></div><div><dt>수정 후</dt><dd>${r.result ? esc(Mine.text(nowOf(r))) : '결제 결과를 골라 주세요'}</dd></div></dl></section>` : '';
function vPick() {
  const r = S.rep;
  if (r.mine) return vMine();
  if (r.known) return vKnown();
  if (r.manual) return `<div class="ask1">${stepHead(1, '새 가게 알려 주기')}<p>목록에 없는 곳이에요. 이름과 주소를 적어 주세요.</p></div><form class="form" data-form="manual"><label>가게 이름<input data-in="nm" value="${esc(r.name)}" placeholder="예: 가산초밥" autocomplete="off"></label><label>주소<input data-in="ad" value="${esc(r.addr)}" placeholder="예: 시흥대로 399" autocomplete="off"></label><div class="kd"><span>음식 종류 <small>안 골라도 돼요</small></span><div class="chips">${CATS.map(c => `<button type="button" data-act="repkind" data-v="${c}" aria-pressed="${r.kind === c}">${c}</button>`).join('')}</div></div><p class="hint">주소를 모르면 비워 두세요. 다음 화면에서 지도에 찍으면 돼요.</p><button class="btn">위치 확인하기</button></form>`;
  return `<div class="ask1">${stepHead(1, '어느 가게를 다녀오셨어요?')}<p>이미 결제되는 곳은 문제가 있을 때만 알려 주세요.</p><label class="find">${icon('shop')}<input data-in="rq" value="${esc(r.q)}" placeholder="다녀온 가게 이름을 적어 주세요" aria-label="다녀온 가게 이름" autocomplete="off"></label><p class="eg">‘가비당 안 됐어요’나 ‘본죽 맛있어요’처럼 한 줄로 적어도 돼요. 적은 문장은 Solar가 읽고, 고른 답과 함께 이름을 지워 30일 동안 모았다가 다음 문장을 읽을 때 참고해요.</p></div><div id="rpbody">${pickBody()}</div><button class="new" data-act="newshop">${icon('plus')}<span><b>찾는 가게가 없어요</b><small>이름과 위치를 직접 알려 주기</small></span></button>`;
}

/* 2. 여기 맞나요 */
function vSpot() {
  const r = S.rep, x = r.pick, d = r.pos ? Rules.meters(r.pos, DATA.campus) : null;
  return `<div class="ask1">${r.trouble ? '<h2>어디에 있나요?</h2>' : stepHead(2, r.move ? '어디에 있나요?' : '여기 맞나요?')}<p>${r.move ? (x.lat ? '지도를 눌러 핀을 옮겨 주세요.' : '아직 위치를 모르는 가게예요. 지도를 눌러 알려 주세요.') : x.check === '추정' ? (x.zero ? '공유 목록에 적힌 주소로 찾은 위치예요. 맞는지 확인해 주세요.' : '이름이 같은 가게가 여러 곳이라 가장 가까운 곳을 골랐어요.') : '다녀온 가게가 이 위치가 맞는지 확인해 주세요.'}</p></div>
  <div class="spot"><div class="rm" id="rmap"></div><div class="sp">${Food.thumb(Food.of(x), 's')}<span><b>${esc(x.name)}</b><small>${esc(r.pos && r.pos.moved ? '지도에서 찍은 곳' : x.addr || '위치를 찍어 주세요')}</small>${d === null ? '' : `<small class="g">${d < 15 ? '캠퍼스와 같은 건물이에요' : `캠퍼스에서 ${d}m, 걸어서 약 ${Rules.walkMin(d)}분`}</small>`}</span></div></div>
  <div class="two">${r.move ? `<button class="btn sub" data-act="${r.trouble ? 'back' : 'nospot'}">${r.trouble ? '그만두기' : '위치는 몰라요'}</button><button class="btn" data-act="here" ${r.pos && r.pos.moved ? '' : 'disabled'} ${r.wait ? 'aria-busy="true"' : ''}>${r.trouble ? '이 위치로 알리기' : '이 위치로 할게요'}</button>` : `<button class="btn sub" data-act="notspot">위치가 달라요</button><button class="btn" data-act="yes">${icon('ok')}네, 여기예요</button>`}</div>`;
}

/* 3. 결제 결과. 됐으면 메뉴를, 안 됐으면 이유를 묻는다. 이미 결제되는 곳에서는 문제만 묻는다 */
const whyBox = r => `<div class="whys" role="radiogroup" aria-label="문제">${Object.entries(State.WHY).map(([k, [t]]) => `<button role="radio" data-act="why" data-v="${k}" aria-checked="${r.why === k}"><i></i>${t}</button>`).join('')}</div>${r.why === 'kiosk' ? '<p class="care k">키오스크에서는 원래 이 방법이 안 돼요. 카운터에서 결제해 보세요. 이대로 보내면 가게 상태는 바뀌지 않아요.</p>' : ''}`;
function eatBox(r) {
  const menus = (r.pick.menus || []).filter(m => !/오늘/.test(m.name)).slice(0, 5);
  return `<div class="ask1 sm"><h3>무엇을 드셨어요? <small>안 적어도 돼요</small></h3></div>${menus.length ? `<div class="chips">${menus.map(m => `<button data-act="eat" data-v="${esc(m.name)}" aria-pressed="${r.menu === m.name}">${esc(m.name)}</button>`).join('')}</div>` : ''}
  <div class="eat"><input data-in="menu" value="${esc(r.menu)}" placeholder="메뉴 이름" aria-label="먹은 메뉴" autocomplete="off"><input data-in="price" class="num" value="${esc(r.price)}" placeholder="가격" aria-label="가격" inputmode="numeric" autocomplete="off"></div>`;
}
function vResult() {
  const r = S.rep, no = r.result === 'no', done = r.result && (!r.trouble || r.why);
  const mark = `<i class="${r.spot ? '' : 'q'}">${icon(r.spot ? 'ok' : 'check')}${r.spot === 'yes' ? '위치 확인함' : r.spot ? '새 위치로 알리기' : '위치는 확인 안 함'}</i>`;
  const pay = `<div class="ask1">${stepHead(3, '비플페이로 결제됐나요?')}${r.guess ? `<p>적어 주신 문장을 ‘${r.guess}’로 읽었어요. 맞나요?</p>` : r.asking && !r.result ? '<p>적어 주신 문장을 읽고 있어요. 먼저 골라도 돼요.</p>' : r.asked && !r.result ? '<p>적어 주신 문장만으로는 확실하지 않아요. 직접 골라 주세요.</p>' : ''}</div><div class="pay" role="radiogroup" aria-label="결제 결과">${[['ok', '됐어요', '식권으로 결제'], ['no', '안 됐어요', '결제가 막힘'], ['check', '몰라요', '결제는 안 해 봄']].map(([k, a, b]) => `<button class="${k}" role="radio" data-act="res" data-v="${k}" aria-checked="${r.result === k}"><span>${icon(k)}</span><b>${a}</b><small>${b}</small></button>`).join('')}</div>`;
  return `${pickedBar(r.pick, r.trouble ? '' : mark)}
  ${r.trouble ? '<div class="ask1"><h2>어떤 문제가 있었나요?</h2><p>' + (r.guess ? `적어 주신 문장을 ‘${r.guess}’로 읽었어요. 아니면 뒤로 가 주세요.` : '알려 주시면 확인할 때까지 추천에서 뺄게요.') + '</p></div>' : pay}
  ${no ? (r.trouble ? '' : '<div class="ask1 sm"><h3>어떤 문제가 있었나요? <small>안 골라도 돼요</small></h3></div>') + whyBox(r) : ''}${!no || r.menu || r.price ? eatBox(r) : ''}
  ${wasBox(r)}
  <p class="hint c">이름은 저장하지 않아요. ${r.trouble ? '가게와 고른 문제만 남겨요.' : '가게, 위치, 결제 결과, 메뉴만 남겨요.'}${r.asked ? ' 적은 문장은 이름을 지우고 따로 모아 30일 뒤에 지워요.' : ''}</p><div class="sendbar"><button class="btn" data-act="send" ${done ? '' : 'disabled'} ${r.wait ? 'aria-busy="true"' : ''}>${r.wait ? '보내는 중이에요' : r.edit ? '고친 내용으로 보내기' : r.trouble ? '문제 알리기' : '제보 보내기'}</button></div>`;
}

/* 4. 제보 완료 */
function vSent() {
  const r = S.rep, x = r.sent, s = storeById(x.id) || { ...r.pick, status: 'check', log: [] }, near = Rules.usable(s) ? [] : Rules.recommend(DATA.stores, s.lat ? s : S.origin, { dist: 1000, words: [] }).top.filter(n => n.s.id !== s.id).slice(0, 2);
  const pay = ['결제', State.tell(State.judge(r))], eat = ['메뉴', [r.menu, r.price].filter(Boolean).join(' ')], at = ['위치', r.spot === 'yes' ? '맞다고 확인했어요' : r.spot ? '지도에 찍었어요' : ''];
  const mine = !r.trouble ? [pay, eat, at] : r.spot ? [at] : eat[1] ? [pay, eat] : [pay]; // 문제만 알렸으면 물어본 것만 보여 준다
  return `<div class="sent"><svg class="okm" viewBox="0 0 72 72" aria-hidden="true"><circle cx="36" cy="36" r="32"/><path d="M22 37l10 10 19-21"/></svg><h2>${r.was ? '제보를 고쳤어요' : '제보 고마워요'}</h2><p>${r.was ? '앞의 제보를 새 내용으로 바꿨어요.' : esc(x.text)}</p><div class="ch">${x.before === x.after ? '' : (x.before ? chip(x.before) + icon('next') : r.was ? '' : '<span class="st none">목록에 없던 곳</span>' + icon('next'))}${chip(x.after)}</div></div>
  ${near.length ? `<div class="sect"><h3>대신 여기는 어때요?</h3><small>${esc(s.name)}에서 가까운 순</small></div><div class="rows">${near.map(n => row(n.s, n.d)).join('')}</div>` : `<div class="list">${card({ s, d: dOf(s) })}</div>`}
  ${wasBox(r)}<section class="sentbox"><div><h3>내가 보낸 내용</h3><button data-act="edit">고치기</button></div><dl>${mine.map(([k, v]) => `<div><dt>${k}</dt><dd class="${v ? '' : 'none'}">${v ? esc(v) : '안 적었어요'}</dd></div>`).join('')}</dl></section>
  <div class="sendbar">${near.length ? '<button class="btn" data-act="tab" data-v="reco">다른 곳 추천받기</button>' : '<button class="btn" data-act="tab" data-v="find">가게 목록 보기</button>'}</div>
  <p class="oops">잘못 보냈나요? <button data-act="undo">제보 취소</button></p>`;
}
function vReport() {
  if (!S.rep) S.rep = newReport();
  const r = S.rep, k = r.step, one = r.trouble || r.known || r.mine; // 한 화면으로 끝나는 것은 단계를 보이지 않는다
  return `<header class="top rp"><div class="tt">${k === 2 || k === 3 || (k === 1 && (r.manual || r.known)) ? `<button class="bk" data-act="back" aria-label="이전">${icon('back')}</button>` : ''}<h1>${k === 4 ? '제보 완료' : r.trouble ? '문제 알리기' : '제보하기'}</h1>${one ? '' : `<span class="bar" role="img" aria-label="3단계 중 ${Math.min(k, 3)}단계">${[1, 2, 3].map(i => `<i class="${i < k ? 'on' : i === k ? 'now' : ''}"></i>`).join('')}</span>`}</div></header><main class="scr rps" id="scr">${r.edit ? '<div class="fixing"><span>보낸 제보를 고치는 중이에요. 다시 보내야 바뀌어요.</span><button data-act="again">그만두기</button></div>' : ''}${[vPick, vSpot, vResult, vSent][k - 1]()}</main>`;
}

/* 누르기 */
function choose(x, anew, read) {
  const r = S.rep, d = readDraft(), p = d && d.said ? d.p : null, here = storeById(x.id), m = anew || !here ? null : Mine.now(x), good = Rules.usable(x);
  const want = r.result || null, // 적은 문장의 결과는 guess가 읽은 뒤에 넣는다
    eat = p ? { menu: p.menu || '', price: p.price ? Rules.won(p.price) : '' } : {};
  S.open = false;
  if (m) { // 오늘 이미 알린 가게: 다르게 적었으면 수정 전과 후를, 아니면 알린 내용을 보여 준다
    const c = want && State.compare(m, { result: want, menu: p && p.menu, price: p && p.price });
    if (c && !c.same) { ACT.myedit(x.id); Object.assign(S.rep, { result: c.now.result, why: null, menu: c.now.menu, price: c.now.price ? Rules.won(c.now.price) : '' }); }
    else Object.assign(r, { mine: m, pick: x });
    render(); if (!read) guess(r, r.q, d && d.known); return;
  }
  const known = Boolean(here) && x.status !== 'check' && want !== (good ? 'no' : 'ok'), trouble = Boolean(here) && good && want === 'no'; // 이미 알려진 곳, 결제되는 곳이 안 됐다는 제보
  Object.assign(r, eat, { step: known ? 1 : trouble ? 3 : 2, pick: x, pos: x.lat ? { lat: x.lat, lon: x.lon } : null, move: !x.lat, spot: null, result: want, why: null, known, trouble, guess: read ? r.guess : '' });
  render(); if (!read) guess(r, r.q, d && d.known);
}
/* 한 줄 제보를 규칙이 먼저 읽고, 못 읽은 것만 Solar에 묻는다. 읽었으면 골라 두고 맞는지 묻고, 아니면 비워 둔다. 사용자가 이미 고른 것은 바꾸지 않는다 */
async function guess(r, q, known) {
  const text = q.trim(), stores = known || DATA.stores;
  if (!text || r.asked === text || !Rules.talks(text, stores)) return;
  const own = Rules.readReport(text, stores), { taste } = own, ask = Rules.needReport(text, stores);
  if (ask && !Share.needs('제보', text, known)) return;
  Object.assign(r, { asked: text, asking: ask });
  if (ask && (r.step === 3 || r.known)) render();
  const x = ask ? await Share.read('제보', text, known) : { result: own.result, menu: own.menu, price: own.price };
  r.asking = false;
  if (S.rep !== r || r.step === 4 || r.touched) return;
  const s = r.pick && storeById(r.pick.id), sure = x && (!ask || x.by === 'Solar') && x.result !== 'check' && !(taste && s && s.status === 'no'); // 안 된다고 알려진 곳은 맛있다는 말만으로 결제됐다고 보지 않는다
  if (x && !r.menu && x.menu) r.menu = x.menu;
  if (x && !r.price && x.price) r.price = Rules.won(x.price);
  if (x && r.manual && !r.pick && !r.name && x.name) r.name = x.name;
  if (sure) Object.assign(r, { result: x.result, guess: SAID[x.result] });
  if (sure && r.mine) { choose(r.pick, false, true); return; } // 오늘 알린 것과 다르면 수정 전과 후를 보여 준다
  if (r.known) { if (sure && x.result === (Rules.usable(r.pick) ? 'no' : 'ok')) choose(r.pick, true, true); else Share.redraw(); return; } // 알려진 것과 다른 결과로 읽었으면 이어서 묻는다
  if (r.step > 1 || r.manual) Share.redraw();
}
function startReport(id, result, anew) { S.rep = newReport(); S.rep.result = result || null; S.tab = 'report'; choose(storeById(id), anew); }
function repSpot(p) { const r = S.rep; if (!r || r.step !== 2) return; if (!r.move) { toast("위치가 다르면 아래 '위치가 달라요'를 눌러 주세요."); return; } r.pos = { lat: p.lat, lon: p.lon, moved: true }; render(); }
const toStep = (n, more) => { Object.assign(S.rep, { step: n }, more); render(); };
INPUT.rq = v => { S.rep.q = v; Places.load(); $('#rpbody').innerHTML = pickBody(); };
ACT.repcat = v => { Object.assign(S.rep, { cat: v, more: false, moreZero: false }); Places.load(); render(); const on = $('.rc [aria-pressed=true]'); if (on) on.scrollIntoView({ inline: 'center', block: 'nearest' }); };
/* 문제 알리기: 이미 결제되는 곳에서 안 됐을 때 이유만 묻고 바로 보낸다 */
ACT.trouble = () => { const r = S.rep; Object.assign(r, { known: false, trouble: true, step: 3, result: 'no', why: null, touched: true }); render(); };
ACT.nowok = () => { Object.assign(S.rep, { result: 'ok', touched: true }); choose(S.rep.pick, true); };
/* 위치가 달라요: 결제 여부는 묻지 않고 지도에서 찍은 위치만 보낸다 */
ACT.wrongspot = () => { const s = storeById(S.sel); S.rep = { ...newReport(), step: 2, pick: s, pos: s.lat ? { lat: s.lat, lon: s.lon } : null, move: true, trouble: true, result: 'check' }; S.tab = 'report'; S.open = false; render(); };
ACT.why = v => { Object.assign(S.rep, { why: v, touched: true }); render(); const b = $('.sendbar'); if (b) b.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }; // 보내기 단추가 가려져 있으면 보이게 한다
INPUT.nm = v => { S.rep.name = v; }; INPUT.ad = v => { S.rep.addr = v; }; 
const redoWas = () => { const el = $('#was'); if (el) el.outerHTML = wasBox(S.rep); }; // 글자를 적는 동안에는 이 칸만 바꾼다
INPUT.menu = v => { S.rep.menu = v; redoWas(); }; INPUT.price = v => { S.rep.price = v; redoWas(); };
FORM.manual = () => { const r = S.rep; if (!r.name.trim()) { toast('가게 이름을 적어 주세요.'); return; } choose({ id: 'n' + Date.now(), name: r.name.trim(), addr: r.addr.trim(), cat: r.kind, main: '', menus: [], lat: null, lon: null, check: '모름' }); };
ACT.repmore = v => { S.rep[v === 'zero' ? 'moreZero' : 'more'] = true; render(); };
ACT.pick = v => choose(storeById(v));
ACT.newshop = () => { const d = readDraft(); Object.assign(S.rep, { manual: true, name: d ? d.name : '' }); if (d) Share.lost(d.name); render(); guess(S.rep, S.rep.q); };
ACT.repkind = v => { S.rep.kind = S.rep.kind === v ? '' : v; render(); };
ACT.plan = v => { BOX.set('ticketPlan', [...BOX.get('ticketPlan').filter(x => x !== v), v]); toast('다녀오면 결과를 알려 주세요.'); render(); };
ACT.unplan = v => { BOX.set('ticketPlan', BOX.get('ticketPlan').filter(x => x !== v)); render(); };
ACT.planned = v => { const [result, id] = v.split(':'); startReport(id, result); };
ACT.yes = () => toStep(3, { spot: 'yes' });
ACT.notspot = () => { S.rep.move = true; render(); };
ACT.nospot = () => toStep(3, { spot: null });
ACT.here = () => { S.rep.spot = 'new'; if (S.rep.trouble) ACT.send(); else toStep(3); };
ACT.res = v => { Object.assign(S.rep, { result: v, why: null, touched: true, guess: '' }); render(); };
ACT.eat = v => { const m = S.rep.pick.menus.find(x => x.name === v), on = S.rep.menu === v; S.rep.menu = on ? '' : v; S.rep.price = !on && m && m.price ? Rules.won(m.price) : ''; render(); };
ACT.back = () => {
  const r = S.rep;
  if (r.step === 3 && !r.trouble) toStep(2, { move: !r.pick.lat && !(r.pos && r.pos.moved) });
  else if (r.pick) S.rep = { ...newReport(), q: r.q, cat: r.cat, more: r.more, moreZero: r.moreZero, manual: r.manual, name: r.name, addr: r.addr, kind: r.kind }; // 가게를 다시 고르면 앞에서 고른 답은 버린다
  else r.manual = false;
  render();
};
ACT.again = () => { S.rep = newReport(); render(); };
ACT.send = async () => {
  const r = S.rep, x = r.pick; if (!r.result || r.wait || (r.trouble && r.result === 'no' && !r.why)) return;
  if (r.edit && r.was && State.compare(r.was, nowOf(r)).same && (r.was.menu || '') === r.menu.trim() && (r.was.why || null) === nowOf(r).why && r.was.spot === r.spot) { toast('바뀐 내용이 없어요.'); return; }
  const known = storeById(r.edit ? r.sent.id : x.id), price = Number(String(r.price).replace(/[^0-9]/g, '')) || null;
  r.wait = true; render();
  try {
    const out = await Share.send({ store: known ? known.id : null, name: x.name, addr: x.addr || '', cat: x.cat || '', result: r.result, why: r.why, menu: r.menu.trim(), price, spot: r.spot === 'new' ? { lat: r.pos.lat, lon: r.pos.lon } : r.spot, replace: r.edit, ...(r.asked && r.why !== 'kiosk' && { said: r.asked }) }); // said: 고른 답과 함께 예문으로 모을 문장
    BOX.set('ticketPlan', BOX.get('ticketPlan').filter(v => v !== x.id));
    Mine.add({ id: out.id, result: out.result, why: out.why || null, menu: r.menu.trim(), price, spot: r.spot, pos: r.spot === 'new' ? { lat: r.pos.lat, lon: r.pos.lon } : null, day: today() });
    Object.assign(r, { step: 4, edit: null, price: price ? Rules.won(price) : '', sent: { no: out.id, id: out.store, before: out.before, after: out.after, text: State.say(out) } });
  } catch (e) { toast(e.message); }
  r.wait = false; render();
};
ACT.edit = () => { const r = S.rep; toStep(3, { edit: r.sent.no, trouble: false, was: nowOf(r) }); };
ACT.undo = async () => {
  try { await Share.undo(S.rep.sent.no); S.rep = newReport(); toast('제보를 취소했어요.'); } catch (e) { toast(e.message); }
  render();
};
/* 가게 화면과 제보 첫 화면에서 내 제보를 고치거나 취소한다 */
ACT.myedit = id => {
  const s = storeById(id), m = s && Mine.of(s); if (!m) return;
  S.rep = { ...newReport(), step: 3, pick: s, pos: m.pos ? { ...m.pos, moved: true } : s.lat ? { lat: s.lat, lon: s.lon } : null, spot: m.spot, result: m.why === 'kiosk' ? 'no' : m.result, why: m.why || null, menu: m.menu, price: m.price ? Rules.won(m.price) : '', edit: m.id, was: m, sent: { no: m.id, id } };
  S.tab = 'report'; S.open = false; render();
};
ACT.myundo = async (v, b) => {
  b.disabled = true;
  try { await Share.undo(Number(v)); if (S.rep && (S.rep.sent || S.rep.mine)) S.rep = newReport(); toast('제보를 취소했어요.'); } catch (e) { b.disabled = false; toast(e.message); }
  render();
};
