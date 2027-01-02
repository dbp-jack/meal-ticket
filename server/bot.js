// bot.js: 런치봇의 명령과 단추. 답은 웹과 같은 규칙, 같은 제보 기록에서 만든다
const { randomInt } = require('node:crypto');
const R = require('../src/rules.js'), Names = require('../src/names.js'), State = require('../src/state.js'), Ask = require('../src/ask.js'), DATA = require('../src/data.js');
const { readMeaning } = require('./solar.js'), { whoOf, first } = require('./lunch.js'), { cleanMenu, cleanName, cleanText } = require('./clean.js');

const WEB = 'https://meal-ticket-opal.vercel.app/app/';
const COLOR = { ok: 0x0a854a, one: 0x0a854a, check: 0xe09a17, no: 0xd9604e };
const SHORT = { ok: '결제 가능', one: '가능 제보 1명', check: '확인 필요', no: '결제 불가' };
const CATS = ['한식', '분식', '중식', '일식', '양식', '패스트푸드', '베이커리', '편의점', '카페'];

// 디스코드에 등록할 명령 세 개
const STORE = { type: 3, name: '가게', description: '가게 이름을 적으면 목록이 나와요', required: true, autocomplete: true, max_length: 40 };
const COMMANDS = [
  { name: '추천', description: '식권이 되는 가까운 곳이나 한 가게의 메뉴를 골라 드려요', options: [
    { type: 3, name: '조건', description: '예: 따뜻한 국물, 만원 이하 한식, 본죽 메뉴 추천', max_length: 100 },
    { type: 3, name: '종류', description: '음식 종류', choices: CATS.map(c => ({ name: c, value: c })) },
    { type: 4, name: '거리', description: '캠퍼스에서 얼마나 걸을까요?', choices: [[300, '300m'], [500, '500m'], [1000, '1km']].map(([value, name]) => ({ name, value })) },
    { ...STORE, description: '이 가게에서 먹을 메뉴를 골라 드려요', required: false }] },
  { name: '제보', description: '비플페이로 결제됐는지 알려 주세요', options: [
    STORE,
    { type: 3, name: '결과', description: '비플페이로 결제됐나요?', required: true, choices: [['ok', '됐어요'], ['no', '안 됐어요'], ['check', '몰라요']].map(([value, name]) => ({ name, value })) },
    { type: 3, name: '메뉴', description: '먹은 메뉴. 안 적어도 돼요', max_length: 30 },
    { type: 4, name: '가격', description: '낸 가격(원). 안 적어도 돼요', min_value: 500, max_value: 100000 }] },
  { name: '확인', description: '이 가게에서 비플페이가 되는지 알려 드려요', options: [STORE] },
];

// 메시지 조각
// 디스코드는 512자가 넘는 링크를 받지 않아서, 길면 메뉴를 뺀다
function link(label, { menu, ...q } = {}) {
  const url = more => WEB + '?' + new URLSearchParams({ ...q, ...more }), long = url({ menu });
  return { type: 2, style: 5, label, url: menu && long.length <= 512 ? long : url() };
}
const press = (label, id, style = 2) => ({ type: 2, style, label: label.slice(0, 80), custom_id: id });
const rows = (...list) => list.filter(x => x.length).map(components => ({ type: 1, components }));
const info = (title, description, ...buttons) => ({ embeds: [{ color: COLOR.check, title, ...(description && { description }) }], components: rows(buttons) });
const pinLink = s => s.lat ? [] : [link('지도에 위치 찍기', { spot: s.id })]; // 위치를 모르는 가게에만 둔다
const farOf = s => s.lat ? R.meters(s, DATA.campus) : null;
const walk = d => (d === 0 ? '캠퍼스와 같은 건물' : `캠퍼스에서 ${R.distText(d)}, 걸어서 약 ${R.walkMin(d)}분`);
// 카카오맵 링크. 이름의 쉼표와 빗금은 주소를 나누는 글자라 빼고, 괄호는 디스코드 링크가 끊기지 않게 바꾼다
const spotUrl = s => encodeURIComponent(s.name.replace(/[,/]/g, ' ').slice(0, 15)).replace(/[()]/g, c => (c === '(' ? '%28' : '%29')) + `,${s.lat},${s.lon}`;
const maps = s => s.lat ? `[카카오맵](https://map.kakao.com/link/map/${spotUrl(s)}) · [걸어가는 길](https://map.kakao.com/link/by/walk/${spotUrl(DATA.campus)}/${spotUrl(s)})${s.check === '추정' ? ' (위치 추정)' : ''}` : '';
const pack = (k, id, p) => [k, id, p.result, p.price || '', p.menu || ''].join('|').slice(0, 100);
const unpack = id => { const [k, store, result, price, menu] = id.split('|'); return { k, store, p: { result, price: Number(price) || null, menu: menu || '' } }; };
const byDistance = stores => stores.map(s => ({ s, d: farOf(s) })).sort((a, b) => (a.d ?? 1e9) - (b.d ?? 1e9));
const others = (stores, s) => R.usable(s) ? '' : R.recommend(stores, s.lat ? s : DATA.campus, { dist: 1000, words: [] }).top.filter(x => x.s.id !== s.id).slice(0, 2).map(x => `${x.s.name}(${x.d}m)`).join(', ');

