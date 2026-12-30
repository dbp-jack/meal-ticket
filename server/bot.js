// bot.js: 런치봇의 명령과 단추. 답은 웹과 같은 규칙, 같은 제보 기록에서 만든다
const R = require('../src/rules.js'), State = require('../src/state.js'), DATA = require('../src/data.js');
const { readMeaning } = require('./solar.js'), { whoOf } = require('./lunch.js'), { cleanMenu, cleanName } = require('./clean.js');

const WEB = 'https://meal-ticket-opal.vercel.app/app/';
const COLOR = { ok: 0x0a854a, one: 0x0a854a, check: 0xe09a17, no: 0xd9604e };
const SHORT = { ok: '결제 가능', one: '가능 제보 1명', check: '확인 필요', no: '결제 불가' };
const CATS = ['한식', '분식', '중식', '패스트푸드', '베이커리', '편의점', '카페'];

// 디스코드에 등록할 명령 세 개
const STORE = { type: 3, name: '가게', description: '가게 이름을 적으면 목록이 나와요', required: true, autocomplete: true, max_length: 40 };
const COMMANDS = [
  { name: '추천', description: '식권이 되는 가까운 곳을 세 곳까지 골라요', options: [
    { type: 3, name: '조건', description: '예: 따뜻한 국물, 만원 이하 한식, 냉면', max_length: 100 },
    { type: 3, name: '종류', description: '음식 종류', choices: CATS.map(c => ({ name: c, value: c })) },
    { type: 4, name: '거리', description: '캠퍼스에서 얼마나 걸을까요?', choices: [[300, '300m'], [500, '500m'], [1000, '1km']].map(([value, name]) => ({ name, value })) }] },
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
const farOf = s => s.lat ? R.meters(s, DATA.campus) : null;
const walk = d => `캠퍼스에서 ${R.distText(d)}, 걸어서 약 ${R.walkMin(d)}분`;
// 카카오맵 링크. 이름의 쉼표와 빗금은 주소를 나누는 글자라 빼고, 괄호는 디스코드 링크가 끊기지 않게 바꾼다
const spotUrl = s => encodeURIComponent(s.name.replace(/[,/]/g, ' ').slice(0, 15)).replace(/[()]/g, c => (c === '(' ? '%28' : '%29')) + `,${s.lat},${s.lon}`;
const maps = s => s.lat ? `[카카오맵](https://map.kakao.com/link/map/${spotUrl(s)}) · [걸어가는 길](https://map.kakao.com/link/by/walk/${spotUrl(DATA.campus)}/${spotUrl(s)})${s.check === '추정' ? ' (위치 추정)' : ''}` : '';
const pack = (k, id, p) => [k, id, p.result, p.price || '', p.menu || ''].join('|').slice(0, 100);
const unpack = id => { const [k, store, result, price, menu] = id.split('|'); return { k, store, p: { result, price: Number(price) || null, menu: menu || '' } }; };
const byDistance = stores => stores.map(s => ({ s, d: farOf(s) })).sort((a, b) => (a.d ?? 1e9) - (b.d ?? 1e9));
const others = (stores, s) => R.usable(s) ? '' : R.recommend(stores, s.lat ? s : DATA.campus, { dist: 1000, words: [] }).top.filter(x => x.s.id !== s.id).slice(0, 2).map(x => `${x.s.name}(${x.d}m)`).join(', ');

// 적은 글로 가게 찾기: 목록에서 골랐으면 그 가게, 아니면 이름이 맞는 가게들
function findStores(stores, text) {
  const hit = stores.find(s => s.id === text);
  if (hit) return [hit];
  const k = State.plain(text), names = s => [s.name, ...s.alias].map(State.plain);
  if (!k) return [];
  const same = stores.filter(s => names(s).includes(k));
  return same.length ? same : byDistance(stores).map(x => x.s).filter(s => names(s).some(n => n.includes(k) || (n.length > 1 && k.includes(n))));
}

async function reco(stores, o, count) {
  const text = String(o['조건'] || '').slice(0, 100), c = await readMeaning('추천', text);
  if (o['종류']) c.cat = o['종류'];
  if (o['거리']) c.dist = o['거리'];
  const r = R.recommend(stores, DATA.campus, c), q = r.q, web = { q: [o['종류'], o['거리'] && R.distText(o['거리']), text].filter(Boolean).join(' ').slice(0, 45) || '가까운 곳' };
  const miss = R.missed(text, c);
  await count('bot', c.by === 'Solar' && 'solar', c.slow && 'slow', miss && 'miss');
  const line = (miss && miss + '\n') + [`${DATA.campus.name}에서 ${R.distText(q.dist)} 안`, `${R.won(q.budget)} 이하`, q.cat, q.menu, ...q.words, ...q.not.map(n => n + ' 빼고')].filter(Boolean).join(', ');
  if (!r.top.length) return info('조건에 맞는 곳이 없어요', `${line}\n거리를 1km로 넓히거나 조건을 줄여 보세요.`, link('웹에서 찾기', web));
  return {
    embeds: [{ color: COLOR.ok, title: r.total > 3 ? `식권 되는 곳 ${r.total}곳 중 3곳` : `식권 되는 곳 ${r.total}곳`, description: line,
      fields: r.top.map((x, i) => ({ name: `${i + 1}. ${x.s.name}`, value: [R.menuText(x.s), `${R.priceText(x.s)}, ${x.d}m 걸어서 약 ${R.walkMin(x.d)}분`, R.when(x.s), maps(x.s)].join('\n') })) }],
    components: rows([link('지도에서 보기', web), link('내 위치로 찾기', { ...web, here: 1 }), press('결제가 안 됐어요', 'a|' + r.top.map(x => x.s.id).join(','))]),
  };
}

const tag = s => R.zeroOnly(s) ? '제로페이만 확인' : SHORT[s.status];
// like: 적은 이름과 비슷한 다른 가게. 지점을 헷갈리지 않게 함께 보여 준다
function look(stores, s, like = []) {
  const d = farOf(s), menus = s.menus.slice(0, 6).map(m => `${m.name} ${m.price ? R.won(m.price) : '가격 미확인'}`).join('\n'), alt = others(stores, s);
  return {
    embeds: [{ color: COLOR[s.status], title: s.name, description: `**${R.LABEL[s.status]}**\n${R.zeroOnly(s) ? '제로페이는 되지만 비플페이도 되는지는 아직 몰라요.' : R.when(s)}`,
      fields: [{ name: '위치', value: [s.addr || '아직 몰라요', d === null ? '' : walk(d), maps(s)].filter(Boolean).join('\n') }, { name: '메뉴', value: menus || '아직 확인하지 못했어요' }, ...(like.length ? [{ name: '이름이 비슷한 다른 곳', value: like.slice(0, 4).map(x => `${x.name} (${tag(x)})`).join('\n') }] : []), ...(alt ? [{ name: '가까운 결제되는 곳', value: alt }] : [])] }],
    components: rows([link('지도에서 보기', { store: s.id }), ...askPay(s)]),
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
    components: rows([link('웹에서 보기', { store: s.id }), press('제보 취소', 'x|' + r.id)]),
  };
}

function startReport(stores, o, ask) {
  const p = { result: o['결과'], menu: cleanMenu(o['메뉴']), price: o['가격'] || null }, L = findStores(stores, String(o['가게'] || ''));
  if (L.length === 1) return ask(L[0], p);
  if (L.length) return { embeds: [{ color: COLOR.check, title: '어느 가게인가요?', description: '이름이 비슷한 곳이 있어요.' }], components: rows(L.slice(0, 5).map(s => press(s.name, pack('c', s.id, p)))) };
  const name = cleanName(o['가게']);
  return info(name ? `${name}: 목록에 없는 가게예요` : '가게 이름을 다시 적어 주세요', '웹에서 지도에 위치를 찍으면 새 가게로 추가돼요. 적은 내용은 이어져요.', link('웹에서 이어서 알리기', { new: name, result: p.result, ...(p.menu && { menu: p.menu }), ...(p.price && { price: p.price }) }));
}

// 디스코드가 보낸 요청 하나. now는 바로 보낼 답, later는 3초 뒤에 채워도 되는 답
async function handle(body, lunch) {
  if (body.type === 1) return { now: { type: 1 } };
  const room = process.env.DISCORD_CHANNEL_ID; // 시험하는 동안에는 정한 채널에서만 답한다
  if (room && body.channel_id !== room) return { now: body.type === 4 ? { type: 8, data: { choices: [] } } : { type: 4, data: { flags: 64, content: `런치봇은 <#${room}> 채널에서 시험하고 있어요.` } } };
  const who = () => whoOf('discord', (body.member ? body.member.user : body.user).id), stores = async () => (await lunch.state()).stores;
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
    const live = await Promise.race([stores(), new Promise(go => setTimeout(go, 1800, null))]), all = live || DATA.stores;
    const typed = String((body.data.options.find(x => x.focused) || {}).value || ''), L = typed ? findStores(all, typed) : byDistance(all).map(x => x.s);
    const more = s => [live && tag(s), s.lat && R.distText(farOf(s))].filter(Boolean).join(', ');
    return { now: { type: 8, data: { choices: L.slice(0, 25).map(s => ({ name: (s.name + (more(s) && ` (${more(s)})`)).slice(0, 100), value: s.id })) } } };
  }
  if (body.type === 2) {
    const name = body.data.name, o = Object.fromEntries((body.data.options || []).map(x => [x.name, x.value]));
    return { now: { type: 5, data: name === '제보' ? { flags: 64 } : {} }, later: async () => { // 제보는 보낸 사람에게만 보인다
      const all = await stores();
      if (name === '추천') return reco(all, o, lunch.count);
      if (name === '제보') return startReport(all, o, ask);
      const L = findStores(all, String(o['가게'] || ''));
      await lunch.count('look');
      return L.length ? look(all, L[0], L.slice(1)) : info('아직 결제 기록이 없는 가게예요', '다녀왔다면 `/제보`로 알려 주세요.', link('웹에서 가게 찾기'));
    } };
  }
  if (body.type === 3) {
    const { k, store, p } = unpack(body.data.custom_id), fresh = ['a', 'c', 'w'].includes(k) && !(body.message.flags & 64); // 모두에게 보이는 글의 단추는 나에게만 보이는 새 답으로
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
      const all = await stores();
      if (k === 'e') { // 수정하기: 앞의 제보를 취소하고 새 내용으로 바꾼다. 위치 답은 그대로 둔다
        const e = await lunch.last(store, who()), s = all.find(v => v.id === store);
        if (!e || !s) return info('고칠 제보를 찾지 못했어요', '`/제보`로 다시 알려 주세요.');
        const r = await lunch.report({ store, ...p, why: p.result === e.data.result ? e.data.why : null, spot: e.data.spot, replace: e.id }, who(), '런치봇');
        return r.error ? info(r.error, '') : sent({ ...r, before: s.status }, { data: e.data, now: p });
      }
      if (k === 'm') {
        const e = await mine(store), s = all.find(v => v.id === store);
        return e && s ? again(s, e, e.data) : info('남아 있는 제보가 없어요', '');
      }
      if (k === 'a') {
        const L = store.split(',').map(id => all.find(s => s.id === id)).filter(Boolean);
        const told = await Promise.all(L.map(s => mine(s.id)));
        return { embeds: [{ color: COLOR.check, title: '어느 가게에서 안 됐나요?', description: L.map((s, i) => `**${s.name}**: ${told[i] ? `오늘 내가 알림 (${State.tell(told[i].data)})` : R.LABEL[s.status]}`).join('\n') }], components: rows(...L.map((s, i) => told[i] ? [press(`${s.name} 내 제보 보기`, 'm|' + s.id)] : askPay(s, s.name))) };
      }
      const s = all.find(v => v.id === store);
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
