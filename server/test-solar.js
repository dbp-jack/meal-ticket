// test-solar.js: 뜻 읽기의 안전장치 검사. 사용법: node server/test-solar.js
// Solar를 부르지 않는다. 정해 둔 가짜 답을 넣어 우리 코드가 거르는지만 본다
process.env.LUNCH_SECRET = 'test-only'; delete process.env.UPSTAGE_API_KEY;
const M = require('module'), load = M._load; M._load = (n, ...a) => n.startsWith('@neondatabase/') ? {} : load(n, ...a); // DB는 쓰지 않으니 빈 것으로 끼운다
const R = require('../src/rules.js'), DATA = require('../src/data.js'), { readMeaning } = require('./solar.js'), { POST, room } = require('../api/read.js');
let good = 0, bad = 0;
const same = (name, a, b) => { const pass = JSON.stringify(a) === JSON.stringify(b); if (pass) good++; else bad++; console.log(`${pass ? '통과' : '실패'} | ${name}${pass ? '' : ' | ' + JSON.stringify({ 나온값: a, 기대값: b })}`); };
const says = x => async () => x, blank = { cat: '없음', menu: '', want: [], avoid: [], avoid_menu: '' };
const mute = async f => { const e = console.error; console.error = () => {}; try { return await f(); } finally { console.error = e; } };