// 적은 글로 가게 찾기: 목록에서 골랐으면 그 가게, 한 곳으로 정해지면 그곳, 아니면 이름이 비슷한 곳들
function findStores(shops, text) {
  const s = shops.find(text) || Names.one(shops.all, text);
  return s ? [s] : Names.look(shops.all, text).list;
}
const more = s => [tag(s), s.lat && R.distText(farOf(s))].filter(Boolean).join(', ');

// '다른 곳 보기' 단추에 지금 조건과 몇 번째 세 곳인지를 담는다. 100자가 넘으면 단추를 두지 않는다
const pageOf = a => ['n', a.seed, a.page + 1, a.q.dist, a.q.budget, a.q.cat || '', a.q.menu || '', a.q.words.join(','), a.q.not.join(','), R.FLAGS.filter(k => a.q[k]).map(k => k[0]).join(''), a.start.id || ''].join('|');
const pageIn = (id, shops) => {
  const [, seed, page, dist, budget, cat, menu, words, not, flags, from] = id.split('|'), list = t => t ? t.split(',') : [];
  const cond = { dist: Number(dist), budget: Number(budget), cat, menu, words: list(words), not: list(not), ...Object.fromEntries(R.FLAGS.filter(k => flags.includes(k[0])).map(k => [k, true])) };
  return [{ cond, from: from && (Ask.SPOTS.find(x => x.id === from) || shops.find(from)) }, { seed: Number(seed), page: Number(page) }];
};

