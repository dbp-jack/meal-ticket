// test-watch.js: 문제 제보의 검토, 모니터링 자료, 열쇠, 사용 횟수 검사. 사용법: node server/test-watch.js
// 진짜 DB는 쓰지 않는다. 기억 속에만 쌓았다가 끝나면 사라진다
process.env.LUNCH_SECRET = 'test-only'; process.env.MAIL_TO = 'me@example.com';
const M = require('module'), load = M._load, crypto = require('node:crypto'), fs = require('fs'), path = require('path');
M._load = (name, ...a) => name.startsWith('@neondatabase/') ? {} : name === '@vercel/functions' ? { waitUntil: p => p } : load(name, ...a);
const { makeLunch, whoOf } = require('./lunch.js'), { queue } = require('./mail.js'), { opens, watch } = require('./watch.js'), { wrap } = require('./db.js'), web = require('./web.js'), DATA = require('../src/data.js');

let good = 0, bad = 0;
const ok = (name, pass, more = '') => { if (pass) good++; else bad++; console.log(`${pass ? '통과' : '실패'} | ${name}${pass ? '' : ' | ' + JSON.stringify(more)}`); };
const same = (name, a, b) => ok(name, JSON.stringify(a) === JSON.stringify(b), { 나온값: a, 기대값: b });

function memory() {
  const rows = [], counts = [];
  return { rows, counts, all: async () => rows.map(r => ({ ...r })),
    add: async list => {
      for (const x of list) if (x.type === 'cancel' && rows.some(r => r.type === 'cancel' && r.ref === x.ref)) throw Object.assign(new Error('이미 있음'), { code: '23505' });
      return list.map(x => { rows.push({ ref: null, store: null, who: null, via: null, at: '2026-12-29T03:00:00Z', ...x, id: rows.length + 1 }); return rows.length; });
    },
    count: async (day, what) => { const c = counts.find(x => x.day === day && x.what === what); if (c) c.n++; else counts.push({ day, what, n: 1, last: '2026-12-29T03:00:00Z' }); },
    used: async from => counts.filter(c => c.day >= from) };
}
const start = () => { const t = { at: new Date('2026-12-29T03:00:00Z') }, db = memory(); return { t, db, lunch: makeLunch(db, () => t.at) }; };
const [a, b, c] = ['a', 'b', 'c'].map(x => whoOf('web', x)), one = async (lunch, id) => (await lunch.state()).stores.find(s => s.id === id);

