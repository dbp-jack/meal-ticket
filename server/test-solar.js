// test-solar.js: 뜻 읽기의 안전장치 검사. 사용법: node server/test-solar.js
// Solar를 부르지 않는다. 정해 둔 가짜 답을 넣어 우리 코드가 거르는지만 본다
process.env.LUNCH_SECRET = 'test-only'; delete process.env.UPSTAGE_API_KEY;
const M = require('module'), load = M._load; M._load = (n, ...a) => n.startsWith('@neondatabase/') ? {} : n === '@vercel/functions' ? { waitUntil: p => p } : load(n, ...a); // DB는 쓰지 않으니 빈 것으로 끼운다
const R = require('../src/rules.js'), Names = require('../src/names.js'), Ask = require('../src/ask.js'), DATA = require('../src/data.js'), MIXED = require('../eval/cases-mixed.js'), TASTE = require('../eval/cases-taste.js'), WORDS = require('../eval/cases-words.js'), NAMES = require('../eval/cases-names.js'), cells = require('../eval/cells.js');
const { readMeaning } = require('./solar.js'), { makeLunch } = require('./lunch.js'), { memory } = require('./test-db.js'), web = require('./web.js'), { POST, room } = require('../api/read.js');
let good = 0, bad = 0;
const ok = (name, pass, more = '') => { if (pass) good++; else bad++; console.log(`${pass ? '통과' : '실패'} | ${name}${pass ? '' : ' | ' + JSON.stringify(more)}`); };
const same = (name, a, b) => ok(name, JSON.stringify(a) === JSON.stringify(b), { 나온값: a, 기대값: b });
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
  same('못 읽은 말은 알린다', [Boolean(R.missed('이국적인 데', { words: [], not: [], by: '규칙' })), Boolean(R.missed('이국적인 데', { words: [], not: [], by: 'Solar' })), R.missed('이국적인 데', { words: ['국물'], not: [], by: 'Solar' }), R.missed('만원 이하 한식', R.toCondition('만원 이하 한식')), R.missed('', R.toCondition(''))], [true, true, '', '', '']);

  // 넓힌 추천 문장. 카페를 물었는데 한식을 보여 준 뒤에 더했다
  { const N = Names.places(require('../app/places.json')), all = Ask.all(DATA.stores, N, DATA.campus), tidy = l => l.map(x => x.startsWith('특징') ? '특징 ' + x.slice(3).split('·').sort().join('·') : x).sort().join(', '); Ask.ready(DATA.stores);
    const miss = WORDS.보면서.filter(([want, t]) => { const x = Ask.read(all, t), a = [...Object.entries(cells.condition(x.cond)).filter(([, v]) => v).map(([k, v]) => `${k} ${v}`), ...(x.shop ? ['가게 ' + x.shop.name] : [])]; return tidy(a) !== tidy(want.split(', ').filter(Boolean)); });
    same(`추천 질문 ${WORDS.보면서.length}건을 읽는다`, miss.map(x => x.join(' | ')), []);
    same('그 가운데 Solar에 물을 문장은 없다', WORDS.보면서.filter(([, t]) => { const x = Ask.read(all, t); return !x.shop && !x.from && R.needCondition(t); }).map(x => x[1]), []);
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
    same(`고기, 집밥처럼 묶어 부르는 말 ${WORDS.흔한말.length}건을 Solar 없이 읽는다`, WORDS.흔한말.filter(([want, t]) => { const x = Ask.read(all, t), a = Object.entries(cells.condition(x.cond)).filter(([, v]) => v).map(([k, v]) => `${k} ${v}`); return R.needCondition(t) || tidy(a) !== tidy(want.split(', ').filter(Boolean)); }).map(x => x[1]), []);
    { const f = t => Ask.picks(all, DATA.campus, { cond: { ...R.toCondition(t), dist: 1000 } }), meat = f('고기 먹고 싶어'), no = Array.from({ length: 9 }, (_, page) => Ask.picks(all, DATA.campus, { cond: { ...R.toCondition('고기 안 먹어요'), dist: 1000 } }, { page }).top.map(x => x.s)).flat();
      same('고기는 고기 메뉴가 있는 밥집에서 찾고, 못 먹는다고 하면 그런 가게와 순대국집을 뺀다', [meat.top.length > 0, meat.top.every(x => x.s.menus.some(m => R.eats(m.name, '고기'))), meat.top.some(x => x.s.cat === '패스트푸드'), no.length > 0, no.filter(s => /순대|제육|삼겹|버거|곰탕/.test([s.main, ...s.menus.map(m => m.name)].join())).map(s => s.name)], [true, true, false, true, []]);
      same('못 먹는 재료를 말하면 물어보라고 알린다', ['해물 알레르기 있어', '고기 못 먹어요', '고기 먹고 싶어'].map(t => /재료까지는 몰라요/.test(Ask.wish(t))), [true, true, false]); }
    { const f = t => Ask.picks(all, DATA.campus, { cond: R.toCondition(t) }), a = f('짜장면'), b = f('얼큰한 국물'); same('이름에 그 음식이 든 곳이 없으면 같은 종류의 가까운 곳이라고 밝힌다', [a.total, a.maybe.length, a.maybe.every(x => x.s.cat === '중식' && !R.usable(x.s)), /중식집을 찾았어요/.test(a.ask), b.total, b.maybe.length > 0], [0, 3, true, true, 0, true]); }
    same('모르는 낱말과 까닭을 가려낸다', ['이국적인 데', '아무거나 상관없는데 삼삼한 걸로', '설탕 없는 걸로', '부담 없는 카페', '카페 추천해줘'].map(t => (x => x && [x.why, x.words.join()])(R.whyNot(t))), [['모르는 말', '이국적인'], ['모르는 말', '삼삼한'], ['무엇을 빼 달라는지 모름', '설탕'], null, null]); }

  // 2. 부르는 때: 규칙이 읽은 문장은 보내지 않는다
  let calls = 0; const count = async () => { calls++; return blank; };
  for (const t of ['만원 이하 한식', '순대국 되는 데 있어?', '300m 안에서 매콤한 거', '매운 거 말고 한식', '뭐 먹지 추천해줘']) await readMeaning('추천', t, count);
  for (const t of ['가비당 안 됐어요', '롯데리아 결제되는 줄 알았는데 아니래요', '진영면옥 맛있어요', '본죽 비플 되나요?']) await readMeaning('제보', t, count); same('규칙이 읽은 문장은 Solar에 보내지 않는다', calls, 0);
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
  same('규칙이 확실하지 않으면 짐작과 Solar의 답이 같을 때만 받아들인다', await each(vague), ['check', 'no', 'check']);
  same('규칙이 확실히 읽은 결과는 Solar가 모른다고 해도 지키고, 반대로 읽으면 사용자에게 맡긴다', await each('가산초밥 모둠초밥 1만 2천원 비플 됩니다'), ['ok', 'check', 'ok']);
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

  // 5. 실패하면 규칙으로 읽는다
  await mute(async () => { for (const [n, f] of [['오류', async () => { throw new Error('x'); }], ['빈 답', async () => null]]) same(`Solar ${n}이면 규칙으로 읽는다`, (await readMeaning('추천', '느끼한 거 말고 한식', f)).by, '규칙'); });
  same('키가 없으면 규칙으로 읽는다', (await readMeaning('추천', '이국적인 데')).by, '규칙');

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