const menuLine = m => `${m.name} ${m.price ? R.won(m.price) : '가격 미확인'}`;
// 가게 한 곳의 메뉴를 한 줄로. 찾는 메뉴와 식권 금액 안의 메뉴가 먼저 오고, 다 적지 못하면 몇 개가 더 있는지 적는다
const menuShort = (s, want) => { const L = R.menuList(s, want), n = L.length - 3; return L.length ? L.slice(0, 3).map(m => m.price ? `${m.name} ${R.won(m.price)}` : m.name).join(', ') + (n > 0 ? ` 외 ${n}개` : '') : R.menuText(s); };
// 메뉴를 모두 적는다. 길면 디스코드가 받는 1,024자 안에서 자른다
const menuAll = (s, most = 1000) => { const L = R.menuList(s).map(m => '• ' + menuLine(m)); let n = L.length; while (n && L.slice(0, n).join('\n').length > most - 20) n--; return L.slice(0, n).join('\n') + (n < L.length ? `\n외 ${L.length - n}개` : ''); };
const moreMenu = L => { const has = L.filter(s => s.menus.length > 3); return has.length ? [press('메뉴 더 보기', 'l|' + has.slice(0, 5).map(s => s.id).join(','))] : []; };
const NOTE = { footer: { text: '못 읽은 말은 이름을 지우고 모아 두었다가 배워요.' } };
// 못 읽은 질문은 웹의 검색으로 이어 준다
const text2find = t => String(t || '').replace(/\s*(?:추천|맛집|먹고|먹을|어때|알려|찾아).*$/, '').trim().slice(0, 40);
// 고른 세 곳. 모자라면 결제를 아직 모르는 곳을 따로 보여 준다
function show(a, { note = '', web = {}, kept = false, asked = '', n = 0 } = {}) {
  const { q, top, total, page, pages } = a, next = pageOf(a);
  const line = [`${a.start.name}에서 ${R.distText(q.dist)} 안`, `${R.won(q.budget)} 이하`, ...Ask.tell(q)].join(', '), maybe = a.maybe.map(x => `${x.s.name}, ${R.distText(x.d)}, [카카오맵](https://map.kakao.com/link/map/${spotUrl(x.s)})`);
  const far = a.far.map(x => `${x.s.name}(${R.distText(x.d)})${R.menuText(x.s) ? ', ' + R.menuText(x.s) : ''}, [카카오맵](https://map.kakao.com/link/map/${spotUrl(x.s)})`), known = [...top, ...a.far];
  const zero = a.zero.map(x => `${x.s.name}, ${R.distText(x.d)}${x.s.main ? ', ' + x.s.main : ''}, [카카오맵](https://map.kakao.com/link/map/${spotUrl(x.s)})`);
  const lost = a.lost.map(s => `${s.name}${R.menuText(s) ? ', ' + R.menuText(s) : ''}, [지도에 위치 찍기](${link('', { spot: s.id }).url})`);
  const dear = a.dear.map(x => `${x.s.name}, ${R.distText(x.d)}, ${q.menu ? menuLine(R.menuHit(x.s, q.menu) || { name: x.s.main, price: x.price }) : R.priceText(x.s)}`), said = asked && { author: { name: `물어본 말: ${asked}`.slice(0, 200) } };
  if (!known.length && !maybe.length && !zero.length && !lost.length && !dear.length) { // 물은 음식을 찾지 못했을 때 상관없는 가게를 대신 고르지 않는다
    const none = a.talk ? info(a.talk.title, note + (a.talk.to === '제보' ? '\n`/제보` 명령으로 바로 알릴 수 있어요.' : ''), a.talk.to === '제보' ? link('웹에서 제보하기', { tab: 'report' }) : press('조건 없이 추천받기', `n|${randomInt(1, 99999)}|0|500|12000||||||`, 1)) : info(a.stuck ? '맞는 곳을 찾지 못했어요' : '조건에 맞는 곳이 없어요', (a.stuck ? [note] : [note, line, '거리를 1km로 넓히거나 조건을 줄여 보세요.']).filter(Boolean).join('\n'), press('조건 없이 추천받기', `n|${randomInt(1, 99999)}|0|500|12000||||||`, 1), text2find(asked) ? link('가게 검색하기', { find: text2find(asked) }) : link('웹에서 찾기', web));
    Object.assign(none.embeds[0], said || {}, kept ? NOTE : {});
    return none;
  }
  const title = !top.length ? a.far.length ? `${R.distText(q.dist)} 안에는 없어요` : lost.length ? '위치를 모르는 곳만 찾았어요' : dear.length ? '식권 금액 안에서는 없어요' : '식권이 되는 곳은 아직 없어요' : a.dish ? '이 메뉴는 어때요?' : pages > 1 ? `식권 되는 곳 ${total}곳 중 ${page ? '다른 ' : ''}${top.length}곳` : `식권 되는 곳 ${total}곳`;
  const fields = top.map((x, i) => {
    const n = page * 3 + i + 1, walk = `${x.d}m 걸어서 약 ${R.walkMin(x.d)}분`;
    return x.dish ? { name: `${n}. ${menuLine(x.dish)}`, value: [`**${x.s.name}**, ${walk}`, R.when(x.s), maps(x.s)].join('\n') } : { name: `${n}. ${x.s.name}`, value: [menuShort(x.s, q.menu), `${R.priceText(x.s)}, ${walk}`, R.when(x.s), maps(x.s)].join('\n') };
  });
  if (q.zero) fields.push({ name: '제로페이만 확인된 곳', value: zero.length ? ['비플페이는 아직 몰라요. 주문 전에 물어보세요.', ...zero].join('\n') : '조건에 맞는 곳을 1km 안에서 찾지 못했어요.' });
  if (far.length) fields.push({ name: '조금 더 걸으면 되는 곳', value: far.join('\n') });
  if (dear.length) fields.push({ name: '식권 금액을 넘는 곳', value: ['넘는 금액은 비플머니로 내요.', ...dear].join('\n') });
  if (lost.length) fields.push({ name: '결제되지만 위치를 모르는 곳', value: lost.join('\n') });
  if (maybe.length) fields.push({ name: '결제를 아직 모르는 곳', value: [a.ask, ...maybe].join('\n') });
  const ids = L => L.map(x => x.s.id).join(',');
  return {
    embeds: [{ ...said, color: known.length ? COLOR.ok : COLOR.check, title, description: [note, line, top.length ? a.how : ''].filter(Boolean).join('\n'), fields, ...(kept && NOTE) }],
    components: rows([pages > 1 && next.length <= 100 && press('다른 곳 보기', next, 1), link('지도에서 보기', web), link('내 위치로 찾기', { ...web, here: 1 }), n > 1 && link(`‘${q.menu}’ 검색 결과 ${n}곳`.slice(0, 80), { find: q.menu })].filter(Boolean), [...moreMenu(known.map(x => x.s)), known.length && press('결제가 안 됐어요', 'a|' + ids(known)), (maybe.length || zero.length) > 0 && press('모르는 곳에서 결제해 봤어요', 'a|' + ids([...a.zero, ...a.maybe].slice(0, 5)))].filter(Boolean)),
  };
}
// 한 가게의 메뉴. 지점이 여럿이면 가까운 세 곳
function showMenu(a) {
  const one = a.items.length === 1 ? a.items[0].s : null, ids = a.items.map(x => x.s.id).join(',');
  const fields = a.items.map(x => ({ name: [x.s.name, x.d !== null && R.distText(x.d)].filter(Boolean).join(', ').slice(0, 256), value: [...(x.list.length ? [...x.list.slice(0, 5).map(m => '• ' + menuLine(m)), x.s.menus.length > Math.min(5, x.list.length) && `외 ${x.s.menus.length - Math.min(5, x.list.length)}개`] : ['메뉴를 아직 몰라요']), R.usable(x.s) ? R.when(x.s) : R.LABEL[x.s.status], maps(x.s)].filter(Boolean).join('\n') }));
  if (a.instead.length) fields.push({ name: '대신 결제되는 곳', value: a.instead.map(x => `${x.s.name}(${x.d}m)${x.s.main ? ', ' + x.s.main : ''}`).join('\n') });
  return {
    embeds: [{ color: one ? COLOR[one.status] : a.items.some(x => R.usable(x.s)) ? COLOR.ok : COLOR.check, title: a.title.slice(0, 256), description: [a.say, a.pay].filter(Boolean).join('\n'), fields }],
    components: rows([one ? link('웹에서 보기', { store: one.id }) : null, { type: 2, style: 5, label: '카카오맵에서 메뉴 보기', url: 'https://map.kakao.com/link/search/' + encodeURIComponent((one || a.shop).name) }].filter(Boolean), [...moreMenu(a.items.map(x => x.s)), ...(one ? askPay(one) : [press('결제해 봤어요', 'a|' + ids)])]),
  };
}

