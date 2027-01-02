// test-solar.js: 뜻 읽기의 안전장치 검사. 사용법: node server/test-solar.js
// Solar를 부르지 않는다. 정해 둔 가짜 답을 넣어 우리 코드가 거르는지만 본다
process.env.LUNCH_SECRET = 'test-only'; delete process.env.UPSTAGE_API_KEY;
const M = require('module'), load = M._load; M._load = (n, ...a) => n.startsWith('@neondatabase/') ? {} : n === '@vercel/functions' ? { waitUntil: p => p } : load(n, ...a); // DB는 쓰지 않으니 빈 것으로 끼운다
const R = require('../src/rules.js'), Names = require('../src/names.js'), Ask = require('../src/ask.js'), DATA = require('../src/data.js'), MIXED = require('../eval/cases-mixed.js'), TASTE = require('../eval/cases-taste.js'), WORDS = require('../eval/cases-words.js'), NAMES = require('../eval/cases-names.js'), cells = require('../eval/cells.js');
const State = require('../src/state.js'), { handle } = require('./bot.js'), { readMeaning } = require('./solar.js'), { makeLunch } = require('./lunch.js'), { memory } = require('./test-db.js'), web = require('./web.js'), { POST, room } = require('../api/read.js');
let good = 0, bad = 0;
const ok = (name, pass, more = '') => { if (pass) good++; else bad++; console.log(`${pass ? '통과' : '실패'} | ${name}${pass ? '' : ' | ' + JSON.stringify(more)}`); };
const same = (name, a, b) => ok(name, JSON.stringify(a) === JSON.stringify(b), { 나온값: a, 기대값: b });
const says = x => async () => x, blank = { mean: '', talk: '점심', cat: '없음', menu: '', want: [], avoid: [], avoid_menu: '', unknown: [] };
const mute = async f => { const e = console.error; console.error = () => {}; try { return await f(); } finally { console.error = e; } };

