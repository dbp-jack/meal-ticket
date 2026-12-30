// watch.js: 만든 사람만 보는 모니터링 자료. 가게 상태, 검토할 제보, 사용 횟수를 모은다. 누가 보냈는지는 번호로만 구분한다
const crypto = require('node:crypto');
const R = require('../src/rules.js'), State = require('../src/state.js'), { queue } = require('./mail.js');
const LOCK = require('./watch-lock.js'); // 링크에 든 열쇠를 되돌릴 수 없게 바꾼 값. 열쇠는 저장소와 서버 어디에도 없다

const DAYS = 14, REAL = /@bizzeropay\.com$/i;
const opens = (key, lock = LOCK) => {
  const want = Buffer.from(lock, 'hex'), got = crypto.createHash('sha256').update(String(key || '')).digest();
  return want.length === 32 && crypto.timingSafeEqual(got, want);
};
const back = (day, n) => new Date(Date.parse(day + 'T00:00:00Z') - n * 86400000).toISOString().slice(0, 10);

async function watch(lunch) {
  const { stores, events, note } = await lunch.now(), today = lunch.day(), from = back(today, DAYS - 1), [used, learned] = await Promise.all([lunch.db.used(from), lunch.learn.list().catch(e => { console.error('못 읽은 말을 불러오지 못함', e.code || e.name); return { rows: [], read: 0, words: [], failed: true }; })]); // 이 목록이 없어도 검토는 할 수 있어야 한다
  const off = new Map(events.filter(e => e.type === 'cancel').map(e => [e.ref, e.via])), store = id => stores.find(s => s.id === id), people = new Map();
  const nth = who => people.get(who) || people.set(who, people.size + 1).get(who);
  const lines = events.filter(e => e.type === 'report').map(e => {
    const s = store(e.store), n = note.get(e.id) || {};
    return { id: e.id, at: e.at || null, day: e.day, store: e.store, name: s ? s.name : e.data.shop ? e.data.shop.name : '목록에서 빠진 가게', result: e.data.result, said: State.tell(e.data), via: e.via, review: Boolean(e.data.review),
      who: e.data.review ? 0 : nth(e.who), fresh: Boolean(n.fresh), before: n.before || null, after: n.after || null, off: !off.has(e.id) ? '' : off.get(e.id) === '검토' ? '검토에서 뺌' : '보낸 사람이 취소함' };
  });
  const said = lines.filter(x => !x.review), live = said.filter(x => !x.off);

  // 검토할 곳: 되던 곳이 안 된다는 제보, 안 되던 곳이 된다는 제보, 한 명만 된다고 알린 곳 차례
  const review = stores.map(s => {
    const due = s.due || [], list = due.length ? live.filter(x => due.includes(x.id)) : s.status === 'one' ? live.filter(x => x.store === s.id) : [];
    return { id: s.id, name: s.name, status: s.status, last: s.last, kind: !list.length ? '' : !due.length ? 'first' : list[0].result === 'no' ? 'trouble' : 'back', list };
  }).filter(x => x.kind).sort((a, b) => ['trouble', 'back', 'first'].indexOf(a.kind) - ['trouble', 'back', 'first'].indexOf(b.kind));

  const count = (day, what) => (used.find(u => u.day === day && u.what === what) || { n: 0 }).n, last = (...what) => used.filter(u => what.includes(u.what)).map(u => new Date(u.last).toISOString()).sort().pop() || null;
  const days = Array.from({ length: DAYS }, (_, i) => back(today, i)).map(day => {
    const all = said.filter(x => x.day === day), n = what => count(day, what);
    return { day, visit: n('visit'), web: n('web'), bot: n('bot'), look: n('look'), miss: n('miss'), solar: n('solar'), slow: n('slow'), report: all.length, trouble: all.filter(x => x.result === 'no' || /키오스크/.test(x.said)).length };
  });
  const mails = events.filter(e => e.type === 'mail'), sent = mails.filter(e => e.data.step === 'sent').pop(), tried = mails[mails.length - 1], mode = REAL.test(process.env.MAIL_TO || '') ? 'real' : 'test';
  const nameOf = x => (store(x.id) || { name: '목록에서 빠진 가게' }).name;
  return {
    now: new Date().toISOString(), today,
    review, learned,
    done: lines.filter(x => x.review && !x.off).slice(-10).reverse(),
    service: {
      web: { last: last('visit', 'web'), fail: count(today, 'fail'), failed: last('fail') },
      bot: { on: Boolean(process.env.DISCORD_PUBLIC_KEY), last: [last('bot', 'look'), ...said.filter(x => x.via === '런치봇' && x.at).map(x => new Date(x.at).toISOString())].filter(Boolean).sort().pop() || null },
      solar: { on: Boolean(process.env.UPSTAGE_API_KEY), last: last('solar'), slow: count(today, 'slow') },
      mail: { on: Boolean(process.env.RESEND_API_KEY && process.env.MAIL_TO), mode, sent: sent ? { at: sent.at || null, day: sent.day, stores: sent.data.items.map(nameOf) } : null, failed: Boolean(tried && tried.data.step === 'failed'), wait: queue(stores, events, mode).map(x => x.name) },
    },
    days,
    recent: said.slice(-30).reverse(),
    stores: stores.map(s => ({ id: s.id, name: s.name, cat: s.cat, status: s.status, zero: R.zeroOnly(s), when: R.when(s), n: live.filter(x => x.store === s.id).length })),
  };
}

module.exports = { opens, watch };
