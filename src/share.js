/* share.js: 제보를 저장 서버와 주고받는다. 내 컴퓨터에서 서버 없이 열면 이 브라우저에만 저장한다 */
const FIRST = JSON.parse(JSON.stringify(DATA.stores));
/* 이 브라우저에 남기는 것: 가 볼게요 목록, 같은 사람인지 알 임의 값, 내가 보낸 제보, 서버 없이 쓸 때의 제보. 이름은 저장하지 않는다 */
const BOX = {
  mem: {},
  get(k) { try { return JSON.parse(localStorage.getItem(k) || '[]'); } catch (e) { return this.mem[k] || []; } },
  set(k, v) { this.mem[k] = v; try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* 저장이 막힌 브라우저 */ } },
};
/* 이 브라우저에서 보낸 제보. 쌓인 기록에 아직 남아 있는 것만 내 제보로 본다 */
const Mine = {
  of(s) { return [...BOX.get('ticketMine')].reverse().find(m => (s.log || []).some(e => e.id === m.id && e.res === m.result)) || null; },
  now(s) { const m = this.of(s); return m && m.day === today() ? m : null; }, // 오늘 알린 것
  add(m) { BOX.set('ticketMine', [...BOX.get('ticketMine'), m].slice(-50)); },
  text(m) { return State.tell(m); },
};
const today = () => new Date(Date.now() + 9 * 36e5).toISOString().slice(0, 10);
const typing = () => /^(INPUT|TEXTAREA)$/.test((document.activeElement || {}).tagName);

