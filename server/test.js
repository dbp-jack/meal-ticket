// test.js: 저장 서버, 런치봇, 메일의 규칙 검사. 사용법: node server/test.js
// 진짜 DB와 메일은 쓰지 않는다. 기억 속에만 쌓았다가 끝나면 사라진다
process.env.LUNCH_SECRET = 'test-only';
const R = require('../src/rules.js'), State = require('../src/state.js'), DATA = require('../src/data.js');
const { makeLunch, whoOf } = require('./lunch.js'), { cleanName, cleanMenu } = require('./clean.js'), { handle, COMMANDS } = require('./bot.js'), { sendDaily, queue, letter, viaResend } = require('./mail.js');

let good = 0, bad = 0;
const ok = (name, pass, more = '') => { if (pass) good++; else bad++; console.log(`${pass ? '통과' : '실패'} | ${name}${pass ? '' : ' | ' + JSON.stringify(more)}`); };
const same = (name, a, b) => ok(name, JSON.stringify(a) === JSON.stringify(b), { 나온값: a, 기대값: b });

// 기억 속 저장소. 진짜 DB처럼 같은 취소와 같은 메일 자리는 두 번 받지 않는다
function memory() {
  const rows = [], counts = {}, twice = () => { throw Object.assign(new Error('이미 있음'), { code: '23505' }); };
  return { rows, counts, count: async (day, what) => { counts[what] = (counts[what] || 0) + 1; }, all: async () => rows.map(r => ({ ...r })), add: async list => {
    for (const x of list) if (rows.some(r => (x.type === 'cancel' && r.type === 'cancel' && r.ref === x.ref) || (x.type === 'mail' && x.data.claim && r.type === 'mail' && r.data.claim === x.data.claim))) twice();
    return list.map(x => { rows.push({ ref: null, store: null, who: null, via: null, ...x, id: rows.length + 1 }); return rows.length; });
  } };
}
const start = (at = '2026-12-29T03:00:00Z') => { const t = { at: new Date(at) }, db = memory(); return { t, db, lunch: makeLunch(db, () => t.at) }; };
const one = (s, id) => s.stores.find(x => x.id === id);

