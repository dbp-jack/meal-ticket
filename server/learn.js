// learn.js: 규칙이 못 읽어 Solar로 간 말을 모아, 왜 못 읽었는지 보고 규칙에 더한다. 배운 말은 웹과 런치봇이 바로 함께 쓴다
// 추천 낱말은 Solar가 세 번 같은 뜻으로 읽으면 스스로 배운다. 결제 말과 가게 별명은 결제 상태를 바꿀 수 있어서 모니터링 화면에서 확인해야 배운다
const R = require('../src/rules.js'), Names = require('../src/names.js'), Ask = require('../src/ask.js');
const { cleanText, cleanName } = require('./clean.js'), CASES = require('../eval/cells.js');

const CATS = ['한식', '분식', '중식', '일식', '양식', '패스트푸드', '베이커리', '편의점', '카페'], TIMES = 3;
const LOST = '가게 이름을 못 찾음', MEANS = new RegExp(`^(?:cat:(?:${CATS.join('|')})|word:(?:국물|매콤|빨리)|menu:[0-9a-zA-Z가-힣 ]{2,12}|pay:(?:ok|no)|store:[a-z0-9]{2,12}|skip)$`);

// 못 읽은 까닭: 추천은 규칙이 정하고, 제보는 가게와 결제 결과 가운데 무엇을 못 읽었는지 본다
function whyMiss(kind, text, stores, got) {
  if (kind === '추천') return R.whyNot(text);
  if (kind === '가게') return { why: '목록에 없는 이름', words: [text] };
  const r = R.readReport(text, stores), says = got && got.result;
  if (r.sure && r.result !== 'check' && ['ok', 'no'].includes(says) && says !== r.result) return { why: '규칙과 Solar의 뜻이 반대', words: [] };
  if (!R.needReport(text, stores)) return null;
  return !r.sure ? { why: r.guess ? '됐다는 말과 안 됐다는 말이 섞임' : '결제 결과가 뚜렷하지 않음', words: [] } : { why: LOST, words: [] };
}
// Solar가 읽은 뜻이 하나뿐이면 그 뜻. 둘 이상이거나 빼 달라는 말이면 사람이 고른다
function meant(kind, got, word) {
  if (!got || !word) return '';
  if (kind === '제보') return ['ok', 'no'].includes(got.result) ? 'pay:' + got.result : '';
  if ((got.avoid || []).length || got.avoid_menu || (got.unknown || []).length || (got.talk && got.talk !== '점심')) return '';
  const menu = String(got.menu || '').trim(), L = [CATS.includes(got.cat) && 'cat:' + got.cat, menu && 'menu:' + menu, ...(got.want || []).map(w => 'word:' + w)].filter(Boolean);
  return L.length === 1 && MEANS.test(L[0]) ? L[0] : '';
}

// 새 말을 넣고 채점 문장 전부를 다시 읽어, 전보다 틀리는 문장이 하나라도 생기면 그 문장을 돌려준다
function harm(stores, words, more) {
  const L = CASES.all(), score = w => { Ask.ready(stores, w); return L.map(c => c.miss()); }, was = score(words), now = score([...words.filter(x => x.word !== more.word), more]);
  Ask.ready(stores, words);
  return L.filter((c, i) => now[i] > was[i]).map(c => c.text);
}

