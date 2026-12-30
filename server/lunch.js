// lunch.js: 제보를 받고, 취소하고, 가게의 지금 상태를 알려 준다. 웹과 런치봇이 함께 쓴다
const crypto = require('node:crypto');
const R = require('../src/rules.js'), Names = require('../src/names.js'), State = require('../src/state.js'), Ask = require('../src/ask.js'), DATA = require('../src/data.js');
const { cleanName, cleanMenu, noIds } = require('./clean.js'), { makeLearn } = require('./learn.js');

const PLACES = Names.places(require('../app/places.json')), CATS = ['한식', '분식', '중식', '일식', '양식', '패스트푸드', '베이커리', '편의점', '카페', '기타'];
const LIMIT = { who: 30, all: 500 }; // 하루에 받는 제보 수: 한 사람, 전체
const dayOf = now => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Seoul' }).format(now);

// 브라우저의 임의 값이나 디스코드 사용자 번호를 비밀값과 섞어 되돌릴 수 없게 바꾼다. 원래 값은 저장하지 않는다
function whoOf(kind, id) {
  if (!process.env.LUNCH_SECRET) throw new Error('LUNCH_SECRET 없음');
  return crypto.createHmac('sha256', process.env.LUNCH_SECRET).update(kind + ':' + id).digest('hex').slice(0, 32);
}

// 지도에서 찍은 곳. 캠퍼스에서 2km 안만 받는다
function spotOf(p) {
  const at = { lat: Number(p.lat), lon: Number(p.lon) };
  return R.meters(at, DATA.campus) <= 2000 ? { lat: +at.lat.toFixed(6), lon: +at.lon.toFixed(6) } : null;
}