const lost = (name, p = {}) => info(name ? `${name}: 목록에서 찾지 못했어요` : '가게 이름을 다시 적어 주세요', '캠퍼스에서 1.5km 안 음식점에서 찾아봤어요. 간판에 적힌 이름으로 다시 적거나, 웹에서 지도에 위치를 찍어 새 가게로 알려 주세요.', link('웹에서 이어서 알리기', { new: name, ...(p.result && { result: p.result }), ...(p.menu && { menu: p.menu }), ...(p.price && { price: p.price }) }));

async function reco(shops, o, lunch) {
  const text = String(o['조건'] || '').slice(0, 100), web = { q: [o['종류'], o['거리'] && R.distText(o['거리']), text].filter(Boolean).join(' ').slice(0, 45) || '가까운 곳' };
  const typed = String(o['가게'] || ''), pick = typed && findStores(shops, typed);
  if (pick && !pick.length) { await lunch.learn.name(typed); return lost(cleanName(typed)); }
  const x = pick ? { shop: { name: pick.length > 1 ? cleanName(typed) : pick[0].name, list: pick }, cond: R.toCondition(text) } : Ask.read(shops.all, text);
  if (x.shop) { await lunch.count('bot'); return showMenu(Ask.about(shops.all, DATA.campus, x)); }
  const c = x.from ? x.cond : await readMeaning('추천', text, undefined, lunch.learn, shops.stores), miss = x.from ? '' : R.missed(text, c), fit = Ask.refine(shops.all, text, c), kept = Boolean(text) && !x.from && Boolean(R.whyNot(text));
  const cond = { ...fit.cond, ...(o['종류'] && { cat: o['종류'], stuck: false }), ...(o['거리'] && { dist: o['거리'] }) }, bare = !text && !o['종류'] && !o['거리'];
  await lunch.count('bot', c.by === 'Solar' && !c.old && 'solar', c.slow && 'slow', miss && 'miss');
  return show(Ask.picks(shops.all, DATA.campus, { from: x.from, cond }, { seed: randomInt(1, 99999) }), { note: bare ? '찾는 음식을 적지 않아서 골고루 골랐어요. ‘조건’ 칸에 ‘쭈꾸미’처럼 적으면 맞춰서 찾아요.' : fit.note || Ask.wish(text, c), web, kept, asked: cleanText(text), n: cond.stuck ? 0 : Ask.total(shops.all, cond.menu) });
}