function makeLearn(lunch) {
  const { db } = lunch, calm = async (f, or) => { try { return await f(); } catch (e) { console.error('못 읽은 말을 담지 못함', e.code || e.name); return or; } }; // 담지 못해도 하던 일은 그대로 한다
  // Solar에 묻기 전: 못 읽은 말을 담고, 전에 읽은 뜻이 있으면 돌려준다
  const ask = (kind, text) => calm(async () => { const t = cleanText(text), got = t.length > 1 ? await db.miss(kind, t) : null; if (got) await grow(); return got; }, null);
  // Solar가 답한 뒤: 읽은 뜻을 담고, 여러 번 같은 뜻으로 읽힌 낱말은 스스로 배운다
  const keep = (kind, text, got) => calm(async () => { const t = cleanText(text); if (t.length > 1) { await db.got(kind, t, got); await grow(); } });
  const name = text => calm(async () => { const t = cleanName(text); if (t.length > 1) await db.miss('가게', t); });

  // 사용자가 고른 답을 예문으로 모은다. 가게 이름은 지우고, 규칙이 확실히 읽은 뜻과 반대로 골랐으면 잘못 누른 것일 수 있어 담지 않는다
  const flat = (text, stores) => { const r = R.readReport(text, stores); return cleanText(r.store ? text.replace(R.nameRx(r.name), ' ') : text).replace(/^(?:에서|은|는|이|가|도)\s+/, '').slice(0, 40); };
  const pick = (text, result) => calm(async () => {
    const { stores } = await lunch.now(), sentence = String(text || '').slice(0, 100);
    if (!['ok', 'no', 'check'].includes(result) || !R.talks(sentence, stores)) return;
    const r = R.readReport(sentence, stores), t = flat(sentence, stores);
    await db.doubt('제보', cleanText(sentence), result);
    if (!r.store || t.length < 2 || (r.sure && r.result !== 'check' && result !== 'check' && r.result !== result)) return; // 가게를 모르면 이름을 지우지 못한다
    await db.pick(t, result);
  });
  // 지금 문장과 닮은 예문 여섯 개까지. 사람마다 다르게 고른 말은 쓰지 않는다
  const twos = t => { const s = t.replace(/\s/g, '').replace(/(?:(?:습|입)?니다|[어아네세]요|요)[.!~]*$/, ''); return new Set(Array.from({ length: Math.max(1, s.length - 1) }, (_, i) => s.slice(i, i + 2))); };
  const hints = (text, stores) => calm(async () => {
    const all = await db.picks(), mine = twos(flat(text, stores)), near = x => { const T = twos(x.text); return [...T].filter(v => mine.has(v)).length / Math.max(1, Math.min(T.size, mine.size)); };
    return all.filter(x => !all.some(y => y.text === x.text && y.result !== x.result)).map(x => ({ text: x.text, result: x.result, near: near(x) })).filter(x => x.near >= 0.4).sort((a, b) => b.near - a.near).slice(0, 6).map(({ text: t, result }) => ({ text: t, result }));
  }, []);

  async function grow() {
    const { stores, words } = await lunch.now(), rows = (await db.misses()).filter(x => x.kind === '추천' && x.got), seen = new Map();
    for (const x of rows) {
      const no = R.whyNot(x.text), [word, ...rest] = no ? no.words : [];
      if (!word || rest.length || no.why !== '모르는 말') continue;
      const m = meant('추천', x.got, word), v = seen.get(word) || { n: 0, all: new Set() };
      seen.set(word, { n: v.n + x.n, all: v.all.add(m) });
    }
    let now = words;
    for (const [word, { n, all }] of seen) {
      const [means] = all, x = { word, means, via: '스스로', day: lunch.day() };
      if (n < TIMES || all.size > 1 || !means || check(stores, now, x)) continue;
      await db.learn(x); now = [...now, x];
    }
  }

  // 배워도 되는 말인지. 안 되면 까닭을 돌려준다
  function check(stores, words, { word, means }) {
    if (!/^[0-9a-zA-Z가-힣 ]{2,20}$/.test(word)) return '두 글자에서 스무 글자까지, 한글과 영문과 숫자만 배울 수 있어요.';
    if (!MEANS.test(means)) return '뜻을 골라 주세요.';
    Ask.ready(stores, words.filter(x => x.word !== word));
    const c = R.toCondition(word), food = [c.cat, c.menu, ...c.words].filter(Boolean)[0], pay = R.readReport(word, stores).result, other = Names.exact(stores, word).find(s => 'store:' + s.id !== means);
    Ask.ready(stores, words);
    if (food) return `규칙이 이미 읽는 말이에요. 지금 뜻: ${food}`;
    if (/^pay:/.test(means) && pay !== 'check') return `규칙이 이미 읽는 말이에요. 지금 뜻: ${pay === 'ok' ? '됐어요' : '안 됐어요'}`;
    if (other) return `이미 ${other.name}의 이름이에요.`;
    const bad = harm(stores, words, { word, means });
    return bad.length ? `이 말을 배우면 전에 맞던 ${bad.length}문장을 틀려요. 예: ${bad[0]}` : '';
  }

  // 모니터링 화면에서 배우기, 잊기, 지우기
  async function act({ act: what, word, means, kind, text }) {
    if (what === 'unpick') { await db.unpick(String(text)); return {}; }
    if (what === 'drop') { await db.drop(String(kind), String(text)); return {}; }
    if (what === 'forget') { await db.forget(String(word)); return {}; }
    const w = String(word || '').trim(), { stores, words, find } = await lunch.shops(), m = String(means || '');
    if (/^store:/.test(m) && !find(m.slice(6))) return { error: '가게를 찾지 못했어요. 새로고침해 주세요.' };
    const no = check(stores, words, { word: w, means: m });
    if (no) return { error: no };
    await db.learn({ word: w, means: m, via: '확인', day: lunch.day() });
    return {};
  }

  // 모니터링 화면에 보여 줄 것. 배워서 이제 읽는 말은 빼고 수만 센다
  async function list() {
    const { stores, all, words } = await lunch.shops(), [rows, picks] = await Promise.all([db.misses(), db.picks()]), like = n => Names.look(all, n).list.slice(0, 6), known = s => ({ id: s.id, name: s.name });
    const still = rows.map(x => {
      const asked = x.kind === '추천' && Ask.read(all, x.text), now = x.kind === '가게' ? Names.exact(all, x.text).length : asked && (asked.shop || asked.from), no = now ? null : whyMiss(x.kind, x.text, stores, x.got); // 가게를 묻는 말로 읽히면 이제 읽는 것이다
      if (!no) return null;
      const shop = x.kind === '가게' ? x.text : no.why === LOST ? cleanName(x.got && x.got.shop) : ''; // 가게 이름을 모르면 어느 가게인지 고르게 한다
      return { kind: x.kind, text: x.text, n: x.n, last: new Date(x.last).toISOString(), why: no.why, solar: Boolean(x.got), word: shop || (no.words.length === 1 ? no.words[0] : ''), means: no.why === LOST ? '' : meant(x.kind, x.got, no.words[0] || x.text), shop: x.kind === '가게' || no.why === LOST, like: shop ? like(shop).map(known) : [] };
    }).filter(Boolean);
    const say = m => { const [k, v] = m.split(':'), s = k === 'store' && all.find(x => x.id === v); return k === 'store' ? (s ? s.name : '목록에서 빠진 가게') : v || ''; };
    return { rows: still, read: rows.length - still.length, words: words.map(x => ({ ...x, say: say(x.means) })), picks: picks.map(({ text, result, n }) => ({ text, result, n })) };
  }
  return { ask, keep, name, pick, hints, act, list, grow };
}

module.exports = { makeLearn, whyMiss, meant, harm, MEANS };