(async () => {
  // 1. 문제 이유
  { const { lunch, db } = start();
    const r = await lunch.report({ store: 's02', result: 'no', why: 'deny' }, a, '웹'), s = await one(lunch, 's02');
    same('이유를 함께 남긴다', [r.after, r.why, s.log[s.log.length - 1].text], ['check', 'deny', '비플페이 결제 안 됨, 안 받는다고 함']);
    const k = await lunch.report({ store: 's07', result: 'no', why: 'kiosk' }, a, '웹'); same('키오스크에서만 안 된 것은 상태를 바꾸지 않는다', [k.result, k.after, (await one(lunch, 's07')).status], ['check', 'ok', 'ok']);
    for (const why of ['constructor', '__proto__', '<b>', 7, null]) await lunch.report({ store: 's19', result: 'no', why }, b, '웹');
    ok('모르는 이유는 저장하지 않는다', db.rows.filter(x => x.store === 's19').every(x => !('why' in x.data)), db.rows.map(x => x.data)); }

  // 2. 검토
  { const { lunch } = start(), due = async id => ((await lunch.now()).stores.find(s => s.id === id).due || []).length;
    await lunch.report({ store: 's02', result: 'no', why: 'fail' }, a, '웹'); same('되던 곳이 안 됐다는 제보는 검토를 기다린다', [(await one(lunch, 's02')).status, await due('s02')], ['check', 1]);
    await lunch.report({ store: 's02', result: 'no' }, b, '웹'); same('두 명째도 함께 기다린다', [(await one(lunch, 's02')).status, await due('s02')], ['no', 2]);
    await lunch.review({ act: 'ok', store: 's02' }); const s = await one(lunch, 's02'); same('결제되는 곳으로 정하면 다시 추천한다', [s.status, s.no, s.mixed, await due('s02')], ['ok', 0, false, 0]);
    ok('검토는 결제 확인일을 바꾸지 않고 기록에 남는다', s.last === DATA.stores.find(x => x.id === 's02').last && s.log[s.log.length - 1].text === '검토: 결제되는 곳으로 확인', s);
    same('검토한 뒤에 온 문제는 처음부터 다시 센다', (await lunch.report({ store: 's02', result: 'no' }, a, '웹')).after, 'check');
    await lunch.review({ act: 'no', store: 's02' }); same('안 되는 곳으로 정할 수 있다', [(await one(lunch, 's02')).status, await due('s02')], ['no', 0]);
    const last = (await lunch.now()).events.filter(e => e.data.review).pop(); await lunch.review({ act: 'undo', id: last.id }); same('검토를 되돌리면 앞의 상태로 돌아온다', [(await one(lunch, 's02')).status, await due('s02')], ['check', 1]);
    ok('같은 검토를 두 번 되돌릴 수 없다', Boolean((await lunch.review({ act: 'undo', id: last.id })).error)); }

  { const { lunch, db } = start();
    await lunch.report({ store: 's03', result: 'no' }, a, '웹'); const r = await lunch.report({ store: 's03', result: 'no' }, a, '웹'); await lunch.review({ act: 'skip', id: r.id });
    same('잘못 온 제보를 빼면 같은 사람의 같은 제보도 함께 빠진다', [(await one(lunch, 's03')).status, db.rows.filter(x => x.type === 'cancel').length], ['ok', 2]);
    ok('제보를 되돌리기로 빼거나, 검토를 빼기로 지울 수 없다', Boolean((await lunch.review({ act: 'undo', id: r.id })).error) && Boolean((await lunch.review({ act: 'skip', id: 99 })).error));
    ok('모르는 가게와 모르는 말은 받지 않는다', (await Promise.all([{ act: 'ok', store: 'zz' }, { act: 'no' }, { act: 'drop', id: 1 }, {}].map(x => lunch.review(x)))).every(x => x.error));
    await lunch.report({ store: 's16', result: 'ok' }, a, '웹'); same('안 되던 곳이 된다는 제보도 검토를 기다린다', [(await one(lunch, 's16')).status, (await watch(lunch)).review.map(x => [x.id, x.kind])], ['check', [['s16', 'back']]]);
    await lunch.review({ act: 'no', store: 's19' }); const n = await lunch.now(); same('검토는 비플페이에 알릴 제보로 세지 않는다', queue(n.stores, n.events).map(x => x.id), []);
    ok('검토를 기다리는 번호는 밖으로 나가지 않는다', !JSON.stringify(await lunch.state()).includes('"due"')); }

  // 3. 모니터링 자료
  { const { lunch, db, t } = start();
    await lunch.report({ store: 's03', result: 'no', why: 'deny' }, a, '웹'); await lunch.report({ store: 's23', result: 'ok', menu: '백반' }, b, '런치봇'); const gone = await lunch.report({ store: 's05', result: 'no' }, b, '웹'); await lunch.cancel(gone.id, b, '웹');
    await lunch.count('web', 'miss', null, ''); await lunch.count('bot'); t.at = new Date('2026-12-30T03:00:00Z'); await lunch.count('web');
    const x = await watch(lunch);
    same('검토할 곳을 급한 차례로 보여 준다', x.review.map(r => [r.id, r.kind, r.list.length]), [['s03', 'trouble', 1], ['s23', 'first', 1]]);
    same('날짜마다 쓴 횟수와 제보를 센다', x.days.slice(0, 2).map(d => [d.day, d.web, d.bot, d.miss, d.report, d.trouble]), [['2026-12-30', 1, 0, 0, 0, 0], ['2026-12-29', 1, 1, 1, 3, 2]]);
    same('취소한 제보도 표시해서 보여 준다', x.recent.map(r => [r.name, r.off]), [['쭈꾸미랑낙지랑', '보낸 사람이 취소함'], ['공주식당', ''], ['진미식당', '']]);
    same('제로페이만 확인된 곳은 따로 센다', [x.stores.filter(s => s.zero).length, x.stores.find(s => s.id === 's23').zero], [37, false]);
    ok('제보한 사람은 번호로만 보인다', x.recent.map(r => r.who).join() === '2,2,1' && ![a, b].some(w => JSON.stringify(x).includes(w)), x.recent);
    same('메일을 보낼 곳을 미리 보여 준다', [x.service.mail.wait, x.service.mail.mode], [['진미식당'], 'test']);
    const broken = makeLunch({ ...db, count: async () => { throw new Error('끊김'); } }, () => t.at), log = console.error; console.error = () => {}; await broken.count('web'); console.error = log; ok('횟수를 세지 못해도 멈추지 않는다', true); }

  // 4. 링크의 열쇠와 주소
  { const key = crypto.randomBytes(24).toString('base64url'), lock = crypto.createHash('sha256').update(key).digest('hex');
    ok('맞는 열쇠만 연다', opens(key, lock) && ![key.slice(1), key + 'a', '', undefined, lock].some(k => opens(k, lock)) && !opens(key, '') && !opens('', ''));
    const api = require('../api/watch.js'), ask = (headers = {}, body) => api[body ? 'POST' : 'GET'](new Request('https://x.test/api/watch', { method: body ? 'POST' : 'GET', headers: { host: 'x.test', ...headers }, ...(body && { body: JSON.stringify(body) }) }));
    web.use({ now: () => { throw new Error('자료를 읽음'); }, review: () => { throw new Error('검토함'); } });
    const no = await Promise.all([ask(), ask({ 'x-watch-key': 'a'.repeat(32) }), ask({ 'x-watch-key': 'a'.repeat(32) }, { act: 'ok', store: 's02' })]);
    same('열쇠가 없으면 자료를 읽지 않고 돌려보낸다', no.map(r => r.status), [401, 401, 401]);
    ok('답을 저장해 두지 않게 한다', no[0].headers.get('cache-control') === 'no-store');
    same('다른 사이트에서는 부를 수 없다', (await ask({ origin: 'https://evil.test' })).status, 403);
    const root = path.join(__dirname, '..'), text = f => fs.readFileSync(path.join(root, f), 'utf8');
    ok('저장소에는 바꾼 값만 있다', /^[0-9a-f]{64}$/.test(require('./watch-lock.js')));
    ok('화면은 받은 글을 글자로만 넣고 다른 곳을 부르지 않는다', !/innerHTML|outerHTML|insertAdjacentHTML|document\.write|eval\(/.test(text('watch/watch.js')) && !/https?:\/\//.test(text('watch/watch.js') + text('watch/index.html') + text('watch/watch.css')) && !/<script>|\sstyle=|\son\w+=/.test(text('watch/index.html')));
    ok('검색에 나오지 않게 한다', /noindex/.test(text('watch/index.html')) && /noindex/.test(text('vercel.json')));
    const rule = JSON.parse(text('vercel.json')).headers[0];
    same('모니터링 화면의 어느 주소에나 보안 머리글이 붙는다', ['/watch', '/watch/', '/watch/index.html', '/watch/watch.js'].filter(u => !new RegExp('^' + rule.source + '$').test(u)), []); }

  // 5. 웹에서 쓴 횟수 받기
  { const { lunch, db } = start(), { POST, room } = require('../api/tick.js'), send = (what, key = 'k'.repeat(32)) => POST(new Request('https://x.test/api/tick', { method: 'POST', headers: { 'x-lunch-key': key }, body: JSON.stringify({ what, text: '적은 문장' }) }));
    web.use(lunch); const done = [await send(['web', 'miss', 'web', 'solar', '적은 문장']), await send(['visit'])], no = [await send(['x']), await send('web'), await send(['web'], '')];
    same('정한 종류만 센다', [done.map(r => r.status), no.map(r => r.status), db.counts.map(x => [x.what, x.n])], [[200, 200], [400, 400, 400], [['web', 1], ['miss', 1], ['visit', 1]]]);
    ok('적은 문장과 쓴 사람은 남기지 않는다', !JSON.stringify(db.counts).includes('적은 문장') && !JSON.stringify(db.counts).includes(whoOf('web', 'k'.repeat(32))) && !db.rows.length);
    const log = console.error; console.error = () => {}; web.use({ ...lunch, state: async () => { throw new Error('끊김'); } }); const broke = await require('../api/state.js').GET(new Request('https://x.test/api/state'));
    web.use({ state: async () => { throw new Error('끊김'); }, count: async () => { throw new Error('이것도 끊김'); } }); const dead = await require('../api/state.js').GET(new Request('https://x.test/api/state')); console.error = log;
    same('서버 오류를 세고, 세지 못해도 답한다', [broke.status, dead.status, (db.counts.find(x => x.what === 'fail') || {}).n], [500, 500, 1]);
    ok('한 사람이 1분에 20번 넘게 세지 못한다', Array.from({ length: 21 }, () => room('z')).filter(Boolean).length === 20); }

  // 6. DB 문장: 횟수 표가 아직 없으면 만들고 다시 센다
  { const seen = []; let made = false; const db = wrap({ query: async (q, v) => { seen.push([q.split(' ')[0], v]); if (!made) throw Object.assign(new Error('표 없음'), { code: '42P01' }); return []; }, setup: async list => { made = list.some(q => q.includes('counts')); } });
    await db.count('2026-12-29', 'web'); same('표가 없으면 만들고 다시 센다', seen, [['INSERT', ['2026-12-29', 'web']], ['INSERT', ['2026-12-29', 'web']]]); }

  console.log(`\n통과 ${good}, 실패 ${bad}`);
  process.exit(bad ? 1 : 0);
})();