const tag = s => s.place ? '결제 제보 없음' : R.zeroOnly(s) ? '제로페이만 확인' : SHORT[s.status];
// like: 적은 이름과 비슷한 다른 가게. 지점을 헷갈리지 않게 함께 보여 준다
function look(stores, s, like = []) {
  const d = farOf(s), menus = R.menuList(s).slice(0, 6).map(menuLine).join('\n') + (s.menus.length > 6 ? `\n외 ${s.menus.length - 6}개` : ''), alt = others(stores, s);
  return {
    embeds: [{ color: COLOR[s.status], title: s.name, description: `**${R.LABEL[s.status]}**\n${R.zeroOnly(s) ? '제로페이는 되지만 비플페이도 되는지는 아직 몰라요.' : R.when(s)}`,
      fields: [{ name: '위치', value: [s.addr || '아직 몰라요', d === null ? '' : walk(d), maps(s)].filter(Boolean).join('\n') }, { name: '메뉴', value: menus || '아직 확인하지 못했어요' }, ...(like.length ? [{ name: '이름이 비슷한 다른 곳', value: like.slice(0, 4).map(x => `${x.name} (${more(x)})`).join('\n') }] : []), ...(alt ? [{ name: '가까운 결제되는 곳', value: alt }] : [])] }],
    components: rows([s.lat ? link('지도에서 보기', { store: s.id }) : link('웹에서 보기', { store: s.id }), ...pinLink(s), ...(s.menus.length > 6 ? moreMenu([s]) : []), ...askPay(s)]),
  };
}
// 지금 상태에 맞는 것만 묻는다. 이미 결제되는 곳에는 문제를 알리는 단추만 둔다
const askPay = (s, name = '') => {
  if (R.usable(s)) return [press(name ? name + ' 안 됐어요' : '결제가 안 됐어요', 'w|' + s.id)];
  if (s.status === 'no') return [press(name ? name + ' 이제 돼요' : '이제 결제돼요', `c|${s.id}|ok||`, 3)];
  return [press(name ? name + ' 됐어요' : '됐어요', `c|${s.id}|ok||`, 3), press('안 됐어요', `c|${s.id}|no||`)];
};
// 되던 곳이 안 됐을 때: 이유를 고르면 바로 알린다
const askWhy = (s, p = {}) => ({
  embeds: [{ color: COLOR.check, title: '어떤 문제가 있었나요?', description: `**${s.name}**\n고르면 바로 알려요. 확인할 때까지 추천에서 뺄게요.` }],
  components: rows(Object.entries(State.WHY).map(([k, [label]]) => press(label, pack('t', s.id, { ...p, result: k }))), [press('그만두기', 'k|' + s.id)]),
});

