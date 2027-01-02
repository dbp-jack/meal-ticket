// 추천 질문과 한 줄 제보를 서비스와 같은 차례로 읽혀 채점한다. 사용법: node eval/score-read.js [solar]
// solar를 붙이면 Solar가 읽을 문장을 배포한 서버에 묻는다. 1분에 10번까지라 20분쯤 걸린다. 붙이지 않으면 규칙만으로 읽는다
const R = require('../src/rules.js'), N = require('../src/names.js'), A = require('../src/ask.js'), D = require('../src/data.js'), SETS = { ...require('./cases-read.js'), 다양한말: require('./cases-wild.js') }, { readMeaning } = require('../server/solar.js');
const SOLAR = process.argv.includes('solar'), SERVER = 'https://meal-ticket-opal.vercel.app/api/read', all = A.all(D.stores, N.places(require('../app/places.json')), D.campus); A.ready(D.stores);
async function read(kind, text) {
  if (!(kind === '추천' ? R.needCondition(text) : R.needReport(text, D.stores)) || !SOLAR) return readMeaning(kind, text, async () => { throw new Error('묻지 않음'); });
  for (;;) {
    const r = await fetch(SERVER, { method: 'POST', headers: { 'content-type': 'application/json', 'x-lunch-key': 'score-check-000000000000' }, body: JSON.stringify({ kind, text }) });
    if (r.status === 429) { await new Promise(f => setTimeout(f, 15000)); continue; }
    if (!r.ok) throw new Error('서버의 답 ' + r.status);
    return r.json();
  }
}
async function 추천(want, text) {
  const x = A.read(all, text), c = x.shop || x.from ? x.cond : await read('추천', text), p = A.picks(all, D.campus, { from: x.from, cond: c, text }, { seed: 7 });
  const got = [c.cat && '종류 ' + c.cat, c.menu && '메뉴 ' + (c.menu === '부드러운 음식' ? '죽' : c.menu), ...(c.words || []).map(w => '특징 ' + w), ...(c.not || []).map(w => '제외 ' + w), c.budget && '예산 ' + c.budget, c.cheap && '싼순', (c.near || (c.dist && c.dist <= 300)) && '가까이', p.zero.length && '제로'].filter(Boolean);
  const tell = Boolean(R.missed(text, c)) || Boolean(c.talk) || /몰라|모르|아직 없어요/.test(A.wish(text, c) || ''), fit = w => { const L = w.split(', '); return w === '-' ? !got.length && !R.missed(text, c) && !c.talk : w === '알림' ? !got.length && tell : L.every(t => got.includes(t)) && got.every(t => L.includes(t)); };
  return { got: got.join(', '), mark: want.split('|').some(fit) ? '맞음' : got.length ? '다름' : '못 읽음' };
}
async function 제보(want, text) { const { result: got } = await read('제보', text); return { got, mark: want.split(' ').includes(got) ? '맞음' : got === 'check' ? '사용자에게 물음' : '거꾸로' }; }
(async () => {
  console.error = () => {};
  for (const [name, set] of Object.entries(SETS)) for (const [kind, f] of [['추천', 추천], ['제보', 제보]]) {
    const n = {};
    for (const [want, text] of set[kind]) { const x = await f(want, text); n[x.mark] = (n[x.mark] || 0) + 1; if (x.mark !== '맞음') console.log(`${x.mark} | ${text} | 정답 ${want} | 읽음 ${x.got}`); }
    console.log(`${name} ${kind} ${set[kind].length}건 | ${Object.entries(n).map(([k, v]) => `${k} ${v}`).join(', ')}`);
  }
})();