(async () => {
  // 1. 상태 바꾸는 규칙: 지금 상태, 차례로 온 제보, 기대하는 상태
  const mk = (status, more = {}) => ({ id: 'x', name: 'x', status, no: 0, log: [], menus: [], ...more });
  const run = (s, list) => list.reduce((c, r) => R.reflect(c, r, '2026-12-29').after, s).status;
  for (const [name, s, list, want] of [
    ['결제 가능 + 됐어요', mk('ok'), ['ok'], 'ok'], ['결제 가능 + 안 됐어요 1명', mk('ok'), ['no'], 'check'], ['결제 가능 + 안 됐어요 2명', mk('ok'), ['no', 'no'], 'no'],
    ['가능 1명 + 됐어요', mk('one'), ['ok'], 'ok'], ['가능 1명 + 안 됐어요', mk('one'), ['no'], 'check'],
    ['모름 + 됐어요 1명', mk('check'), ['ok'], 'one'], ['모름 + 됐어요 2명', mk('check'), ['ok', 'ok'], 'ok'], ['모름 + 안 됐어요', mk('check'), ['no'], 'no'],
    ['엇갈림 + 됐어요 1명', mk('ok'), ['no', 'ok'], 'check'], ['엇갈림 + 됐어요 2명', mk('ok'), ['no', 'ok', 'ok'], 'ok'], ['엇갈림 + 안 됐어요', mk('check', { no: 1, mixed: true }), ['no'], 'no'],
    ['결제 불가 + 됐어요 1명', mk('no', { no: 1 }), ['ok'], 'check'], ['결제 불가 + 됐어요 2명', mk('no', { no: 1 }), ['ok', 'ok'], 'ok'], ['결제 불가 + 안 됐어요', mk('no', { no: 1 }), ['no'], 'no'],
    ['몰라요는 상태를 바꾸지 않음', mk('ok'), ['check'], 'ok'],
  ]) same('규칙: ' + name, run(s, list), want);

  // 2. 제보, 같은 사람, 취소, 고치기
  { const { lunch, db } = start(), a = whoOf('web', 'a'), b = whoOf('web', 'b');
    same('처음에는 가게 58곳, 그 가운데 제로페이만 확인된 곳 38곳', [(await lunch.state()).stores.length, (await lunch.state()).stores.filter(R.zeroOnly).length], [58, 38]);
    const r1 = await lunch.report({ store: 's02', result: 'no', menu: '순대국', price: 9000, spot: 'yes' }, a, '웹');
    same('안 됐어요 1명이면 확인 필요', [r1.before, r1.after], ['ok', 'check']);
    const r2 = await lunch.report({ store: 's02', result: 'no' }, a, '웹');
    same('같은 사람이 또 보내도 한 번만 센다', [r2.dup, r2.after], [true, 'check']);
    same('다른 사람이 보내면 결제 불가', (await lunch.report({ store: 's02', result: 'no' }, b, '웹')).after, 'no');
    ok('남의 제보는 취소할 수 없다', Boolean((await lunch.cancel(r1.id, b, '웹')).error));
    await lunch.cancel(r1.id, a, '웹'); await lunch.cancel(r2.id, a, '웹');
    same('취소하면 다시 계산한다', one(await lunch.state(), 's02').status, 'check');
    ok('두 번 취소할 수 없다', Boolean((await lunch.cancel(r1.id, a, '웹')).error));
    const r3 = await lunch.report({ store: 's03', result: 'no' }, a, '웹'), r4 = await lunch.report({ store: 's03', result: 'ok', replace: r3.id }, a, '웹');
    same('고치면 앞의 제보는 취소된다', [r4.after, one(r4.state, 's03').no], ['ok', 0]);
    ok('기록은 지우지 않고 쌓는다', db.rows.filter(x => x.type === 'report').length === 5 && db.rows.filter(x => x.type === 'cancel').length === 3, db.rows.length);
    ok('누가 보냈는지는 밖으로 나가지 않는다', !JSON.stringify(await lunch.state()).includes(a) && !JSON.stringify(r4).includes(a)); }

  { const { lunch, db } = start(), a = whoOf('web', 'a'), b = whoOf('web', 'b'), no = (store, who) => lunch.report({ store, result: 'no' }, who, '웹');
    await no('s02', a); const again = await no('s02', a), back = await lunch.cancel(again.id, a, '웹');
    same('같은 제보를 두 번 보내고 한 번 취소하면 처음 상태로 돌아온다', [again.after, back.after, db.rows.filter(x => x.type === 'cancel').length], ['check', 'ok', 2]);
    await no('s02', b); await no('s02', a); const last = await no('s02', a);
    same('함께 취소해도 다른 사람의 제보는 남는다', [last.after, (await lunch.cancel(last.id, a, '웹')).after], ['no', 'check']);
    await no('s03', a); const wrong = await no('s03', a), right = await lunch.report({ store: 's03', result: 'ok', replace: wrong.id }, a, '웹');
    same('두 번 보낸 제보를 고쳐도 앞의 제보가 남지 않는다', [right.after, one(right.state, 's03').no], ['ok', 0]); }

  // 3. 새 가게, 위치, 메뉴
  { const { lunch } = start(), [a, b, c] = ['a', 'b', 'c'].map(x => whoOf('web', x)), at = { lat: 37.4712, lon: 126.8982 };
    const n = await lunch.report({ name: '가산초밥', addr: '시흥대로 399', result: 'ok', menu: '모둠초밥', price: 12000, spot: at }, a, '웹'), s = one(n.state, n.store);
    same('새 가게는 가능 제보 1명으로 추가', [n.before, n.after, s.name, s.lat, s.menus[0].price], [null, 'one', '가산초밥', 37.4712, 12000]);
    const m = await lunch.report({ name: '가산 초밥', result: 'ok', spot: { lat: 37.47121, lon: 126.89821 } }, b, '웹');
    same('같은 이름의 가까운 가게에는 더한다', [m.store === n.store, m.after, m.state.stores.length], [true, 'ok', 59]);
    await lunch.cancel(n.id, a, '웹');
    same('처음 제보를 취소해도 남은 제보로 가게가 남는다', one(await lunch.state(), n.store).status, 'one');
    await lunch.cancel(m.id, b, '웹');
    same('제보를 모두 취소하면 목록에서 빠진다', (await lunch.state()).stores.length, 58);
    same('제로페이만 확인된 곳은 됐다는 제보 1명이면 가능 제보, 2명이면 결제 가능', [(await lunch.report({ store: 's21', result: 'ok' }, a, '웹')).after, (await lunch.report({ store: 's21', result: 'ok' }, b, '웹')).after], ['one', 'ok']);
    same('새 가게에 안 됐어요면 결제 불가', (await lunch.report({ name: '없던가게', result: 'no' }, a, '웹')).after, 'no');
    ok('2km 밖의 위치는 받지 않는다', Boolean((await lunch.report({ store: 's01', result: 'ok', spot: { lat: 37.56, lon: 126.97 } }, a, '웹')).error));
    same('추정이던 위치는 맞다고 하면 확인으로 바뀐다', one((await lunch.report({ store: 's03', result: 'ok', spot: 'yes' }, a, '웹')).state, 's03').check, '확인');
    const pin = await lunch.report({ store: 's06', result: 'check', spot: { lat: 37.4713, lon: 126.8980 } }, a, '웹'), put = one(pin.state, 's06');
    same('위치만 새로 알리면 결제 상태는 그대로 두고 위치만 바꾼다', [put.status, put.lat, put.log[put.log.length - 1].text, State.say(pin)], ['ok', 37.4713, '위치를 새로 알림', '본죽&비빔밥의 위치를 기록했어요. 결제 여부는 바꾸지 않았어요.']);
    const far = { lat: 37.4730, lon: 126.8990 }, first = one((await lunch.report({ store: 's01', result: 'ok', spot: far }, a, '웹')).state, 's01'), second = one((await lunch.report({ store: 's01', result: 'ok', spot: far }, c, '웹')).state, 's01');
    same('확인된 위치는 두 명이 찍어야 바뀐다', [first.lat, second.lat], [37.471582, 37.473]);
    const eat = one((await lunch.report({ store: 's02', result: 'ok', menu: '순대국', price: 9500 }, c, '웹')).state, 's02');
    same('같은 메뉴의 가격은 새 제보로 바뀐다', [eat.menus.length, eat.menus[0].price, eat.price], [1, 9500, 9500]); }

  // 4. 잘못된 값
  { const { lunch, db } = start(), a = whoOf('web', 'a');
    for (const [name, x] of [['결과 없음', { store: 's01' }], ['없는 가게', { store: 'zz', result: 'ok' }], ['이름 없는 새 가게', { name: ' ', result: 'ok' }], ['숫자가 아닌 위치', { store: 's01', result: 'ok', spot: { lat: 'x', lon: 'y' } }]]) ok('받지 않음: ' + name, Boolean((await lunch.report(x, a, '웹')).error));
    same('이상한 가격은 비운다', one((await lunch.report({ store: 's04', result: 'ok', menu: '쭈꾸미', price: 99999999 }, a, '웹')).state, 's04').menus[0].price, null);
    for (let i = 0; i < 40; i++) await lunch.report({ store: 's05', result: 'ok' }, a, '웹');
    same('한 사람은 하루에 30건까지', db.rows.length, 30); }

  // 5. 사람 이름과 연락처. 모두 지어낸 이름이다
  const keep = [];
  for (const t of ['홍길동이 추천한 가산분식', '홍길동님이랑 같이 간 가산분식', '홍길동 쌤이 알려준 가산분식', '가산분식 <@123456789012345678>', '가산분식 010-1234-5678', '가산분식 test@example.com']) keep.push(cleanName(t));
  for (const t of ['홍길동이 먹은 김치찌개', '김치찌개, 홍길동님', '홍길동정식', '제가 시킨 순대국 @hong']) keep.push(cleanMenu(t));
  ok('저장할 글 10개에 이름과 연락처가 없다', !/홍길동|\d{6}|@|010/.test(keep.join(' ')), keep);
  same('가게 이름과 메뉴는 그대로 남는다', [cleanName('우리집 김치찌개'), cleanName('이모네식당'), cleanMenu('제육볶음, 된장찌개')], ['우리집 김치찌개', '이모네식당', '제육볶음, 된장찌개']);

  // 6. 런치봇: 명령, 단추, 웹과 같은 답
  { const { lunch, db } = start(), user = id => ({ member: { user: { id } }, application_id: '1', token: 't' });
    const cmd = (name, o = {}, id = '111') => handle({ type: 2, data: { name, options: Object.entries(o).map(([name, value]) => ({ name, value })) }, ...user(id) }, lunch);
    const tap = (custom_id, id = '111', flags = 64) => handle({ type: 3, data: { custom_id }, message: { flags }, ...user(id) }, lunch);
    const said = async p => { const { later } = await p; return later(); }, ids = m => m.components.flatMap(r => r.components).map(b => b.custom_id).filter(Boolean);
    same('디스코드 확인 요청에 답한다', (await handle({ type: 1 }, lunch)).now, { type: 1 });
    const soup = await said(cmd('추천', { 조건: '500m 안에서 따뜻한 국물' }));
    same('/추천은 웹과 같은 곳을 고른다', soup.embeds[0].fields.map(f => f.name), ['1. 정든소문난순대국', '2. 진영면옥']);
    ok('/추천의 가게마다 카카오맵 링크가 있다', soup.embeds[0].fields.every(f => f.value.includes('https://map.kakao.com/link/map/') && f.value.includes('https://map.kakao.com/link/by/walk/') && f.value.length <= 1024));
    { const e = (await said(cmd('추천', { 조건: '기운 나는 보양식' }))).embeds[0], f = (await said(cmd('추천', { 조건: '피자' }))).embeds[0];
      ok('/추천이 못 읽은 말을 알리고, 없는 메뉴에는 가게를 고르지 않는다', e.description.startsWith('이 말은 읽지 못해') && !f.fields && !f.description.includes('못해'), [e, f]); }
    same('/추천은 문제를 알리는 단추만 붙이고 쓴 횟수를 센다', [soup.components[0].components.map(b => b.label), db.counts], [['지도에서 보기', '내 위치로 찾기', '결제가 안 됐어요'], { bot: 3, miss: 1 }]);
    ok('/추천에 결제 안 되는 곳이 없다', (await Promise.all([['한식', 1000], ['분식', 1000], ['카페', 500], ['중식', 1000]].map(([종류, 거리]) => said(cmd('추천', { 종류, 거리 }))))).every(m => (m.embeds[0].fields || []).every(f => R.usable(DATA.stores.find(s => f.name.endsWith(s.name))))));
    const list = (await handle({ type: 4, data: { options: [{ name: '가게', value: '쭈꾸미', focused: true }] }, ...user('111') }, lunch)).now.data.choices;
    same('가게 이름을 적으면 목록이 나온다', list.map(x => x.value).sort(), ['s04', 's05', 's51']);
    const mine = await cmd('제보', { 가게: 's02', 결과: 'no', 메뉴: '순대국', 가격: 9000 }); same('/제보는 나에게만 보인다', mine.now.data.flags, 64);
    const ask = await mine.later(); same('되던 곳이 안 됐다고 하면 이유를 묻는다', [ask.embeds[0].title, ask.components.map(r => r.components.map(b => b.label)), db.rows.length], ['어떤 문제가 있었나요?', [['안 받는다고 해요', '결제 오류가 났어요', '키오스크에서 안 됐어요', '문을 닫았어요', '그 밖의 이유예요'], ['그만두기']], 0]);
    const done = await said(tap(ids(ask)[0])), now2 = one(await lunch.state(), 's02'); same('이유를 고르면 바로 반영된다', [db.rows.length, now2.status, now2.log[now2.log.length - 1].text, db.rows[0].via], [1, 'check', '비플페이 결제 안 됨, 안 받는다고 함, 순대국 9,000원', '런치봇']);
    const where = await said(cmd('제보', { 가게: 's21', 결과: 'ok' })); same('확인이 필요한 곳은 위치부터 묻는다', [where.embeds[0].title, db.rows.length], ['여기 맞나요?', 1]);
    ok('디스코드 번호를 그대로 저장하지 않는다', !JSON.stringify(db.rows).includes('111') && db.rows[0].who.length === 32);
    ok('/확인은 웹과 같은 상태를 알려 준다', (await said(cmd('확인', { 가게: '정든순대국' }))).embeds[0].description.includes('결제 확인 필요'));
    ok('/제보와 /확인에도 카카오맵 링크가 있다', [where.embeds[0].description, done.embeds[0].description, (await said(cmd('확인', { 가게: '정든순대국' }))).embeds[0].fields[0].value].every(t => t.includes('https://map.kakao.com/link/map/') && t.includes('https://map.kakao.com/link/by/walk/')));
    ok('남은 취소할 수 없다', (await said(tap(ids(done)[0], '222'))).embeds[0].title.includes('내가 보낸'));
    await said(tap(ids(done)[0])); same('제보 취소를 누르면 돌아온다', one(await lunch.state(), 's02').status, 'ok');
    ok('목록에 없는 가게는 웹으로 이어 준다', (await said(cmd('제보', { 가게: '가산초밥', 결과: 'ok' }))).components[0].components[0].url.includes('new='));
    ok('단추 값은 100자까지', ids(await said(cmd('제보', { 가게: 's01', 결과: 'ok', 메뉴: '아주긴메뉴이름'.repeat(4), 가격: 12000 }))).every(x => x.length <= 100));
    const far = (await said(cmd('제보', { 가게: '아주긴새가게이름'.repeat(5), 결과: 'ok', 메뉴: '아주긴메뉴이름'.repeat(4), 가격: 12000 }))).components[0].components[0].url, wide = (await said(cmd('추천', { 조건: '따뜻한 국물 '.repeat(14) }))).components[0].components.map(b => b.url || '');
    ok('링크는 512자까지', [far, ...wide].every(u => u.length <= 512), far.length);
    // 제로페이만 확인된 곳: 결제된다고 말하지 않고, 추천에도 넣지 않는다
    { const e = (await said(cmd('확인', { 가게: '팔곱집' }))).embeds[0], twin = (await said(cmd('확인', { 가게: '김밥천국' }))).embeds[0], names = DATA.stores.filter(R.zeroOnly).map(s => s.name);
      same('/확인은 제로페이만 확인된 곳이라고 알려 준다', e.description, '**결제 확인 필요**\n제로페이는 되지만 비플페이도 되는지는 아직 몰라요.');
      same('/확인은 이름이 비슷한 다른 지점도 보여 준다', [twin.title, (twin.fields.find(f => f.name === '이름이 비슷한 다른 곳') || { value: '' }).value.split('\n').length], ['수앤지 김밥천국', 2]);
      const picks = (await Promise.all(['한식', '분식', '중식', '따뜻한 국물', '매콤한 거', '감자탕', '돈까스', '만원 이하'].map(조건 => said(cmd('추천', { 조건, 거리: 1000 }))))).flatMap(m => (m.embeds[0].fields || []).map(f => f.name));
      ok('/추천에 제로페이만 확인된 곳이 없다', picks.length > 5 && !picks.some(p => names.some(n => p.endsWith('. ' + n))), picks); }
    // 이미 알린 가게를 다시 누른 경우
    const before = db.rows.length, first = await said(tap(ids(await said(tap('c|s07|no||')))[0])), twice = await said(tap('c|s07|no||', '111', 0));
    same('이미 알린 내용이면 있다고 알려 준다', [first.embeds[0].title, twice.embeds[0].title, db.rows.length - before], ['제보 고마워요', '이미 알려 주신 내용이에요', 1]);
    const fix = await said(cmd('제보', { 가게: 's07', 결과: 'no', 메뉴: '김밥', 가격: 4000 }));
    same('내용이 다르면 수정 전과 후를 보여 주고 묻는다', [fix.embeds[0].title, fix.embeds[0].fields.map(f => f.value), db.rows.length - before], ['이미 알린 곳이에요. 제보를 수정할까요?', ['결제 안 됐어요 (안 받는다고 함)', '결제 안 됐어요 (안 받는다고 함), 김밥, 4,000원'], 1]);
    same('그대로 두면 바뀌지 않는다', [(await said(tap('k|s07'))).embeds[0].title, db.rows.length - before], ['그대로 두었어요', 1]);
    const fixed = await said(tap(ids(fix)[0])), log = one(await lunch.state(), 's07').log.filter(x => x.id);
    same('수정하면 앞의 제보를 대신한다', [fixed.embeds[0].title, fixed.embeds[0].fields.slice(0, 2).map(f => f.name), log.length, log[0].text], ['제보를 고쳤어요', ['수정 전', '수정 후'], 1, '비플페이 결제 안 됨, 안 받는다고 함, 김밥 4,000원']);
    const flip = await said(tap(ids(await said(tap('c|s07|ok||')))[0])); same('반대 결과로 고치면 상태도 바뀐다', [flip.embeds[0].fields.find(f => f.name === '결제 상태').value, one(await lunch.state(), 's07').status], ['결제 확인 필요 → 비플페이 결제 가능', 'ok']);
    same('다른 사람에게는 그대로 묻는다', (await said(tap('c|s07|no||', '222'))).embeds[0].title, '어떤 문제가 있었나요?');
    const pick = await said(tap('a|s07,s03', '111', 0)); same('이미 알린 곳에는 내 제보 보기만 나온다', pick.components.map(r => r.components.map(b => b.label)), [['수앤지 김밥천국 내 제보 보기'], ['진미식당 안 됐어요']]);
    const my = await said(tap('m|s07')); await said(tap(ids(my)[0])); same('내 제보 보기에서 취소할 수 있다', one(await lunch.state(), 's07').log.filter(x => x.id).length, 0);
    const asks = async 가게 => (await said(cmd('확인', { 가게 }))).components[0].components.slice(1).map(b => b.label);
    same('/확인은 상태에 맞는 것만 묻는다', [await asks('s03'), await asks('s16'), await asks('s21')], [['결제가 안 됐어요'], ['이제 결제돼요'], ['됐어요', '안 됐어요']]);
    // 이미 결제되는 곳: 됐는지 다시 묻거나 등록하게 하지 않고, 문제만 받는다
    { const labels = m => m.components.flatMap(r => r.components).map(b => b.label), n = db.rows.length, all = [];
      for (const s of (await lunch.state()).stores.filter(R.usable)) all.push(...labels(await said(cmd('확인', { 가게: s.id }))), ...labels(await said(tap('a|' + s.id, '333', 0))));
      ok("이미 결제되는 곳에는 어디에도 '됐어요'나 '알려주기' 단추가 없다", all.length > 40 && all.every(t => /^지도에서 보기$|결제가 안 됐어요$| 안 됐어요$/.test(t)), all);
      const yes = await said(cmd('제보', { 가게: 's14', 결과: 'ok', 메뉴: '카페라떼', 가격: 4500 }, '333')), after = one(await lunch.state(), 's14');
      same('이미 결제되는 곳에 됐다고 보내면 묻지 않고 날짜와 메뉴만 반영한다', [yes.embeds[0].title, labels(yes), db.rows.length - n, after.status, after.last, after.menus[0].name], ['이미 결제되는 곳이에요', ['웹에서 보기', '제보 취소'], 1, 'ok', '2026-12-29', '카페라떼']);
      const none = await said(cmd('제보', { 가게: 's13', 결과: 'check' }, '333')); same('이미 결제되는 곳에 모른다고 보내면 저장하지 않는다', [none.embeds[0].title, labels(none), db.rows.length - n], ['이미 결제되는 곳이에요', ['웹에서 보기', '결제가 안 됐어요'], 1]);
      const why = await tap('w|s08', '333', 0), inside = await tap('w|s08', '333'); same('모두에게 보이는 글에서 누르면 나에게만 답한다', [why.now, inside.now, (await why.later()).embeds[0].title], [{ type: 5, data: { flags: 64 } }, { type: 6 }, '어떤 문제가 있었나요?']);
      const kiosk = await said(tap('t|s08|kiosk||', '333')); same('키오스크에서만 안 된 것은 가게 상태를 바꾸지 않는다', [one(await lunch.state(), 's08').status, kiosk.embeds[0].description.startsWith('키오스크에서는 원래')], ['ok', true]);
      await said(tap('t|s09|fail||', '333')); await said(tap('t|s09|fail||', '333')); same('이유를 두 번 눌러도 제보는 하나', one(await lunch.state(), 's09').log.filter(x => x.id).length, 1);
      const bad = await said(cmd('제보', { 가게: 's16', 결과: 'no' }, '333')); same('이미 안 되는 곳에 안 됐다고 보내면 알린 사람 수에 더한다', [bad.embeds[0].title, one(await lunch.state(), 's16').no], ['이미 안 된다고 알려진 곳이에요', 2]); }
    process.env.DISCORD_CHANNEL_ID = '9'; const other = await cmd('추천'); delete process.env.DISCORD_CHANNEL_ID;
    ok('정한 채널이 아니면 나에게만 안내한다', !other.later && other.now.data.flags === 64);
    ok('명령 이름과 설명이 디스코드 길이에 맞다', COMMANDS.every(c => c.description.length <= 100 && c.options.every(o => o.description.length <= 100 && (o.choices || []).length <= 25))); }

  // 7. 메일: 진짜로 보내지 않고 보낼 내용만 받는다
  { const { lunch, t, db } = start(), out = [], post = async m => { out.push(m); };
    Object.assign(process.env, { RESEND_API_KEY: 'x', MAIL_TO: 'help@bizzeropay.com' });
    ok('발신 주소가 없으면 비플페이로 보내지 않는다', !(await sendDaily(lunch, post)).sent && !out.length);
    process.env.MAIL_TO = 'me@example.com';
    same('제보가 하나도 없으면 보내지 않는다', [(await sendDaily(lunch, post)).why, db.rows.length], ['새로 알릴 매장이 없음', 0]);
    await lunch.report({ store: 's02', result: 'no' }, whoOf('web', 'y'), '웹'); const gone = await lunch.report({ store: 's03', result: 'no' }, whoOf('web', 'y'), '웹'); await lunch.cancel(gone.id, whoOf('web', 'y'), '웹');
    ok('실패하면 기록하고 다음에 다시 담는다', !(await sendDaily(lunch, async () => { throw Object.assign(new Error(), { code: 'EAUTH' }); })).sent && queue((await lunch.now()).stores, (await lunch.now()).events).length === 1);
    same('취소한 제보와 처음부터 안 되던 곳은 담지 않는다', [(await sendDaily(lunch, post)).stores, out.length], [['정든소문난순대국'], 1]);
    ok('제목에 시험이라고 적는다', out[0].subject.startsWith('[시험]'), out[0].subject);
    ok('같은 날 두 번 실행해도 한 통', !(await sendDaily(lunch, post)).sent && out.length === 1);
    t.at = new Date('2026-12-30T12:00:00Z'); ok('새 제보가 없으면 보내지 않는다', !(await sendDaily(lunch, post)).sent && out.length === 1);
    await lunch.report({ store: 's06', result: 'no' }, whoOf('web', 'z'), '웹'); same('새로 안 된 곳만 담는다', (await sendDaily(lunch, post)).stores, ['본죽&비빔밥']);
    ok('진짜 메일의 제목에는 시험이 없다', letter(queue((await lunch.now()).stores, [], 'real'), '2026-12-30', 'real').subject.startsWith('[비플식권]'));
    t.at = new Date('2026-12-31T12:00:00Z'); await lunch.report({ store: 's07', result: 'no' }, whoOf('web', 'z'), '웹');
    const both = await Promise.all([sendDaily(lunch, post), sendDaily(lunch, post)]); same('겹쳐 실행돼도 한 통', both.filter(x => x.sent).length, 1);
    const real = global.fetch, calls = []; global.fetch = async (url, o) => { calls.push({ url, o }); return { ok: calls.length < 3, status: 403 }; }; // Resend 대신 받는 가짜
    await viaResend(out[0]); await viaResend(out[0]); const why = await viaResend(out[0]).catch(e => e.code); global.fetch = real;
    const sent = JSON.parse(calls[0].o.body); same('Resend에 받는 주소와 제목을 맞게 넘긴다', [calls[0].url, sent.to, sent.subject], ['https://api.resend.com/emails', ['me@example.com'], out[0].subject]);
    same('같은 메일은 같은 번호로 보내고, 거절되면 실패로 본다', [calls[0].o.headers['idempotency-key'] === calls[1].o.headers['idempotency-key'], why], [true, 'RESEND_403']); }

  console.log(`\n통과 ${good}, 실패 ${bad}`);
  process.exit(bad ? 1 : 0);
})();