(async () => {
  // 1. 규칙: 거리와 빼 달라는 말
  for (const [t, d] of [['300m 안', 300], ['1.5km 안', 1500], ['400미터', 400], ['1킬로 안', 1000], ['가까운 카페', 300], ['한식', undefined]]) same(`거리: ${t}`, R.toCondition(t).dist, d);
  same('거리 숫자를 가격으로 읽지 않는다', R.toCondition('1500m 안에서 한식').budget, undefined);
  same('뺄 것과 원하는 것을 나눈다', (q => [q.cat, q.words, q.not])(R.toCondition('매운 거 말고 한식')), ['한식', [], ['매콤']]);
  same('뺀 가게는 나오지 않는다', R.recommend(DATA.stores, DATA.campus, { not: ['매콤'], dist: 1000 }).top.some(x => x.s.tags.includes('매콤')), false);

  for (const m of ['마라탕', '피자', '치킨 먹고 싶어', '파스타', '돈가스']) same(`파는 곳을 모르는 메뉴는 다른 가게를 고르지 않는다: ${m}`, [R.needCondition(m), R.recommend(DATA.stores, DATA.campus, R.toCondition(m)).total], [false, 0]);
  same('피자나 햄버거는 햄버거 가게를 고른다', R.recommend(DATA.stores, DATA.campus, R.toCondition('피자나 햄버거')).q.cat, '패스트푸드');
  same('피자 말고 한식', (q => [q.cat, q.menu, q.not])(R.toCondition('피자 말고 한식')), ['한식', undefined, ['피자']]);
  same('못 읽은 말은 알린다', [Boolean(R.missed('기운 나는 보양식', { words: [], not: [], by: '규칙' })), Boolean(R.missed('기운 나는 보양식', { words: [], not: [], by: 'Solar' })), R.missed('기운 나는 보양식', { words: ['국물'], not: [], by: 'Solar' }), R.missed('만원 이하 한식', R.toCondition('만원 이하 한식')), R.missed('', R.toCondition(''))], [true, true, '', '', '']);

  // 2. 부르는 때: 규칙이 읽은 문장은 보내지 않는다
  let calls = 0; const count = async () => { calls++; return blank; };
  for (const t of ['만원 이하 한식', '순대국 되는 데 있어?', '300m 안에서 매콤한 거', '매운 거 말고 한식', '뭐 먹지 추천해줘']) await readMeaning('추천', t, count);
  for (const t of ['가비당 안 됐어요', '롯데리아 결제되는 줄 알았는데 아니래요', '진영면옥 맛있어요', '본죽 비플 되나요?']) await readMeaning('제보', t, count); same('규칙이 읽은 문장은 Solar에 보내지 않는다', calls, 0);
  let got = ''; await readMeaning('추천', '010-1234-5678 a@b.com 기운 나는 보양식', async (k, t) => { got = t; return blank; }); same('연락처를 지우고 보낸다', /010|@/.test(got), false);

  // 3. 추천: 정해진 값만 받는다
  const reco = x => readMeaning('추천', '기운 나는 보양식', says({ ...blank, ...x }));
  same('놓친 특징을 채운다', (await reco({ want: ['국물'] })).words, ['국물']);
  same('목록에 없는 값과 문장에 없는 메뉴는 버린다', (q => [q.cat, q.menu, q.words])(await reco({ cat: '일식', menu: '갈비탕', want: ['달콤'] })), [undefined, undefined, []]);
  same('Solar가 준 거리, 가격, 가게는 쓰지 않는다', (q => [q.dist, q.budget, q.store])(await reco({ dist: 5000, budget: 99999, store: 's01' })), [undefined, undefined, undefined]);
  same('원하는 것과 뺄 것이 겹치면 뺀다', (q => [q.words, q.not])(await readMeaning('추천', '국물 없는 걸로', says({ ...blank, want: ['국물'], avoid: ['국물'] }))), [[], ['국물']]);

  // 4. 제보: 결과가 다르면 정하지 않는다
  const report = (t, x) => readMeaning('제보', t, says({ result: 'check', shop: '', menu: '', ...x }));
  same('규칙이 모르는 결과를 채운다', (await report('롯데리아 결제되는 줄 알았는데 아니래요', { result: 'no' })).result, 'no');
  same('규칙과 Solar가 다르면 사용자에게 맡긴다', (await report('진미식당 앞 손님은 안 됐는데 저는 됐어요', { result: 'ok' })).result, 'check');
  same('정해지지 않은 결과는 받지 않는다', (await report('진영면옥 비플 그거 했어요', { result: '가능' })).result, 'check');
  same('목록에 없는 가게 이름을 읽는다', (await report('가산초밥 모둠초밥 1만 2천원 비플 됩니다', { result: 'ok', shop: '가산초밥', menu: '모둠초밥' })).name, '가산초밥');
  same('문장에 없는 가게 이름은 버린다', (await report('비플 안 되는 곳 많네요', { result: 'no', shop: '진미식당' })).name, '');
  same('목록에 있는 가게는 규칙이 찾은 이름을 쓴다', (await report('롯데리아 되는 줄 알았는데 아니래요', { result: 'no', shop: '되는' })).name, '롯데리아 독산점');

  // 5. 실패하면 규칙으로 읽는다
  await mute(async () => { for (const [n, f] of [['오류', async () => { throw new Error('x'); }], ['빈 답', async () => null]]) same(`Solar ${n}이면 규칙으로 읽는다`, (await readMeaning('추천', '느끼한 거 말고 한식', f)).by, '규칙'); });
  same('키가 없으면 규칙으로 읽는다', (await readMeaning('추천', '기운 나는 보양식')).by, '규칙');

  // 6. 주소
  const send = (body, key = 'k'.repeat(20), origin = 'https://dbp-jack.github.io') => POST(new Request('https://x.test/api/read', { method: 'POST', headers: { origin, host: 'x.test', 'x-lunch-key': key }, body: JSON.stringify(body) }));
  same('다른 사이트, 열쇠 없음, 빈 문장, 긴 문장, 다른 종류를 막는다', [(await send({ kind: '추천', text: '속' }, 'k'.repeat(20), 'https://bad.test')).status, (await send({ kind: '추천', text: '속' }, '')).status, (await send({ kind: '추천', text: ' ' })).status, (await send({ kind: '추천', text: '가'.repeat(101) })).status, (await send({ kind: '잡담', text: '속' })).status], [403, 400, 400, 400, 400]);
  same('읽은 조건을 돌려준다', (await (await send({ kind: '추천', text: '매운 거 말고 한식' })).json()).not, ['매콤']);
  const now = Date.now() + 1e9; same('한 사람은 1분에 10번까지', Array.from({ length: 11 }, () => room('m', now)).filter(Boolean).length, 10);
  same('1분이 지나면 다시 된다', room('m', now + 61000), true);

  console.log(`\n통과 ${good}, 실패 ${bad}`); process.exit(bad ? 1 : 0);
})();