function makeLunch(db, clock = () => new Date()) {
  const day = () => dayOf(clock());
  const now = async () => {
    const [events, words] = await Promise.all([db.all(), db.words().catch(() => [])]), { stores, note } = State.replay(DATA.stores, events), named = Names.nick(stores, words);
    Ask.ready(named, words); // 배운 말과 가게 이름을 규칙에 알려 준다
    return { stores: named, note, events, words, rev: events.length ? events[events.length - 1].id : 0 };
  };
  const open = r => ({ rev: r.rev, day: day(), stores: State.open(r.stores), words: r.words.map(({ word, means }) => ({ word, means })) });
  // 아는 가게와 1.5km 안 음식점을 캠퍼스에서 가까운 순으로 함께 준다
  const shops = async () => { const r = await now(), places = Names.nick(PLACES, r.words); return { stores: r.stores, words: r.words, all: Ask.all(r.stores, places, DATA.campus), find: id => r.stores.find(s => s.id === id) || knownAs(r.stores, places.find(p => p.id === id)) }; };
  // 목록의 음식점이 그 사이 제보로 등록됐으면 등록된 가게를 준다
  const knownAs = (stores, p) => p && (stores.find(s => Names.same(p, s, R.meters)) || p);
  // 취소할 내 제보: 같은 가게에 같은 결과로 여러 번 보냈으면 모두 찾는다. 한 번만 세는 제보라 취소도 한 번에 한다
  const mine = (events, id, who) => {
    const live = events.filter(e => e.type === 'report' && e.who === who && !events.some(c => c.type === 'cancel' && c.ref === e.id)), e = live.find(x => x.id === Number(id));
    return e ? live.filter(x => x.store === e.store && x.data.result === e.data.result) : [];
  };
  const undo = (list, who, via) => list.map(e => ({ type: 'cancel', store: e.store, ref: e.id, who, via, day: day(), data: {} }));

  // 제보: 내용을 확인하고, 기록으로 쌓고, 상태를 다시 계산한다. 적은 글은 저장하지 않고 항목만 남긴다
  async function report(x, who, via) {
    if (!['ok', 'no', 'check'].includes(x.result)) return { error: '결제 결과를 골라 주세요.' };
    const r = await now(), today = day(), sent = r.events.filter(e => e.type === 'report' && e.day === today);
    if (sent.length >= LIMIT.all || sent.filter(e => e.who === who).length >= LIMIT.who) return { error: '오늘은 제보를 더 받을 수 없어요. 내일 다시 알려 주세요.' };
    const old = x.replace ? mine(r.events, x.replace, who) : [];
    if (x.replace && !old.length) return { error: '내가 보낸 제보만 고칠 수 있어요.' };
    const spot = x.spot === 'yes' ? 'yes' : x.spot ? spotOf(x.spot) : null;
    if (x.spot && !spot) return { error: '캠퍼스에서 2km 안의 위치만 알릴 수 있어요.' };

    let s = x.store ? r.stores.find(v => v.id === x.store) || knownAs(r.stores, PLACES.find(p => p.id === x.store)) : null, shop = null;
    if (x.store && !s) return { error: '가게를 찾지 못했어요. 새로고침해 주세요.' };
    if (s && s.place) { shop = { name: s.name, addr: s.addr, lat: s.lat, lon: s.lon, cat: s.cat }; s = null; }
    else if (!s) {
      const name = cleanName(x.name), at = spot && spot !== 'yes' ? spot : null;
      if (!name) return { error: '가게 이름을 적어 주세요.' };
      // 이름이 같고 가까운 가게가 이미 있으면 그 가게에 더한다
      s = r.stores.find(v => [v.name, ...v.alias].some(a => Names.plain(a) === Names.plain(name)) && (!v.lat || !at || R.meters(v, at) <= 150));
      if (!s) shop = { name, addr: noIds(x.addr).slice(0, 60), ...at, ...(CATS.includes(x.cat) && { cat: x.cat }) };
    }
    if (s && s.fresh) shop = { name: s.name, addr: s.addr, lat: s.lat, lon: s.lon, cat: s.cat };

    const price = Math.round(Number(x.price));
    const { result, why } = State.judge(x);
    const data = { result, ...(why && { why }), menu: cleanMenu(x.menu), price: price >= 500 && price <= 100000 ? price : null, spot, ...(shop && { shop }) };
    const one = { type: 'report', store: s ? s.id : 'n' + crypto.randomUUID().slice(0, 8), who, via, day: today, data };
    const id = Math.max(...await db.add([...undo(old, who, via), one])), next = await now();
    return { id, ...next.note.get(id), state: open(next) };
  }

  // 취소: 지우지 않고 '취소함'을 쌓은 뒤 다시 계산한다. 보낸 사람만 할 수 있다
  async function cancel(id, who, via) {
    const all = mine((await now()).events, id, who), [e] = all;
    if (!e) return { error: '내가 보낸 제보만 취소할 수 있어요.' };
    try { await db.add(undo(all, who, via)); }
    catch (x) { if (x.code !== '23505') throw x; } // 거의 동시에 두 번 누른 경우
    const next = await now(), s = next.stores.find(v => v.id === e.store);
    return { store: e.store, name: s ? s.name : e.data.shop.name, after: s ? s.status : null, state: open(next) };
  }

  // 검토: 모니터링 화면에서 정한다. ok와 no는 결제 상태를 정하고, undo는 검토 하나를 되돌리고, skip은 잘못 온 제보를 뺀다
  async function review({ act, store, id }) {
    const { events, stores } = await now(), by = '검토', off = new Set(events.filter(e => e.type === 'cancel').map(e => e.ref));
    if (act === 'ok' || act === 'no') {
      if (!stores.some(s => s.id === store)) return { error: '가게를 찾지 못했어요. 새로고침해 주세요.' };
      await db.add([{ type: 'report', store, who: by, via: by, day: day(), data: { result: act, review: true } }]);
      return {};
    }
    const e = events.find(x => x.type === 'report' && x.id === Number(id) && !off.has(x.id)), was = e && Boolean(e.data.review);
    const list = act === 'undo' && was ? [e] : act === 'skip' && e && !was ? mine(events, e.id, e.who) : [];
    if (!list.length) return { error: '이미 처리했거나 없는 기록이에요.' };
    try { await db.add(undo(list, by, by)); }
    catch (x) { if (x.code !== '23505') throw x; }
    return {};
  }

  // 사용 횟수: 날짜와 종류마다 숫자만 더한다. 누가 썼는지는 남기지 않는다. 세지 못해도 하던 일은 그대로 한다
  async function count(...what) {
    try { for (const w of what.filter(Boolean)) await db.count(day(), w); }
    catch (e) { console.error('횟수를 세지 못함', e.code || e.name); }
  }

  // 이 가게에 남아 있는 내 마지막 제보
  const last = async (store, who) => {
    const events = await db.all(), off = new Set(events.filter(e => e.type === 'cancel').map(e => e.ref));
    return events.filter(e => e.type === 'report' && e.who === who && e.store === store && !off.has(e.id)).pop() || null;
  };

  const me = { state: async () => open(await now()), now, shops, report, cancel, review, count, last, db, day };
  me.learn = makeLearn(me); // 못 읽은 말을 모으고 배우는 부분
  return me;
}

// 저장소가 늦을 때 쓰는 처음 목록
let base = null;
const first = () => base || (base = { stores: DATA.stores, words: [], all: Ask.all(DATA.stores, PLACES, DATA.campus), find: id => DATA.stores.find(s => s.id === id) || PLACES.find(p => p.id === id) });

module.exports = { makeLunch, whoOf, dayOf, first };
