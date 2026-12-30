// solar.js: 규칙이 놓친 문장만 Solar에게 뜻을 물어본다. Solar는 정해진 칸만 채우고, 가게를 고르거나 결제 상태를 바꾸지 않는다
const R = require('../src/rules.js'), DATA = require('../src/data.js');
const { noIds, cleanName, cleanMenu } = require('./clean.js');

const CATS = ['한식', '분식', '중식', '일식', '양식', '패스트푸드', '베이커리', '편의점', '카페'], WORDS = ['국물', '매콤', '빨리'], MAX = 100;
const list = items => ({ type: 'array', items: { type: 'string', enum: items } }), text = { type: 'string' };
const shape = (name, properties) => ({ type: 'json_schema', json_schema: { name, strict: true, schema: { type: 'object', properties, required: Object.keys(properties), additionalProperties: false } } });

const ASK = {
  추천: {
    system: `점심 식당을 찾는 문장에서 조건만 읽는다. 식당을 추천하거나 설명하지 않는다.
- cat: 원하는 음식 종류. 말하지 않았으면 "없음"
- menu: 원하는 음식 이름. 문장에 적힌 글자 그대로. 없으면 ""
- want: 원하는 특징. 국물(뜨겁거나 속을 달래는 국물 음식), 매콤(매운 맛), 빨리(음식이 빨리 나옴). 문장의 뜻이 분명할 때만 고른다
- avoid: 싫다거나 빼 달라고 한 특징과 종류
- avoid_menu: 싫다거나 빼 달라고 한 음식 이름. 문장에 적힌 글자 그대로. 없으면 ""
싫다고 한 것은 want, cat, menu에 넣지 않는다. 거리와 가격은 다른 곳에서 읽으니 무시한다. 짐작해서 채우지 않는다.`,
    format: shape('lunch_condition', { cat: { type: 'string', enum: [...CATS, '없음'] }, menu: text, want: list(WORDS), avoid: list([...WORDS, ...CATS]), avoid_menu: text }),
  },
  제보: {
    system: `식당에서 비플페이(식권)로 결제됐는지 알리는 문장을 읽는다.
- result: 글쓴이가 전한 마지막 결과. "ok"는 결제됐다, "no"는 결제가 안 된다, "check"는 결과를 알 수 없다
  기대나 소문과 실제 결과가 다르면 실제 결과를 고른다. '뺐다, 없앴다'처럼 이제 받지 않는다는 말도 "no"다. 바람, 질문, 계획, 남에게 들은 맛 이야기뿐이면 "check". 단말기 고장이나 교체처럼 잠깐 안 되는 것도 "check"
  식권을 쓴 사람들이 남기는 글이다. 결제 이야기가 전혀 없고 그 식당에서 직접 먹고 남긴 말(맛있었다, 잘 먹었다, 또 가고 싶다)이면 "ok". 카드나 현금으로 냈거나 결제해 보지 않았다고 했으면 "check"
- shop: 결제한 식당 이름. 문장에 적힌 글자 그대로. 음식 이름이나 '이 집' 같은 말은 식당 이름이 아니다. 없으면 ""
- menu: 먹은 음식 이름. 문장에 적힌 글자 그대로. 없으면 ""
짐작해서 채우지 않는다.`,
    format: shape('payment_report', { result: { type: 'string', enum: ['ok', 'no', 'check'] }, shop: text, menu: text }),
  },
};

// contributor 모델은 쓰지 않는다. 답이 늦으면 기다리지 않고 규칙으로 읽는다
async function viaSolar(kind, sentence) {
  const r = await fetch('https://api.upstage.ai/v1/chat/completions', {
    method: 'POST', signal: AbortSignal.timeout(6000),
    headers: { authorization: 'Bearer ' + process.env.UPSTAGE_API_KEY, 'content-type': 'application/json' },
    body: JSON.stringify({ model: 'solar-pro-4', temperature: 0, frequency_penalty: 0, max_tokens: 200, response_format: ASK[kind].format, messages: [{ role: 'system', content: ASK[kind].system }, { role: 'user', content: sentence }] }),
  });
  if (!r.ok) throw Object.assign(new Error('Solar 오류'), { code: 'SOLAR_' + r.status });
  return JSON.parse((await r.json()).choices[0].message.content);
}