// 제보를 보내기 전에 위치를 먼저 묻는다
function askSpot(s, p) {
  const d = farOf(s), web = { report: s.id, result: p.result, ...(p.menu && { menu: p.menu }), ...(p.price && { price: p.price }) };
  return {
    embeds: [{ color: COLOR.check, title: d === null ? '아직 위치를 모르는 가게예요' : '여기 맞나요?', description: [`**${s.name}**`, s.addr || '주소를 아직 몰라요', d === null ? '' : walk(d), maps(s)].filter(Boolean).join('\n'), fields: [{ name: '보낼 내용', value: State.tell(p) }] }],
    components: rows(d === null
      ? [press('결제 결과만 보내기', pack('s', s.id, p), 3), link('지도에 위치 찍기', web)]
      : [press('네, 여기예요', pack('y', s.id, p), 3), link('다른 곳이에요', web), press('위치는 몰라요', pack('s', s.id, p))]),
  };
}

// 오늘 이미 알린 가게. 내용이 같으면 있다고 알리고, 다르면 수정 전과 후를 보여 준 뒤 묻는다
function again(s, e, p) {
  const { same, now } = State.compare(e.data, p);
  if (same) return {
    embeds: [{ color: COLOR[s.status], title: '이미 알려 주신 내용이에요', description: `**${s.name}**\n오늘 알린 내용: ${State.tell(e.data)}` }],
    components: rows([link('웹에서 보기', { store: s.id }), press('제보 취소', 'x|' + e.id)]),
  };
  return {
    embeds: [{ color: COLOR.check, title: '이미 알린 곳이에요. 제보를 수정할까요?', description: `**${s.name}**`, fields: [{ name: '수정 전', value: State.tell(e.data) }, { name: '수정 후', value: State.tell(now) }] }],
    components: rows([press('수정하기', pack('e', s.id, now), 3), press('그대로 두기', 'k|' + s.id), press('제보 취소', 'x|' + e.id)]),
  };
}
// 이미 올라 있는 것과 같은 제보. 다시 등록하게 하지 않고, 명령으로 직접 보낸 내용만 확인일과 메뉴에 반영한다
function already(s, r, p = {}) {
  const good = R.usable(s), eat = [p.menu, p.price && R.won(p.price)].filter(Boolean).join(' ');
  return {
    embeds: [{ color: COLOR[s.status], title: good ? '이미 결제되는 곳이에요' : '이미 안 된다고 알려진 곳이에요', description: [`**${s.name}**`, r ? State.say(r) : R.when(s), r && p.menu && `적어 준 메뉴도 넣었어요: ${eat}`, good ? '가 보니 안 됐을 때만 알려 주세요.' : '가 보니 됐을 때만 알려 주세요.'].filter(Boolean).join('\n') }],
    components: rows([link('웹에서 보기', { store: s.id }), ...(r ? [press('제보 취소', 'x|' + r.id)] : askPay(s))]),
  };
}

function sent(r, old) {
  const s = r.state.stores.find(v => v.id === r.store), alt = others(r.state.stores, s);
  const change = r.before === r.after ? R.LABEL[r.after] : `${r.before ? R.LABEL[r.before] : '목록에 없던 곳'} → ${R.LABEL[r.after]}`;
  return {
    embeds: [{ color: COLOR[r.after], title: old ? '제보를 고쳤어요' : '제보 고마워요', description: [old ? `**${s.name}**` : State.say(r), maps(s)].filter(Boolean).join('\n'), fields: [...(old ? [{ name: '수정 전', value: State.tell(old.data) }, { name: '수정 후', value: State.tell(old.now) }] : []), { name: '결제 상태', value: change }, ...(alt ? [{ name: '가까운 결제되는 곳', value: alt }] : [])] }],
    components: rows([link('웹에서 보기', { store: s.id }), ...pinLink(s), press('제보 취소', 'x|' + r.id)]),
  };
}

