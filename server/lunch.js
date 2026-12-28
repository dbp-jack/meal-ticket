// lunch.js: 제보를 받고, 취소하고, 가게의 지금 상태를 알려 준다. 웹과 런치봇이 함께 쓴다
const crypto = require('node:crypto');
const R = require('../src/rules.js'), State = require('../src/state.js'), DATA = require('../src/data.js');
const { cleanName, cleanMenu, noIds } = require('./clean.js');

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
    const events = await db.all();
    return { ...State.replay(DATA.stores, events), events, rev: events.length ? events[events.length - 1].id : 0 };
  };
  const open = r => ({ rev: r.rev, day: day(), stores: State.open(r.stores) });
  const mine = (events, id, who) => events.find(e => e.id === Number(id) && e.type === 'report' && e.who === who && !events.some(c => c.type === 'cancel' && c.ref === e.id));

  // 제보: 내용을 확인하고, 기록으로 쌓고, 상태를 다시 계산한다. 적은 글은 저장하지 않고 항목만 남긴다
  async function report(x, who, via) {
    if (!['ok', 'no', 'check'].includes(x.result)) return { error: '결제 결과를 골라 주세요.' };
    const r = await now(), today = day(), sent = r.events.filter(e => e.type === 'report' && e.day === today);
    if (sent.length >= LIMIT.all || sent.filter(e => e.who === who).length >= LIMIT.who) return { error: '오늘은 제보를 더 받을 수 없어요. 내일 다시 알려 주세요.' };
    const old = x.replace ? mine(r.events, x.replace, who) : null;
    if (x.replace && !old) return { error: '내가 보낸 제보만 고칠 수 있어요.' };
    const spot = x.spot === 'yes' ? 'yes' : x.spot ? spotOf(x.spot) : null;
    if (x.spot && !spot) return { error: '캠퍼스에서 2km 안의 위치만 알릴 수 있어요.' };

    let s = x.store ? r.stores.find(v => v.id === x.store) : null, shop = null;
    if (x.store && !s) return { error: '가게를 찾지 못했어요. 새로고침해 주세요.' };
    if (!s) {
      const name = cleanName(x.name), at = spot && spot !== 'yes' ? spot : null;
      if (!name) return { error: '가게 이름을 적어 주세요.' };
      // 이름이 같고 가까운 가게가 이미 있으면 그 가게에 더한다
      s = r.stores.find(v => [v.name, ...v.alias].some(a => State.plain(a) === State.plain(name)) && (!v.lat || !at || R.meters(v, at) <= 150));
      if (!s) shop = { name, addr: noIds(x.addr).slice(0, 60), ...at };
    }
    if (s && s.fresh) shop = { name: s.name, addr: s.addr, lat: s.lat, lon: s.lon };

    const price = Math.round(Number(x.price));
    const data = { result: x.result, menu: cleanMenu(x.menu), price: price >= 500 && price <= 100000 ? price : null, spot, ...(shop && { shop }) };
    const one = { type: 'report', store: s ? s.id : 'n' + crypto.randomUUID().slice(0, 8), who, via, day: today, data };
    const undo = old ? [{ type: 'cancel', store: old.store, ref: old.id, who, via, day: today, data: {} }] : [];
    const id = Math.max(...await db.add([...undo, one])), next = await now();
    return { id, ...next.note.get(id), state: open(next) };
  }

  // 취소: 지우지 않고 '취소함'을 쌓은 뒤 다시 계산한다. 보낸 사람만 할 수 있다
  async function cancel(id, who, via) {
    const e = mine((await now()).events, id, who);
    if (!e) return { error: '내가 보낸 제보만 취소할 수 있어요.' };
    try { await db.add([{ type: 'cancel', store: e.store, ref: e.id, who, via, day: day(), data: {} }]); }
    catch (x) { if (x.code !== '23505') throw x; } // 거의 동시에 두 번 누른 경우
    const next = await now(), s = next.stores.find(v => v.id === e.store);
    return { store: e.store, name: s ? s.name : e.data.shop.name, after: s ? s.status : null, state: open(next) };
  }

  return { state: async () => open(await now()), now, report, cancel, db, day };
}

module.exports = { makeLunch, whoOf, dayOf };