const bare = t => String(t || '').replace(/\s/g, '').toLowerCase();
const inside = (t, sentence) => { const v = String(t || '').trim(); return v.length > 1 && bare(sentence).includes(bare(v)) ? v : ''; }; // 문장에 없는 이름은 버린다
const only = (l, items) => Array.isArray(l) ? [...new Set(l.filter(x => items.includes(x)))] : [];

const kindOf = m => { const c = R.toCondition(m); return !c.menu && c.cat; }; // 커피, 빵처럼 음식 종류로 찾는 말
const awayOf = m => (m && kindOf(m)) || m;

// 거리와 가격은 규칙이 읽은 값을 쓴다. 빼 달라고 한 것은 어느 쪽이 읽었든 빼고, 원하는 조건에서도 지운다
function mixCondition(rule, x, sentence) {
  const not = [...new Set([...rule.not, ...only(x.avoid, [...WORDS, ...CATS]), awayOf(inside(x.avoid_menu, sentence))].filter(Boolean))];
  let cat = CATS.includes(x.cat) ? x.cat : undefined, menu = inside(x.menu, sentence) || undefined;
  if (menu && kindOf(menu)) { cat = kindOf(menu); menu = undefined; }
  const mine = { cat, menu, words: only(x.want, WORDS) }, empty = !mine.cat && !mine.menu && !mine.words.length;
  const q = empty ? { cat: rule.cat, menu: rule.menu, words: rule.words } : mine;
  return { dist: rule.dist, budget: rule.budget, cat: not.includes(q.cat) ? undefined : q.cat, menu: not.some(n => q.menu && q.menu.includes(n)) ? undefined : q.menu, words: q.words.filter(w => !not.includes(w)), not, ...Object.fromEntries(R.FLAGS.filter(k => rule[k]).map(k => [k, true])) };
}
// 규칙이 확실히 읽은 결과는 Solar가 반대로 읽을 때만 접는다. 확실하지 않으면 규칙의 짐작과 Solar의 답이 같을 때만 받아들인다. 나머지는 정하지 않고 사용자에게 맡긴다
function mixReport(rule, x, sentence) {
  const said = ['ok', 'no', 'check'].includes(x.result) ? x.result : 'check', rest = rule.store ? sentence.replace(R.nameRx(rule.name), ' ') : sentence; // 가게 이름에 든 음식은 메뉴가 아니다
  const against = rule.sure && rule.result !== 'check' && said !== 'check' && said !== rule.result;
  return { result: rule.sure ? (against ? 'check' : rule.result) : !rule.guess || said === rule.guess ? said : 'check', name: rule.store ? rule.store.name : cleanName(inside(x.shop, sentence)), menu: cleanMenu(R.longMenu(inside(x.menu, rest))) || rule.menu, price: rule.price };
}

// learn은 못 읽은 말을 담아 두는 곳(server/learn.js). 전에 읽은 적이 있는 문장은 담아 둔 뜻을 쓰고 Solar에 다시 묻지 않는다
async function readMeaning(kind, input, call = viaSolar, learn = null, stores = DATA.stores) {
  const sentence = noIds(input).slice(0, MAX), rule = kind === '추천' ? R.toCondition(sentence) : R.readReport(sentence, stores);
  const plain = by => kind === '추천' ? { ...rule, by } : { result: rule.result, name: rule.store ? rule.store.name : rule.name, menu: rule.menu, price: rule.price, by };
  if (!(kind === '추천' ? R.needCondition(sentence) : R.needReport(sentence, stores))) return plain('규칙');
  const mix = x => ({ ...(kind === '추천' ? mixCondition : mixReport)(rule, x, sentence), by: 'Solar' }), old = learn && await learn.ask(kind, sentence);
  try { if (old) return { ...mix(old), old: true }; } catch (e) { /* 담아 둔 뜻을 쓸 수 없으면 다시 묻는다 */ }
  if (call === viaSolar && !process.env.UPSTAGE_API_KEY) return plain('규칙');
  try {
    const x = await call(kind, sentence), out = mix(x);
    if (learn) await learn.keep(kind, sentence, x);
    return out;
  } catch (e) { console.error('Solar', e.code || e.name); return { ...plain('규칙'), slow: true }; } // 적은 문장은 서버 기록에 남기지 않는다
}

module.exports = { readMeaning, MAX };