async function startReport(shops, o, ask, lunch) {
  const p = { result: o['결과'], menu: cleanMenu(o['메뉴']), price: o['가격'] || null }, typed = String(o['가게'] || ''), L = findStores(shops, typed), name = cleanName(typed);
  if (L.length === 1) return ask(L[0], p);
  if (!L.length) { await lunch.learn.name(typed); return lost(name, p); }
  return { embeds: [{ color: COLOR.check, title: '어느 가게인가요?', description: '이름이 비슷한 곳이 있어요. 없으면 웹에서 새 가게로 알려 주세요.' }], components: rows(L.slice(0, 5).map(s => press([s.name, s.lat && R.distText(farOf(s))].filter(Boolean).join(', '), pack('c', s.id, p))), [link('이 중에 없어요', { new: name, result: p.result, ...(p.menu && { menu: p.menu }), ...(p.price && { price: p.price }) })]) };
}

// 디스코드가 보낸 요청 하나. now는 바로 보낼 답, later는 3초 뒤에 채워도 되는 답
async function handle(body, lunch) {
  if (body.type === 1) return { now: { type: 1 } };
  const room = process.env.DISCORD_CHANNEL_ID; // 시험하는 동안에는 정한 채널에서만 답한다
  if (room && body.channel_id !== room) return { now: body.type === 4 ? { type: 8, data: { choices: [] } } : { type: 4, data: { flags: 64, content: `런치봇은 <#${room}> 채널에서 시험하고 있어요.` } } };
  const who = () => whoOf('discord', (body.member ? body.member.user : body.user).id), shops = () => lunch.shops();
  const mine = async id => { const e = await lunch.last(id, who()); return e && e.day === lunch.day() ? e : null; }; // 오늘 알린 것
  const ask = async (s, p) => {
    const e = await mine(s.id);
    if (e) return again(s, e, p);
    if (p.result === 'no' && s.status !== 'no') return askWhy(s, p); // 안 됐으면 이유를, 처음 됐으면 위치를 묻는다
    if (s.status === 'check' || (p.result === 'ok' && !R.usable(s))) return askSpot(s, p);
    if (p.result === 'check' && !p.menu) return already(s);
    const r = await lunch.report({ store: s.id, ...p }, who(), '런치봇');
    return r.error ? info(r.error, '') : already(r.state.stores.find(v => v.id === s.id), r, p);
  };

  if (body.type === 4) { // 가게 이름을 적는 동안 보여 줄 목록. 3초 안에 답해야 해서, 늦으면 처음 목록으로 답한다
    const live = await Promise.race([shops().catch(() => null), new Promise(go => setTimeout(go, 1800, null))]), from = live || first();
    const typed = String((body.data.options.find(x => x.focused) || {}).value || ''), L = typed ? Names.look(from.all, typed).list : byDistance(from.stores).map(x => x.s); // 1.5km 안 음식점까지 찾는다
    const say = s => live ? more(s) : s.lat ? R.distText(farOf(s)) : '';
    return { now: { type: 8, data: { choices: L.slice(0, 25).map(s => ({ name: (s.name + (say(s) && ` (${say(s)})`)).slice(0, 100), value: s.id })) } } };
  }
  if (body.type === 2) {
    const name = body.data.name, o = Object.fromEntries((body.data.options || []).map(x => [x.name, typeof x.value === 'string' ? x.value.normalize('NFC') : x.value]));
    return { now: { type: 5, data: name === '제보' ? { flags: 64 } : {} }, later: async () => { // 제보는 보낸 사람에게만 보인다
      const all = await shops();
      if (name === '추천') return reco(all, o, lunch);
      if (name === '제보') return startReport(all, o, ask, lunch);
      const typed = String(o['가게'] || ''), L = findStores(all, typed);
      await lunch.count('look');
      if (!L.length) { await lunch.learn.name(typed); return lost(cleanName(typed)); }
      return look(all.stores, L[0], L.slice(1));
    } };
  }
  if (body.type === 3) {
    const { k, store, p } = unpack(body.data.custom_id), fresh = ['a', 'c', 'w', 'n', 'l'].includes(k) && !(body.message.flags & 64); // 모두에게 보이는 글의 단추는 나에게만 보이는 새 답으로
    return { now: fresh ? { type: 5, data: { flags: 64 } } : { type: 6 }, later: async () => {
      if (k === 'x') {
        const r = await lunch.cancel(store, who(), '런치봇');
        return info(r.error || '제보를 취소했어요', r.error ? '' : r.after ? `${r.name}의 상태를 다시 계산했어요. 지금은 '${R.LABEL[r.after]}' 상태예요.` : `${State.josa(r.name, '은', '는')} 목록에서 뺐어요.`);
      }
      if (k === 't') { // 고른 이유로 문제를 알린다
        const e = await mine(store), r = await lunch.report({ store, ...p, result: 'no', why: p.result, ...(e && { replace: e.id }) }, who(), '런치봇');
        return r.error ? info(r.error, '') : sent(r);
      }
      if (k === 'y' || k === 's') {
        const r = await lunch.report({ store, ...p, spot: k === 'y' ? 'yes' : null }, who(), '런치봇');
        return r.error ? info(r.error, '') : sent(r);
      }
      if (k === 'k') return info('그대로 두었어요', '');
      const all = await shops();
      if (k === 'l') { // 메뉴 더 보기
        const L = store.split(',').map(id => all.find(id)).filter(s => s && s.menus.length), most = Math.floor(3600 / Math.max(L.length, 4));
        return L.length ? { embeds: [{ color: COLOR.ok, title: L.length === 1 ? L[0].name + ' 메뉴' : '메뉴 모두 보기', description: '식권 금액 12,000원 안의 메뉴부터 적었어요. 가게에서 다를 수 있어요.', fields: L.map(s => ({ name: `${s.name} (${s.menus.length}개)`, value: menuAll(s, most) })) }], components: rows(L.slice(0, 5).map(s => link(s.name + ' 웹에서 보기', { store: s.id }))) } : info('아직 확인한 메뉴가 없어요', '');
      }
      if (k === 'n') return show(Ask.picks(all.all, DATA.campus, ...pageIn(body.data.custom_id, all))); // 다른 곳 보기
      if (k === 'e') { // 수정하기: 앞의 제보를 취소하고 새 내용으로 바꾼다. 위치 답은 그대로 둔다
        const e = await lunch.last(store, who()), s = all.find(store);
        if (!e || !s) return info('고칠 제보를 찾지 못했어요', '`/제보`로 다시 알려 주세요.');
        const r = await lunch.report({ store, ...p, why: p.result === e.data.result ? e.data.why : null, spot: e.data.spot, replace: e.id }, who(), '런치봇');
        return r.error ? info(r.error, '') : sent({ ...r, before: s.status }, { data: e.data, now: p });
      }
      if (k === 'm') {
        const e = await mine(store), s = all.find(store);
        return e && s ? again(s, e, e.data) : info('남아 있는 제보가 없어요', '');
      }
      if (k === 'a') {
        const L = store.split(',').map(id => all.find(id)).filter(Boolean);
        const told = await Promise.all(L.map(s => mine(s.id)));
        return { embeds: [{ color: COLOR.check, title: L.every(R.usable) ? '어느 가게에서 안 됐나요?' : '어느 가게에서 결제해 봤나요?', description: L.map((s, i) => `**${s.name}**: ${told[i] ? `오늘 내가 알림 (${State.tell(told[i].data)})` : R.LABEL[s.status]}`).join('\n') }], components: rows(...L.map((s, i) => told[i] ? [press(`${s.name} 내 제보 보기`, 'm|' + s.id)] : askPay(s, s.name))) };
      }
      const s = all.find(store);
      if (k === 'w' && s) { // 결제가 안 됐어요: 그 사이 상태가 바뀌었거나 오늘 이미 알렸으면 거기에 맞춰 묻는다
        const e = await mine(s.id);
        return e ? again(s, e, { result: 'no' }) : R.usable(s) ? askWhy(s) : already(s);
      }
      return s && p.result ? ask(s, p) : info('가게를 찾지 못했어요', '다시 시도해 주세요.');
    } };
  }
  return { now: { type: 4, data: { ...info('모르는 요청이에요', ''), flags: 64 } } };
}

module.exports = { handle, COMMANDS };