const Share = {
  on: true,
  home: !/^https?:$/.test(location.protocol) || /^(localhost|127\.0\.0\.1)$/.test(location.hostname),
  url: location.hostname.endsWith('github.io') ? 'https://meal-ticket-opal.vercel.app' : '',
  rev: -1,
  words: [], // 못 읽은 말에서 배운 것. 서버가 가게 목록과 함께 준다
  later: false,

  note(text) { $('.note').textContent = `${text} 제보자 이름은 저장하지 않아요.`; },
  key() {
    let [k] = BOX.get('ticketKey');
    if (!k) { k = Array.from(crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2, '0')).join(''); BOX.set('ticketKey', [k]); }
    return k;
  },
  async call(name, body) {
    let r;
    try { r = await fetch(`${this.url}/api/${name}`, body ? { method: 'POST', headers: { 'content-type': 'application/json', 'x-lunch-key': this.key() }, body: JSON.stringify(body) } : {}); }
    catch (e) { throw new Error('서버에 연결하지 못했어요. 잠시 뒤 다시 눌러 주세요.'); }
    const out = await r.json().catch(() => ({ error: '처리하지 못했어요. 잠시 뒤 다시 눌러 주세요.' }));
    if (out.error) throw new Error(out.error);
    return out;
  },

  /* 서버에 뜻을 물어볼 문장인지: 규칙이 못 읽은 제보와 추천 질문만 보낸다 */
  needs(kind, text, stores = DATA.stores) { return this.on && text.length <= 100 && (kind === '추천' ? Rules.needCondition(text) : Rules.needReport(text, stores)); },
  /* 답이 없거나 늦으면 null이다. 그때 추천은 규칙으로 읽고, 제보는 결과를 정하지 않고 사용자에게 묻는다 */
  async read(kind, text, stores = DATA.stores) {
    if (!this.needs(kind, text, stores)) return null;
    try { return await Promise.race([this.call('read', { kind, text }), new Promise(go => setTimeout(go, 7000, null))]); } catch (e) { return null; }
  },

  /* 목록에서 찾지 못한 가게 이름을 알린다. 별명을 배우는 데 쓴다 */
  lost(name) { if (this.on && name) this.call('read', { kind: '가게', text: name.slice(0, 40) }).catch(() => {}); },

  /* 날짜별 사용 횟수를 센다. 쓴 사람은 남기지 않고, 세지 못해도 화면은 그대로 쓴다 */
  tick(...what) { if (this.on && this.rev >= 0) this.call('tick', { what: what.filter(Boolean) }).catch(() => {}); },

  /* 받은 상태로 가게 목록을 바꾼다. 지난 추천 답에 있는 가게도 새 상태를 보여 준다 */
  take(state) {
    const words = state.words || this.words;
    if (state.rev < this.rev || (state.rev === this.rev && JSON.stringify(words) === JSON.stringify(this.words))) return false;
    Object.assign(this, { rev: state.rev, words });
    DATA.stores.splice(0, DATA.stores.length, ...state.stores);
    Places.tell(); Ask.ready(DATA.stores, words);
    for (const t of S.log) if (t.res) { for (const x of ['top', 'left', 'far', 'maybe', 'zero', 'items', 'instead'].flatMap(k => t.res[k] || [])) x.s = storeById(x.s.id) || x.s; if (t.res.lost) t.res.lost = t.res.lost.map(s => storeById(s.id) || s); }
    return true;
  },
  /* 글자를 적는 중이면 다 적은 뒤에 다시 그린다 */
  redraw() { this.later = typing(); if (!this.later) render(); },
  async pull(first) {
    if (!this.on || (document.hidden && !first)) return;
    try {
      const state = await this.call('state');
      if (!this.on) return;
      this.note('제보는 모두 함께 봐요.');
      if (this.take(state)) this.redraw();
    }
    catch (e) { this.note(this.rev < 0 ? '지금은 서버에 연결되지 않아 처음 목록을 보여 드려요.' : '서버와 연결이 잠시 끊겨 마지막으로 받은 목록을 보여 드려요.'); }
  },

  /* 서버 없이 쓸 때: 이 브라우저에 쌓고 같은 규칙으로 계산한다 */
  keep(list) {
    BOX.set('ticketEvents', list);
    const r = State.replay(FIRST, list);
    this.take({ rev: list.length, stores: r.stores });
    return r.note;
  },
  async send(x) {
    if (this.on) { const r = await this.call('report', x); this.take(r.state); return r; }
    const list = this.off(BOX.get('ticketEvents'), x.replace), id = list.length + 1, s = x.store ? storeById(x.store) : null;
    const { result, why } = State.judge(x), shop = s && !s.fresh && !s.place ? {} : { shop: s ? { name: s.name, addr: s.addr, lat: s.lat, lon: s.lon, cat: s.cat } : { name: x.name, addr: x.addr, cat: x.cat, ...(x.spot && x.spot !== 'yes' ? x.spot : {}) } };
    list.push({ id, type: 'report', store: s && !s.place ? s.id : 'n' + id, who: 'me', via: '웹', day: today(), data: { result, ...(why && { why }), menu: x.menu, price: x.price, spot: x.spot, ...shop } });
    return { id, ...this.keep(list).get(id) };
  },
  /* 취소를 더한 목록. 같은 가게에 같은 결과로 여러 번 보냈으면 함께 취소한다 */
  off(list, id) {
    const live = list.filter(e => e.type === 'report' && !list.some(c => c.ref === e.id)), e = live.find(x => x.id === id);
    const all = e ? live.filter(x => x.store === e.store && x.data.result === e.data.result) : [];
    return [...list, ...all.map((x, i) => ({ id: list.length + 1 + i, type: 'cancel', ref: x.id }))];
  },
  async undo(id) {
    if (this.on) { const r = await this.call('cancel', { id }); this.take(r.state); return; }
    this.keep(this.off(BOX.get('ticketEvents'), id));
  },

  /* 런치봇이 연 주소를 이어 간다: ?q=찾는 말, ?store=가게, ?report=가게, ?spot=위치를 찍을 가게, ?new=새 가게 이름, ?tab=report는 제보 화면 */
  async link() {
    const q = new URLSearchParams(location.search), id = q.get('store') || q.get('report') || q.get('spot');
    if (/^p/.test(id || '')) await Promise.race([Places.load(), pause(3000)]); // 결제 제보가 없는 음식점
    const more = () => ({ result: ['ok', 'no', 'check'].find(k => k === q.get('result')) || null, menu: q.get('menu') || '', price: q.get('price') ? Rules.won(q.get('price')) : '' });
    if (id && !storeById(id)) toast('가게를 찾지 못했어요.');
    else if (q.get('store')) ACT.open(id);
    else if (q.get('spot')) { S.sel = id; ACT.wrongspot(); }
    else if (q.get('report')) { const m = more(); startReport(id, m.result); Object.assign(S.rep, m); render(); }
    if (q.get('new')) { S.tab = 'report'; S.rep = { ...newReport(), manual: true, name: q.get('new'), ...more() }; render(); }
    if (q.get('tab') === 'report') ACT.tab('report');
    if (q.get('find')) { ACT.tab('find'); S.q = q.get('find').slice(0, 40); render(); if (!Places.raw.length) Places.load().then(() => render()); }
    if (q.get('q')) { const go = () => ask(q.get('q')); if (q.get('here')) ACT.locate(null, null, go); else go(); }
    if (location.search) history.replaceState(null, '', location.pathname);
  },
  async start() {
    Ask.ready(DATA.stores);
    /* 새 상태를 받은 뒤에 링크를 이어 간다. 서버가 느리면 2.5초만 기다린다 */
    await Promise.race([this.pull(true), new Promise(go => setTimeout(go, 2500))]);
    if (this.home && this.rev < 0) { this.on = false; this.note('제보는 이 브라우저에만 저장돼요.'); this.keep(BOX.get('ticketEvents')); this.redraw(); }
    this.link();
    if (!this.on) return;
    if (this.rev >= 0 && BOX.get('ticketDay')[0] !== today()) { BOX.set('ticketDay', [today()]); this.tick('visit'); } // 한 기기는 하루에 한 번만 센다
    /* 쓰는 동안에는 1분마다 새 제보를 받는다. 5분 동안 만지지 않으면 쉰다 */
    let used = Date.now();
    for (const t of ['pointerdown', 'keydown']) document.addEventListener(t, () => { used = Date.now(); });
    setInterval(() => { if (Date.now() - used < 300000) this.pull(); }, 60000);
    document.addEventListener('visibilitychange', () => this.pull());
  },
};
document.addEventListener('focusout', () => { if (Share.later) setTimeout(() => Share.redraw(), 200); });