(async () => {
  // 1. 규칙: 거리와 빼 달라는 말
  for (const [t, d] of [['300m 안', 300], ['1.5km 안', 1500], ['400미터', 400], ['1킬로 안', 1000], ['가까운 카페', 300], ['한식', undefined]]) same(`거리: ${t}`, R.toCondition(t).dist, d);
  same('거리 숫자를 가격으로 읽지 않는다', R.toCondition('1500m 안에서 한식').budget, undefined);
  same('뺄 것과 원하는 것을 나눈다', (q => [q.cat, q.words, q.not])(R.toCondition('매운 거 말고 한식')), ['한식', [], ['매콤']]);
  same('뺀 가게는 나오지 않는다', R.recommend(DATA.stores, DATA.campus, { not: ['매콤'], dist: 1000 }).top.some(x => x.s.tags.includes('매콤')), false);

  for (const m of ['마라탕', '피자', '치킨 먹고 싶어', '파스타', '탕수육']) same(`파는 곳을 모르는 메뉴는 다른 가게를 고르지 않는다: ${m}`, [R.needCondition(m), R.recommend(DATA.stores, DATA.campus, R.toCondition(m)).total], [false, 0]);
  same('피자나 햄버거는 햄버거 가게를 고른다', R.recommend(DATA.stores, DATA.campus, R.toCondition('피자나 햄버거')).q.cat, '패스트푸드');
  same('피자 말고 한식', (q => [q.cat, q.menu, q.not])(R.toCondition('피자 말고 한식')), ['한식', undefined, ['피자']]);
  same('못 읽은 말은 알린다', [Boolean(R.missed('이국적인 데', { words: [], not: [], by: '규칙' })), Boolean(R.missed('이국적인 데', { words: [], not: [], by: 'Solar' })), R.missed('이국적인 데', { words: ['국물'], not: [], by: 'Solar' }), R.missed('만원 이하 한식', R.toCondition('만원 이하 한식')), R.missed('', R.toCondition(''))], [true, true, '', '', '']);

  // 넓힌 추천 문장. 카페를 물었는데 한식을 보여 준 뒤에 더했다
  { const N = Names.places(require('../app/places.json')), all = Ask.all(DATA.stores, N, DATA.campus), tidy = l => l.map(x => x.startsWith('특징') ? '특징 ' + x.slice(3).split('·').sort().join('·') : x).sort().join(', '); Ask.ready(DATA.stores);
    const miss = WORDS.보면서.filter(([want, t]) => { const x = Ask.read(all, t), a = [...Object.entries(cells.condition(x.cond)).filter(([, v]) => v).map(([k, v]) => `${k} ${v}`), ...(x.shop ? ['가게 ' + x.shop.name] : [])]; return tidy(a) !== tidy(want.split(', ').filter(Boolean)); });
    same(`추천 질문 ${WORDS.보면서.length}건을 읽는다`, miss.map(x => x.join(' | ')), []);
    same('그 가운데 Solar에 물을 문장은 빼 달라는 말뿐이다', WORDS.보면서.filter(([, t]) => { const x = Ask.read(all, t); return !x.shop && !x.from && R.needCondition(t) && (R.whyNot(t) || !R.toCondition(t).not.length); }).map(x => x[1]), []);
    same('다른 낱말 속에 든 글자를 뜻으로 읽지 않는다', ['기운 나는 보양식', '생일식사 할 곳', '사탕 가게', '서양식', '일식당'].map(t => (q => [q.cat || '', q.words.join()])(R.toCondition(t))), [['', '국물'], ['', ''], ['', ''], ['양식', ''], ['일식', '']]);
    const say = t => { const x = Ask.read(all, t); return [x.shop && '가게 ' + x.shop.name, x.from && '출발 ' + x.from.name, ...Object.entries(cells.condition(x.cond)).filter(([, v]) => v).map(([k, v]) => `${k} ${v}`), x.cond.dish && '메뉴로', x.cond.cheap && '싼 순'].filter(Boolean).join(', '); };
    for (const [t, want] of [['5분 거리 식당', '거리 238'], ['10분 안에 먹을 수 있는 거', '특징 빨리'], ['어제 순대국 먹었는데 오늘은 뭐 먹지', '제외 순대국'], ['속이 안 좋아', '메뉴 죽'], ['배고파 죽겠다', ''], ['맵지 않은 거', '제외 매콤'], ['매운 국물 말고', '제외 매콤·국물'], ['비싸지 않은 데', '싼 순'], ['따뜻한 커피', '종류 카페'], ['점메추', '메뉴로'], ['홈플러스 근처 카페', '출발 홈플러스, 종류 카페'], ['GS25 말고 CU', '가게 CU'], ['가비당 말고 카페', '종류 카페, 제외 가비당']]) same(`이렇게 읽는다: ${t}`, say(t), want);
    { // 음식점 목록에만 있는 가게: 한 줄 제보와 메뉴 질문
      const lines = NAMES['한줄제보'], got = lines.map(([want, t]) => [want, t, Ask.line(all, DATA.stores, t)]);
      same('이름 뒤에 메뉴나 다녀온 이야기를 이어 적어도 그 가게를 찾는다', got.filter(([want, , x]) => (x.list[0] ? x.list[0].name : '없음') !== want).map(x => x[1]), []);
      same('가게를 찾은 한 줄 제보는 Solar에 묻지 않는다', got.filter(([want, t, x]) => want !== '없음' && R.needReport(t, x.known)).map(x => x[1]), []);
      const x = Ask.line(all, DATA.stores, '홍콩반점 홈플러스 짬뽕 맛있어요').p, y = Ask.line(all, DATA.stores, '메가커피 금천 홈플러스 아메리카노 2000원 됐어요').p;
      same('찾은 가게의 결과, 메뉴, 값을 함께 읽는다', [x.result, x.taste, x.menu, y.result, y.menu, y.price], ['ok', true, '짬뽕', 'ok', '아메리카노', 2000]);
      same('목록에만 있는 가게의 메뉴를 물어도 그 가게로 답한다', ['연화루 메뉴 추천해줘', '카페차이 메뉴', '중국성에서 뭐 먹지', '국수집 추천', '동네 보쌈 추천', '짬뽕 메뉴 추천', '오늘 메뉴 추천해줘'].map(t => (Ask.read(all, t).shop || { name: '-' }).name), ['연화루', '카페차이 홈플러스금천점', '중국성', '-', '-', '-', '-']);
      same('메뉴를 모르는 가게는 모른다고 답하고 대신 갈 곳을 보여 준다', (a => [a.title, a.instead.length > 0, a.instead.every(v => R.usable(v.s))])(Ask.about(all, DATA.campus, Ask.read(all, '연화루 메뉴 추천'))), ['연화루의 메뉴는 아직 몰라요', true, true]);
    }
    same('위치를 모르는 곳과 제로페이는 어떻게 골랐는지 알린다', ['마리오아울렛 근처', '홈플러스 근처', '제로페이 되는 곳', '한식'].map(t => Boolean(Ask.wish(t))), [true, false, true, false]);
    same(`고기, 집밥처럼 묶어 부르는 말 ${WORDS.흔한말.length}건을 규칙이 다 읽는다`, WORDS.흔한말.filter(([want, t]) => { const x = Ask.read(all, t), a = Object.entries(cells.condition(x.cond)).filter(([, v]) => v).map(([k, v]) => `${k} ${v}`); return R.whyNot(t) || tidy(a) !== tidy(want.split(', ').filter(Boolean)); }).map(x => x[1]), []);
    { const f = t => Ask.picks(all, DATA.campus, { cond: { ...R.toCondition(t), dist: 1000 } }), meat = f('고기 먹고 싶어'), no = Array.from({ length: 9 }, (_, page) => Ask.picks(all, DATA.campus, { cond: { ...R.toCondition('고기 안 먹어요'), dist: 1000 } }, { page }).top.map(x => x.s)).flat();
      same('고기는 고기 메뉴가 있는 밥집에서 찾고, 못 먹는다고 하면 그런 가게와 순대국집을 뺀다', [meat.top.length > 0, meat.top.every(x => x.s.menus.some(m => R.eats(m.name, '고기'))), meat.top.some(x => x.s.cat === '패스트푸드'), no.length > 0, no.filter(s => /순대|제육|삼겹|버거|곰탕/.test([s.main, ...s.menus.map(m => m.name)].join())).map(s => s.name)], [true, true, false, true, []]);
      same('못 먹는 재료를 말하면 물어보라고 알린다', ['해물 알레르기 있어', '고기 못 먹어요', '고기 먹고 싶어'].map(t => /재료까지는 몰라요/.test(Ask.wish(t))), [true, true, false]); }
    { const f = t => Ask.picks(all, DATA.campus, { cond: R.toCondition(t) }), a = f('간짬뽕'), b = f('얼큰한 국물'); same('이름에 그 음식이 든 곳이 없으면 같은 종류의 가까운 곳이라고 밝힌다', [a.total, a.maybe.length, a.maybe.every(x => x.s.cat === '중식' && !R.usable(x.s)), /중식집을 찾았어요/.test(a.ask), b.total, b.maybe.length > 0], [0, 3, true, true, 0, true]); }
    same('모르는 낱말과 까닭을 가려낸다', ['이국적인 데', '아무거나 상관없는데 삼삼한 걸로', '설탕 없는 걸로', '부담 없는 카페', '카페 추천해줘'].map(t => (x => x && [x.why, x.words.join()])(R.whyNot(t))), [['모르는 말', '이국적인'], ['모르는 말', '삼삼한'], ['무엇을 빼 달라는지 모름', '설탕'], null, null]); }

  // 2. 부르는 때: 규칙이 읽은 문장은 보내지 않는다
  let calls = 0; const count = async () => { calls++; return blank; };
  for (const t of ['만원 이하 한식', '순대국 되는 데 있어?', '300m 안에서 매콤한 거', '돈 없는 날 갈 만한 곳', '뭐 먹지 추천해줘']) await readMeaning('추천', t, count);
  for (const t of ['본죽', '롯데리아 독산점', '행복가득밥집']) await readMeaning('제보', t, count); same('규칙이 다 읽은 추천 질문과 가게 이름만 적은 말은 Solar에 보내지 않는다', calls, 0);
  for (const t of ['매운 거 말고 한식', '돼지고기 안 들어간 거', '국밥은 이제 그만', '새우 못 먹어요']) await readMeaning('추천', t, count); same('빼 달라는 말은 Solar도 읽는다', calls, 4); calls = 0;
  for (const t of ['가비당 안 됐어요', '진영면옥 맛있어요', '본죽 ㄴㄴ', '본죽 됨', '진영면옥 퇴짜 맞았어요', '가비당 QR 자체가 없음']) await readMeaning('제보', t, count); same('규칙이 못 읽은 제보만 Solar에 묻는다', calls, 2); calls = 0;
  for (const t of ['주차 안 돼요', '포장 됩니다', '문 닫았던데', '전화를 안 받네요', '리필 돼요', '할인 안 돼요', '이해가 안 돼요 왜 이렇게 비싼지']) await readMeaning('제보', '진영면옥 ' + t, count); same('결제가 아닌 이야기는 결제 결과로 읽지 않고, 문을 닫았다는 말만 Solar에 묻는다', calls, 1);
  same('주차나 포장 이야기로 결제 결과를 정하지 않는다', ['주차 안 돼요', '포장 됩니다', '예약 됐어요', '단체 불가', '와이파이 됩니다', '간판이 예쁘네요'].map(t => R.readReport('진영면옥 ' + t, DATA.stores).result), Array(6).fill('check'));
  same('규칙이 읽은 제보는 Solar 없이 결과를 골라 둔다', await Promise.all(['가비당 안 됐어요', '본죽 포장은 되는데 식권은 안 됨', '본죽 됨'].map(async t => { const x = await readMeaning('제보', t, count); return [x.result, x.by]; })), [['no', '규칙'], ['no', '규칙'], ['ok', '규칙']]); calls = 0;
  for (const t of ['돈까스 먹고 싶은데 지갑이 얇아', '국밥 먹을 건데 곧 수업', '커피 마시고 싶은데 다리 아파서 멀리 못 가']) await readMeaning('추천', t, count); for (const t of ['10분 안에 먹고 들어가야 돼', '아무거나 빨리', '든든한 국밥집']) await readMeaning('추천', t, count); same('읽은 조건 말고 돈, 시간, 거리 이야기가 남았을 때만 Solar에 묻는다', calls, 3);
  same('읽은 조건은 두고 놓친 것만 더한다', (q => [q.menu, q.cat, q.words, q.cheap])(await readMeaning('추천', '돈까스 먹고 싶은데 지갑이 얇아', says({ ...blank, cat: '한식', menu: '', want: ['저렴', '국물'] }))), ['돈까스', undefined, [], true]);
  let got = ''; await readMeaning('추천', '010-1234-5678 a@b.com 이국적인 데', async (k, t) => { got = t; return blank; }); same('연락처를 지우고 보낸다', /010|@/.test(got), false);

  // 3. 추천: 정해진 값만 받는다
  const reco = x => readMeaning('추천', '이국적인 데', says({ ...blank, ...x }));
  same('놓친 특징을 채운다', (await reco({ want: ['국물'] })).words, ['국물']);
  same('목록에 없는 값과 문장에 없는 메뉴는 버린다', (q => [q.cat, q.menu, q.words])(await reco({ cat: '태국식', menu: '갈비탕', want: ['달콤'] })), [undefined, undefined, []]);
  same('Solar가 준 거리, 가격, 가게는 쓰지 않는다', (q => [q.dist, q.budget, q.store])(await reco({ dist: 5000, budget: 99999, store: 's01' })), [undefined, undefined, undefined]);
  same('원하는 것과 뺄 것이 겹치면 뺀다', (q => [q.words, q.not])(await readMeaning('추천', '국물 없는 걸로', says({ ...blank, want: ['국물'], avoid: ['국물'] }))), [[], ['국물']]);

  // 4. 제보: 결과가 다르면 정하지 않는다
  const report = (t, x) => readMeaning('제보', t, says({ result: 'check', shop: '', menu: '', ...x }));
  same('규칙이 모르는 결과를 채운다', (await report('롯데리아 결제되는 줄 알았는데 아니래요', { result: 'no' })).result, 'no');
  const vague = '롯데리아 가산점은 되는데 독산점은 안 돼요', each = async t => { const o = []; for (const x of ['ok', 'no', 'check']) o.push((await report(t, { result: x })).result); return o; };
  same('끝까지 엇갈리는 제보는 Solar가 안다고 해도 정하지 않는다', await each(vague), ['check', 'check', 'check']);
  same('다른 것으로 냈다는 말과 두 번 뒤집은 말은 Solar가 안다고 해도 정하지 않는다', [await each('진영면옥 네이버페이는 받네요'), await each('진영면옥 맛있어요 계좌이체 했어요'), await each('진영면옥 결제가 안 되는 건 아닌데 사장님이 싫어해요')], [['check', 'check', 'check'], ['check', 'check', 'check'], ['check', 'check', 'check']]);
  same('막혀서 카드로 냈다는 말은 Solar도 안 된다고 읽을 때만 골라 둔다', await each('진영면옥 결국 내 카드로 냄'), ['check', 'no', 'check']);
  same('규칙이 읽은 결과와 Solar의 답이 반대면 묻고, Solar가 모르겠다고만 하면 규칙의 답을 골라 둔다', await each('가산초밥 모둠초밥 1만 2천원 비플 됩니다'), ['ok', 'check', 'ok']);
  same('규칙이 읽었으면 그대로 두고, 규칙은 모르고 Solar만 알면 그 결과를 골라 둔다', [await each('진영면옥 퇴짜 맞았어요'), await each('진영면옥 QR 자체가 없음')], [['no', 'no', 'no'], ['ok', 'no', 'check']]);
  same('빠꾸먹음과 묻는 말을 됐다고 읽지 않는다', ['진영면옥 빠꾸먹음', '진영면옥 비플 됨?', '진영면옥 됐어요?', '진영면옥 가능한가요?'].map(t => R.readReport(t, DATA.stores).result), ['no', 'check', 'check', 'check']);
  same('묻는 말은 Solar가 됐다고 읽어도 정하지 않는다', (await report('가산초밥 비플 되나요?', { result: 'ok' })).result, 'check');
  same('Solar 답이 없으면 확실하지 않은 결과는 정하지 않는다', (await mute(() => readMeaning('제보', vague, async () => null))).result, 'check');
  same('정해지지 않은 결과는 받지 않는다', (await report('진영면옥 비플 그거 했어요', { result: '가능' })).result, 'check');
  same('목록에 없는 가게 이름을 읽는다', (await report('가산초밥 모둠초밥 1만 2천원 비플 됩니다', { result: 'ok', shop: '가산초밥', menu: '모둠초밥' })).name, '가산초밥');
  same('문장에 없는 가게 이름은 버린다', (await report('비플 안 되는 곳 많네요', { result: 'no', shop: '진미식당' })).name, '');
  same('목록에 있는 가게는 규칙이 찾은 이름을 쓴다', (await report('롯데리아 되는 줄 알았는데 아니래요', { result: 'no', shop: '되는' })).name, '롯데리아 독산점');

  same('섞인 말도 하나로 좁혀지면 Solar에 묻지 않는다', ['롯데리아 키오스크는 안 되고 카운터에서 결제됐어요', '어제는 됐는데 오늘은 가비당 안 되네요', '수앤지 제로페이는 안 되고 비플은 됩니다', vague].map(t => R.needReport(t, DATA.stores)), [false, false, false, true]);
  same('Solar가 준 줄임말도 원래 메뉴 이름으로 적는다', (await report('진영면옥 평냉 되는지 몰랐는데 비플 그거 했어요', { result: 'ok', menu: '평냉' })).menu, '평양냉면');
  same('가게 이름에 든 음식은 메뉴로 적지 않는다', (await report('빨간불 쭈꾸미 비플 그거 했어요', { result: 'ok', menu: '쭈꾸미' })).menu, '');
  // 됐다는 말과 안 됐다는 말이 섞인 제보. 앞은 읽어야 할 결과
  for (const [want, t] of [['ok', '롯데리아 키오스크는 안 되고 카운터에서 결제됐어요'], ['ok', '롯데리아 키오스크만 되고 카운터는 안 된대요'], ['ok', '수앤지 제로페이는 안 되고 비플은 됩니다'], ['no', '진미식당 카드는 되는데 비플은 안 된대요'], ['no', '어제는 됐는데 오늘은 가비당 안 되네요'], ['ok', '원래 안 됐는데 지금은 구천동 순대국 돼요'], ['ok', '진미식당 앞 손님은 안 됐는데 저는 됐어요'], ['ok', '파리바게뜨 케이크는 안 되고 빵은 비플 돼요'], ['ok', '자작나무 카페 처음엔 튕겼는데 다시 찍으니까 결제됨'], ['no', '본죽 비플 되냐고 물어봤더니 안 된대요'], ['check', '롯데리아 키오스크는 안 돼요'], ['check', '가비당 카드로 결제했어요'], ['check', 'GS25 줄이 길어서 결제 안 하고 나왔어요']]) same(`섞인 제보: ${t}`, R.readReport(t, DATA.stores).result, want);
  // 헷갈리는 제보를 거꾸로 읽지 않는다. 모르면 check로 두어 사용자가 고르게 한다
  const wrong = Object.values(MIXED).flat().filter(([want, t]) => { const r = R.readReport(t, DATA.stores), got = want.includes(':') ? `${r.store ? r.store.name : ''}:${r.result}` : r.result; return r.result !== 'check' && !want.split(' ').includes(got); }).map(([want, t]) => `${want} | ${t}`);
  same('헷갈리는 제보 130건을 거꾸로 읽지 않는다', wrong, []);
  same('이름의 띄어쓰기가 달라도 찾고, 이름 뒤의 메뉴는 남긴다', ['정든 순대국 결제됐어요', '안 될 줄 알았는데 관사부 간짬뽕 되네요', '북창동 순두부찌개 식권으로 먹음', 'CU 예스점 도시락 비플 됨'].map(t => (r => [r.store && r.store.id, r.menu])(R.readReport(t, DATA.stores))), [['s02', ''], ['s18', '간짬뽕'], ['s20', '순두부찌개'], ['s11', '도시락']]);

  // 먹고 남긴 말은 비플페이로 결제했다는 말로 읽는다. 결제 이야기가 있으면 그쪽을 따르고, 먹어 보지 않은 말은 정하지 않는다
  { const L = Object.values(TASTE).flat(), miss = L.filter(([want, t]) => !want.split(' ').includes(R.readReport(t, DATA.stores).result)).map(x => x.join(' | '));
    same(`먹고 남긴 말 ${L.length}건을 읽는다`, miss, []);
    same('맛있다는 말로 읽었다고 표시한다', ['소공동뚝배기집 맛있어요', '소공동뚝배기집 맛있고 비플도 돼요', '소공동뚝배기집 맛있어요?'].map(t => (r => [r.store.id, r.result, Boolean(r.taste)])(R.readReport(t, DATA.stores))), [['s19', 'ok', true], ['s19', 'ok', false], ['s19', 'check', false]]);
    same('목록에 없는 가게의 맛 이야기는 규칙만으로 정하지 않는다', (r => [r.store, r.result, r.sure])(R.readReport('새마을식당 맛있어요', DATA.stores)), [null, 'check', false]); }

  // 5. 실패하면 추천은 규칙으로 읽고, 제보는 정하지 않는다
  await mute(async () => { for (const [n, f] of [['오류', async () => { throw new Error('x'); }], ['빈 답', async () => null]]) same(`Solar ${n}이면 제보의 결과를 정하지 않고 묻는다`, (x => [x.result, x.menu, x.slow])(await readMeaning('제보', '진영면옥 평양냉면 스무스하게 넘어감', f)), ['check', '평양냉면', true]); });
  same('키가 없으면 제보의 결과를 정하지 않는다', (await readMeaning('제보', '진영면옥 스무스하게 넘어감')).result, 'check');
  await mute(async () => { for (const [n, f] of [['오류', async () => { throw new Error('x'); }], ['빈 답', async () => null]]) same(`Solar ${n}이면 규칙으로 읽는다`, (await readMeaning('추천', '느끼한 거 말고 한식', f)).by, '규칙'); });
  same('키가 없으면 규칙으로 읽는다', (await readMeaning('추천', '이국적인 데')).by, '규칙');

  // 상황만 말한 질문: 고르는 데 쓰는 칸, 모른다고 답하는 칸, 점심이 아닌 말
  {
    const all = Ask.all(DATA.stores, [], DATA.campus), go = async (t, x) => { const c = await readMeaning('추천', t, says({ ...blank, ...x })), f = Ask.refine(all, t, c), a = Ask.picks(all, DATA.campus, { cond: f.cond }, { seed: 7 }); return { c, a, note: f.note || Ask.wish(t, c), missed: R.missed(t, c) }; };
    const solo = await go('오늘 나만 남았네', { unknown: ['혼자'] }); same('알아들었지만 자료가 없으면 모른다고 말하고 추천은 한다', [solo.note, solo.missed, solo.a.top.length], ['혼자 먹기 좋은지는 아직 몰라요. 아는 조건으로만 골랐어요.', '', 3]);
    const full = await go('오늘 나 합격했어!', { want: ['가격높은'] }); ok('식권 금액에 가까운 메뉴가 있는 곳부터 고른다', full.a.top.length === 3 && full.a.top[0].s.menus.some(m => m.price === 12000) && /식권 금액에 가까운/.test(full.a.how), full.a.how);
    same('꽉 채워 쓰고 싶다는 말은 Solar 없이 읽는다', [R.toCondition('꽉 채워서 쓰고 싶어').full, R.needCondition('꽉 채워서 쓰고 싶어'), R.toCondition('배를 꽉 채울 국밥').full], [true, false, undefined]);
    const both = await go('한 명은 매운 거, 난 못 먹어', { want: ['골고루', '매콤'], avoid: ['매콤'] }); same('입맛이 다르면 한쪽 맛으로 고르지 않고 메뉴가 많은 곳부터 고른다', [both.c.words, both.c.not, both.a.top[0].s.name], [[], [], '수앤지 김밥천국']);
    const soft = await go('이 뽑아서 씹질 못해', { want: ['부드러운'] }); ok('부드러운 음식을 파는 곳만 고른다', soft.a.top.length > 0 && soft.a.top.every(x => x.s.menus.some(m => /죽|순두부/.test(m.name))), soft.a.top.map(x => x.s.name));
    const near = await go('우산 없는데', { mean: '비가 와서 가까운 곳이 필요함', want: ['가까이'] }); same('상황에서 읽은 까닭으로 가까운 곳을 고른다', near.c.near, true);
    const turn = await go('또 국밥은 좀…', { avoid_menu: '국밥' }); same('규칙이 거꾸로 읽은 음식은 Solar를 따라 뺀다', [turn.c.words, turn.c.not.includes('국물'), turn.a.top.some(x => x.s.tags.includes('국물'))], [[], true, false]);
    for (const talk of ['결제', '불만', '식권', '잡담']) { const x = await go('남은 금액은 없어져?', { talk, want: ['저렴'] }); same(`점심이 아닌 말에는 가게를 늘어놓지 않는다: ${talk}`, [x.a.top.length, x.a.maybe.length, x.a.talk.say === x.note], [0, 0, true]); }
    same('음식을 찾는 말을 잡담으로 읽어도 추천은 한다', (await go('매운 거 말고 한식', { talk: '잡담' })).a.top.length > 0, true);
    same('먹을 곳을 찾는 말은 식권 질문으로 넘기지 않는다', (await go('차액 안 내고 먹을 수 있는 데', { mean: '차액을 내지 않고 먹을 곳이 필요함', talk: '식권' })).a.top.length, 3);
    same('추천 칸에 적은 결제 이야기를 가려낸다', ['국밥집에서 비플 결제 됐어요', '어제 간 분식집 카드만 받더라', '비플페이 되는 카페', '식권으로 먹기 좋은 국밥'].map(R.payTalk), ['yes', 'maybe', '', '']);
    const old = { ask: async () => ({ cat: '없음', menu: '', want: ['국물'], avoid: [], avoid_menu: '' }), keep: async () => {}, hints: async () => [] }; let n = 0; await readMeaning('추천', '이국적인 데', async () => { n++; return blank; }, old); same('새 칸이 없던 때에 담아 둔 뜻은 다시 묻는다', n, 1);
  }
  same('나머지만 다르게 낸 말은 결제된 것이고, 안 됐거나 묻는 말은 아니다', ['만 원까진 되고 나머진 카드', '초과한 이천 원만 현금으로 내고 식권 찍었어', '비플 안 돼서 만 원은 카드로 냈어', '잔액이 모자라서 카드로 냈어', '나머지는 카드로 내도 되나요', '반은 네이버페이 나머지는 카드로 냈어'].map(t => (r => r.result)(R.readReport(t, DATA.stores))), ['ok', 'ok', 'no', 'check', 'check', 'check']);
  same('얼마를 다르게 냈다는 말은 Solar가 반대로 읽어도 안 된다고 정하지 않는다', (await Promise.all(['ok', 'no'].map(result => readMeaning('제보', '식권 금액만큼만 긁고 삼천 원은 현금', says({ result, shop: '', menu: '' }))))).map(x => x.result), ['ok', 'check']);
  same('얼마부터 된다는 말은 규칙도 Solar도 안 된다고 정하지 않는다', (await Promise.all(['팔천 원 넘어야 찍어 준대', '만원 안 넘으면 비플 안 받는대', '최소 금액 안 되면 결제 안 해 준대', '오천원부터 결제 가능하대', '비플 결제 안 됐어요'].map(t => readMeaning('제보', t, says({ result: 'no', shop: '', menu: '' }))))).map(x => x.result), ['check', 'check', 'check', 'check', 'no']);
  same('음식 이름이 나와도 찾는 말이 아니면 Solar의 뜻을 따르고, 찾는 말이면 규칙을 따른다', await Promise.all([['소주를 몇 병을 깠는지 기억도 안 나', { want: ['국물'] }], ['카레 먹고 싶은데 지갑이 얇아', { want: ['저렴', '국물'] }]].map(async ([t, x]) => (c => [c.menu || '', c.words])(await readMeaning('추천', t, says({ ...blank, ...x }))))), [['', ['국물']], ['카레', []]]);
  same('이미 먹은 이야기와 이 서비스에 거는 말은 Solar에 묻는다', ['카레를 사흘 내리 먹었더니', '넌 이름이 뭐야', '카레 먹고 싶어'].map(R.needCondition), [true, true, false]);

  // 추천에서 돌려 말한 조건과 빼 달라는 말
  { const f = (t, x) => readMeaning('추천', t, says({ ...blank, ...x })), a = await f('월말이라 지갑이 얇아요', { want: ['저렴'] }), b = await f('비 와서 멀리 못 가', { want: ['가까이'] }), c = await f('국밥은 이제 그만', { avoid: ['국물'], avoid_menu: '국밥' }), d = await f('매운 거 말고 한식', { cat: '중식', want: ['빨리'], avoid: ['매콤'] });
    same('돌려 말한 싼 곳과 가까운 곳을 읽고, 읽었으면 못 읽었다고 알리지 않는다', [a.cheap, R.missed('월말이라 지갑이 얇아요', a), b.near, b.dist, R.missed('비 와서 멀리 못 가', b)], [true, '', true, 300, '']);
    same('빼 달라는 말은 둘 가운데 하나만 읽어도 빼고, 찾는 조건은 규칙이 다 읽었으면 바꾸지 않는다', [c.words, c.not, d.cat, d.words, d.not], [[], ['국물', '국밥'], '한식', [], ['매콤']]);
    same('음식 이름을 빼 달라고 하면 말하지 않은 맛과 종류까지 빼지 않는다', [(await f('새우 못 먹어요', { avoid: ['매콤'], avoid_menu: '새우' })).not, (await f('밥 말고 간단히 때울 거', { avoid: ['한식'], avoid_menu: '밥' })).not, (await f('맵찔이 추천 좀', { avoid: ['매콤'] })).not], [['새우'], ['밥'], ['매콤']]);
    same('값을 적었으면 싼 순서로 바꾸지 않는다', Boolean((await f('7천원대로 가능한 데 있음?', { want: ['저렴'] })).cheap), false);
    same('됐다, 패스, 어제도 먹었다는 말을 찾는 말로 읽지 않는다', ['짬뽕은 됐고 다른 거', '김밥은 오늘 패스', '햄버거는 어제도 먹었잖아', '편의점은 질리도록 먹었어', '매운 거 먹으면 배 아파', '안 맵고 국물 있는 거', '고기 한 점도 안 든 걸로'].map(t => (q => [q.cat || q.menu || '', q.words.join(), q.not.join()])(R.toCondition(t))), [['', '', '짬뽕'], ['', '', '분식'], ['', '', '패스트푸드'], ['', '', '편의점'], ['', '', '매콤'], ['', '국물', '매콤'], ['', '', '고기']]);
    same('까닭이 없으면 가까운 곳으로 좁히지 않는다', Boolean((await f('콘센트 있는 데', { want: ['가까이'] })).near), false);
    same('Solar도 모르면 모른다고 알린다', Boolean(R.missed('여자친구랑 갈 만한 데', await f('여자친구랑 갈 만한 데', {}))), true);
    same('빼 달라는 말을 찾는 말로 읽지 않는다', ['돼지고기 안 들어간 거', '국밥은 이제 그만', '밀가루 안 먹어요', '순두부찌개 물렸어요'].map(t => (q => [q.menu || '', q.words.join(), q.not.join()])(R.toCondition(t))), [['', '', '고기'], ['', '', '국물'], ['', '', '밀가루'], ['', '', '순두부찌개']]); }
  // 제로페이를 직접 물었을 때
  { const all = Ask.all(DATA.stores, [], DATA.campus), f = (t, m) => Ask.picks(all, DATA.campus, { cond: { ...R.toCondition(t), ...m } }), a = f('제로페이 되는 데 어디야'), b = f('제로페이 되는 국밥집'), c = f('한식'), d = f('제로페이 말고 비플'), e = f('제로페이 되는 라멘');
    same('제로페이만 확인된 가게를 따로 보여 주고 추천과 섞지 않는다', [a.zero.length, [...a.zero, ...b.zero].every(x => R.zeroOnly(x.s)), b.zero.length > 0, b.zero.every(x => x.s.tags.includes('국물')), [...a.top, ...b.top].every(x => R.usable(x.s)), b.maybe.some(x => R.zeroOnly(x.s))], [3, true, true, true, true, false]);
    same('제로페이를 묻지 않았으면 보여 주지 않고, 맞는 곳이 없으면 비워 둔다', [c.zero, d.zero, e.zero], [[], [], []]); }

  // 사용자가 고른 답을 예문으로 모으기
  { const db = memory(), L = makeLunch(db).learn; let seen = null; const ask = t => readMeaning('제보', t, async (k, s, h) => { seen = h; return { result: 'check', shop: '', menu: '' }; }, L);
    await L.pick('진영면옥 문전박대 당했어요', 'no'); await L.pick('본죽에서 김민수님이랑 문전박대 당함 010-1234-5678', 'no'); await ask('가비당 문전박대 당했네요');
    same('고른 답을 가게와 사람 이름, 연락처를 지우고 담아 닮은 말에 예문으로 보여 준다', [/진영|본죽|민수|010/.test(JSON.stringify(db.picked)), seen.map(x => x.result)], [false, ['no', 'no']]);
    await ask('가비당 스무스하게 넘어감'); same('닮지 않은 말에는 보여 주지 않는다', seen, []);
    await L.pick('가비당 삑 소리 나고 끝', 'ok'); await ask('본죽 삑 소리 나고 끝'); const one = seen.length; await L.pick('롯데리아 삑 소리 나고 끝', 'no'); await ask('진영면옥 삑 소리 나고 끝'); same('사람마다 다르게 고른 말은 예문으로 쓰지 않는다', [one, seen.length], [1, 0]);
    const n = db.picked.length; await L.pick('가비당 결제 안 됐어요', 'ok'); await L.pick('가비당', 'ok'); await L.pick('없는초밥집 문전박대 당했어요', 'no'); same('규칙이 확실히 읽은 뜻과 반대이거나, 이름뿐이거나, 가게를 모르면 담지 않는다', db.picked.length, n);
    same('예문만으로 결제 말을 배우지는 않는다', [db.lessons.length, R.readReport('진영면옥 QR 찍고 나옴', DATA.stores).result], [0, 'check']);
    await readMeaning('제보', '진영면옥 QR 찍고 나옴', async () => ({ result: 'no', shop: '', menu: '' }), L); await L.pick('진영면옥 QR 찍고 나옴', 'ok'); let again = 0; await readMeaning('제보', '진영면옥 QR 찍고 나옴', async () => { again++; return { result: 'ok', shop: '', menu: '' }; }, L); same('사용자가 다르게 골랐으면 담아 둔 뜻을 버리고 다시 묻는다', again, 1);
    await readMeaning('제보', '가산초밥 결제 안 됐어요', async () => ({ result: 'ok', shop: '', menu: '' }), L); same('규칙과 Solar의 뜻이 반대인 제보도 까닭과 함께 보여 준다', (await L.list()).rows.some(x => x.why === '규칙과 Solar의 뜻이 반대'), true);
    await L.act({ act: 'unpick', text: 'QR 찍고 나옴' }); same('예문을 지울 수 있다', (await L.list()).picks.some(x => x.text === 'QR 찍고 나옴'), false);
    const cut = makeLunch({ ...db, picks: async () => { throw new Error('끊김'); } }).learn; same('예문을 불러오지 못해도 제보는 읽는다', (await mute(() => readMeaning('제보', '진영면옥 문전박대 당했어요', async () => ({ result: 'no', shop: '', menu: '' }), cut))).result, 'no'); }

  // 6. 못 읽은 말을 모아 배우기
  { const day = { at: new Date('2026-12-30T03:00:00Z') }, db = memory(() => day.at), lunch = makeLunch(db, () => day.at), L = lunch.learn; let asked = 0;
    const solar = x => async () => { asked++; return { ...blank, ...x }; }, ask = (t, x) => readMeaning('추천', t, solar(x), L), learn = (word, means) => L.act({ act: 'learn', word, means }), read = async t => { await lunch.now(); return R.toCondition(t); };
    const first = await ask('기력 보충 되는 거', { want: ['국물'] }), second = await ask('기력 보충 되는 거', { want: ['매콤'] });
    same('같은 문장은 Solar에 다시 묻지 않고 전에 읽은 뜻을 쓴다', [asked, first.words, second.words, second.old], [1, ['국물'], ['국물'], true]);
    await ask('김민수님이랑 이국적인 데 010-1234-5678', { cat: '양식' }); ok('이름과 연락처를 지운 문장만 담는다', !/김민수|010/.test(JSON.stringify(db.missed)), db.missed.map(x => x.text));
    await ask('이국적인 곳', { cat: '양식' }); same('두 번까지는 배우지 않는다', [db.lessons.length, (await read('이국적인 음식')).cat], [0, undefined]);
    await ask('이국적인 음식 있나', { cat: '양식' }); same('세 번 같은 뜻으로 읽으면 스스로 배우고, 규칙이 바로 읽는다', [db.lessons.map(x => [x.word, x.means, x.via]), (await read('이국적인 음식')).cat, R.needCondition('이국적인 음식')], [[['이국적인', 'cat:양식', '스스로']], '양식', false]);
    const was = asked; await ask('이국적인 거 먹자', {}); same('배운 말은 Solar에 묻지 않는다', asked, was);
    for (const [t, x] of [['삼삼한 거', { cat: '한식' }], ['삼삼한 데', { cat: '카페' }], ['삼삼한 곳', { cat: '한식' }]]) await ask(t, x); same('뜻이 갈리는 말은 스스로 배우지 않는다', db.lessons.length, 1);
    for (let i = 0; i < 4; i++) await readMeaning('제보', '진영면옥 비플 그거 했어요', async () => ({ result: 'ok', shop: '', menu: '' }), L); same('결제 말은 여러 번 읽어도 스스로 배우지 않는다', db.lessons.length, 1);
    same('이미 읽는 말, 다른 가게의 이름, 형식이 다른 말은 배우지 않는다', (await Promise.all([['한식', 'cat:카페'], ['커피', 'cat:한식'], ['가비당', 'store:s09'], ['맛있어요', 'pay:no'], ['ㅋ', 'skip'], ['삼삼한', 'cat:태국식'], ['삼삼한', 'store:zz']].map(x => learn(...x)))).map(x => Boolean(x.error)), Array(7).fill(true));
    ok('배우면 채점 문장이 틀리는 말은 배우지 않는다', /문장을 틀려요/.test((await learn('만원', 'skip')).error) && db.lessons.length === 1, await learn('만원', 'skip'));
    await learn('메가독산', 'store:s09'); same('가게 별명을 배우면 그 이름으로 찾는다', [Names.one((await lunch.shops()).all, '메가독산').id, (await lunch.state()).words.map(x => x.means)], ['s09', ['cat:양식', 'store:s09']]);
    await learn('그거 했어요', 'pay:ok'); await lunch.now(); same('확인하고 배운 결제 말은 제보에서 바로 읽는다', R.readReport('진영면옥 비플 그거 했어요', DATA.stores).result, 'ok');
    await L.name('없는초밥집'); const list = await L.list(); same('못 읽은 까닭과 함께 보여 주고, 이제 읽는 말은 뺀다', [list.rows.map(x => [x.kind, x.why]).sort().map(String), list.read > 2], [['가게,목록에 없는 이름', '추천,모르는 말', '추천,모르는 말', '추천,모르는 말', '추천,모르는 말'], true]);
    for (const w of ['이국적인', '메가독산', '그거 했어요']) await L.act({ act: 'forget', word: w }); await L.act({ act: 'drop', kind: '가게', text: '없는초밥집' }); same('잊고 지울 수 있다', [db.lessons.length, (await read('이국적인 음식')).cat, db.missed.some(x => x.kind === '가게')], [0, undefined, false]);
    const cut = makeLunch({ ...db, miss: async () => { throw new Error('끊김'); }, got: async () => { throw new Error('끊김'); }, words: async () => { throw new Error('끊김'); } }, () => day.at);
    same('저장소가 끊겨도 문장은 읽는다', await mute(async () => [(await readMeaning('추천', '기력 보충 되는 거', says({ ...blank, want: ['국물'] }), cut.learn)).words, (await cut.state()).stores.length]), [['국물'], 58]); }

  // 위치를 모르는 가게에 '됐어요'가 오면 바로 올라가고, 찾기 검색으로도 나온다
  { const seed = DATA.stores.find(s => s.id === 's20'), was = { lat: seed.lat, lon: seed.lon, check: seed.check }; Object.assign(seed, { lat: null, lon: null, check: '모름' }); // 위치를 모르던 때로 되돌려 본다
    const lunch = makeLunch(memory()), who = 'w'.repeat(32), sent = await lunch.report({ store: 's20', result: 'ok' }, who, '런치봇'), all = (await lunch.shops()).all, pick = (q, x = {}) => Ask.picks(all, DATA.campus, { cond: { ...R.toCondition(q), ...x } }, {}).lost.map(s => s.id), ids = (q, k = 'known') => Ask.search(all, q)[k].map(s => s.id);
    same('위치를 몰라도 제보하면 바로 올라간다', [sent.after, sent.placed, /바로 올렸어요/.test(State.say(sent)), /지도에 찍어/.test(State.say(sent))], ['one', false, true, true]);
    same('조건에 맞으면 위치를 모르는 곳으로 따로 추천한다', [pick('순두부찌개'), pick('국물'), pick('커피'), pick('한식 만원 이하'), pick('가까운 한식')], [['s20'], ['s20'], [], [], []]);
    const bot = await (await handle({ type: 2, channel_id: process.env.DISCORD_CHANNEL_ID, member: { user: { id: '1' } }, data: { name: '추천', options: [{ name: '조건', value: '순두부찌개' }] } }, lunch)).later(); ok('런치봇도 따로 보여 주고 위치를 찍을 링크를 준다', bot.embeds[0].fields.some(f => f.name === '결제되지만 위치를 모르는 곳' && /spot=s20/.test(f.value)), bot);
    same('검색은 이름, 메뉴, 종류로 찾고 위치를 모르는 곳도 준다', [ids('북창동'), ids('순두부찌개'), ids('스벅').length, ids('스벅', 'more').length > 0, ids('카페').includes('s14'), ids('없는초밥집').length, ids(' ').length], [['s20'], ['s20'], 0, true, true, 0, 0]);
    const at = await lunch.report({ store: 's20', result: 'check', spot: { lat: DATA.campus.lat + 0.001, lon: DATA.campus.lon } }, who, '웹'); same('위치를 찍으면 지도와 추천 차례에 바로 들어간다', [at.placed, Ask.picks((await lunch.shops()).all, DATA.campus, { cond: R.toCondition('순두부찌개') }, {}).top.map(x => x.s.id)], [true, ['s20']]); Object.assign(seed, was); }

  // 물은 음식과 상관없는 가게를 고르지 않는다
  { const lunch = makeLunch(memory()), shops = await lunch.shops(), all = shops.all, D = DATA.campus, fit = q => { const x = Ask.read(all, q), r = Ask.refine(all, q, x.cond); return { ...Ask.picks(all, D, { cond: r.cond }, { seed: 7 }), note: r.note }; }, sells = (x, rx) => rx.test([x.s.name, x.s.main, ...x.s.menus.map(m => m.name)].join(' '));
    const reply = async o => (await (await handle({ type: 2, channel_id: process.env.DISCORD_CHANNEL_ID, member: { user: { id: '1' } }, data: { name: '추천', options: Object.entries(o).map(([name, value]) => ({ name, value })) } }, lunch)).later());
    const spelled = ['쭈꾸미', '주꾸미', '쭈구미', '쮸꾸미', '쭈꾸미'.normalize('NFD'), '쭈꾸미볶음', '쭈삼'].map(w => fit(w + ' 추천해줘')); ok('쭈꾸미를 어떻게 적어도 쭈꾸미 파는 곳만 나온다', spelled.every(p => p.top.length > 0 && [...p.top, ...p.far, ...p.dear].every(x => sells(x, /쭈꾸미/))), spelled.map(p => p.top.map(x => x.s.name)));
    same('흔히 다르게 적는 이름을 읽는다', ['김치찌게', '된장찌게', '순댓국', '떡볶기', '떡뽁이', '육계장', '돈카츠', '돈가스', '자장면', '물냉', '뚝불', '스시'].map(w => R.toCondition(w + ' 먹고 싶어').menu), ['김치찌개', '된장찌개', '순대국', '떡볶이', '떡볶이', '육개장', '돈까스', '돈까스', '짜장면', '냉면', '뚝배기불고기', '초밥']);
    same('음식 이름을 통째로 찾는다', ['오징어덮밥', '순대볶음', '김치볶음밥'].map(w => { const p = fit(w + ' 추천'), L = [...p.top, ...p.dear]; return L.length > 0 && L.every(x => x.s.menus.some(m => m.name.includes(w))); }), [true, true, true]);
    same('이름만 다른 같은 음식을 놓치지 않는다', ['순두부찌개', '순대국밥', '만둣국', '참치김치찌개', '짬뽕라면', '얼큰수제비'].map(w => fit(w + ' 추천').top[0]?.s.name), ['수앤지 김밥천국', '정든소문난순대국', '수앤지 김밥천국', '수앤지 김밥천국', '수앤지 김밥천국', '수앤지 김밥천국']);
    { const lone = all.filter(s => s.status === 'ok' && s.lat && R.meters(s, D) <= 500).flatMap(s => s.menus.filter(m => !m.side && !(m.price > 12000)).map(m => [s, m.name.replace(/\(.*?\)|\s*1인분|\s+정식$/g, '').trim()])).filter(([s, w]) => { const p = fit(w + ' 추천'); return !Ask.read(all, w + ' 추천').shop && p.total <= 3 && ![...p.top, ...p.dear].some(x => x.s === s); }); same('메뉴판에 있는 이름으로 물으면 그 가게가 빠지지 않는다', lone.map(([s, w]) => s.name + ' ' + w), []); }
    same('삼각김밥과 컵라면은 편의점에서 찾는다', ['삼각김밥', '컵라면'].map(w => { const L = fit(w + ' 추천').top; return L.length > 0 && L.every(x => x.s.cat === '편의점'); }), [true, true]);
    same('글자만 겹치는 음식을 고르지 않는다', [fit('짬뽕').top.length, fit('수육').maybe.some(x => /수육개장/.test(x.s.name)), R.toCondition('베이커리 추천').menu, fit('커리').maybe.some(x => /베이커리/.test(x.s.name))], [0, false, undefined, false]);
    const odd = fit('슈바인학센 추천해줘'); same('찾지 못하면 아무 데나 고르지 않고 알린다', [odd.top.length, odd.far.length, odd.maybe.length, /‘슈바인학센’은 아직 모르는 말이라/.test(odd.note)], [0, 0, 0, true]);
    ok('비슷한 곳을 골랐으면 그렇다고 적는다', /‘도가니탕’을 파는 것이 확인된 곳은 아직 없어서/.test(fit('도가니탕 추천').note), fit('도가니탕 추천').note);
    const none = await mute(() => reply({ 조건: '슈바인학센 추천해줘' })), bare = await reply({}), nfd = await reply({ 조건: '쭈꾸미 추천해줘'.normalize('NFD') }); same('런치봇도 물어본 말을 적고, 못 찾으면 가게를 늘어놓지 않는다', [none.embeds[0].fields || [], none.embeds[0].author.name, none.components[0].components[0].label, /찾는 음식을 적지 않아서/.test(bare.embeds[0].description), nfd.embeds[0].fields[0].name], [[], '물어본 말: 슈바인학센 추천해줘', '조건 없이 추천받기', true, '1. 쭈꾸미랑낙지랑']);
    const rice = await reply({ 조건: '정든소문난순대국 메뉴' }), id = rice.components.flatMap(r => r.components).find(b => b.label === '메뉴 더 보기').custom_id, every = (await (await handle({ type: 3, channel_id: process.env.DISCORD_CHANNEL_ID, member: { user: { id: '1' } }, message: { flags: 0 }, data: { custom_id: id } }, lunch)).later()).embeds[0].fields[0]; same('메뉴 더 보기를 누르면 식권 금액 안의 것부터 모두 나온다', [every.name, every.value.split('\n').length, every.value.split('\n').slice(0, 4).every(l => /(?:8|10|11|12),000원$/.test(l))], ['정든소문난순대국 (18개)', 18, true]);
    same('금액을 넘는 메뉴가 많으면 개수만 적는다', (({ x }) => Ask.about(all, D, x).say)({ x: Ask.read(all, '정든소문난순대국 메뉴 추천') }), '12,000원을 넘는 메뉴 14개는 뺐어요.');
    const big = await (await handle({ type: 3, channel_id: process.env.DISCORD_CHANNEL_ID, member: { user: { id: '1' } }, message: { flags: 0 }, data: { custom_id: 'l|s02,s07,s19,s20' } }, lunch)).later(); ok('메뉴가 많아도 디스코드가 받는 길이를 넘지 않는다', big.embeds[0].fields.every(f => f.value.length <= 1024) && JSON.stringify(big.embeds).length < 6000, big.embeds[0].fields.map(f => f.value.length)); }

  // 7. 주소
  const box = memory(); web.use(makeLunch(box)); const settle = () => new Promise(f => setTimeout(f, 20));
  const send = (body, key = 'k'.repeat(20), origin = 'https://dbp-jack.github.io') => POST(new Request('https://x.test/api/read', { method: 'POST', headers: { origin, host: 'x.test', 'x-lunch-key': key }, body: JSON.stringify(body) }));
  same('다른 사이트, 열쇠 없음, 빈 문장, 긴 문장, 다른 종류를 막는다', [(await send({ kind: '추천', text: '속' }, 'k'.repeat(20), 'https://bad.test')).status, (await send({ kind: '추천', text: '속' }, '')).status, (await send({ kind: '추천', text: ' ' })).status, (await send({ kind: '추천', text: '가'.repeat(101) })).status, (await send({ kind: '잡담', text: '속' })).status], [403, 400, 400, 400, 400]);
  same('읽은 조건을 돌려준다', (await (await send({ kind: '추천', text: '매운 거 말고 한식' })).json()).not, ['매콤']);
  await mute(async () => { await send({ kind: '가게', text: '없는초밥집' }); await send({ kind: '추천', text: '이국적인 데' }); await send({ kind: '추천', text: '삼삼한 거' }, 'score-check-000000000000'); await send({ kind: '가게', text: '채점초밥' }, 'score-check-000000000000'); await settle(); });
  same('찾지 못한 이름과 못 읽은 문장을 담고, 채점할 때 보낸 문장은 담지 않는다', box.missed.map(x => [x.kind, x.text]).sort(), [['가게', '없는초밥집'], ['추천', '이국적인 데']]);
  const now = Date.now() + 1e9; same('한 사람은 1분에 10번까지', Array.from({ length: 11 }, () => room('m', now)).filter(Boolean).length, 10);
  same('1분이 지나면 다시 된다', room('m', now + 61000), true);

  console.log(`\n통과 ${good}, 실패 ${bad}`); process.exit(bad ? 1 : 0);
})();
