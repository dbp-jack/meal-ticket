// 상황만 말한 문장을 알아듣는지 채점한다. 사용법: node eval/score-situation.js [solar]
// solar를 붙이면 Solar가 읽을 문장을 배포한 서버에 묻는다(1분에 10번까지라 20분쯤). 채점용 표시를 달아 저장되지 않는다. 붙이지 않으면 규칙만으로 읽는다
const R = require('../src/rules.js'), N = require('../src/names.js'), A = require('../src/ask.js'), D = require('../src/data.js'), { 결제, ...SETS } = require('./cases-situation.js'), { readMeaning } = require('../server/solar.js');
const SOLAR = process.argv.includes('solar'), SERVER = 'https://meal-ticket-opal.vercel.app/api/read', all = A.all(D.stores, N.places(require('../app/places.json')), D.campus); A.ready(D.stores);
async function read(kind, text) {
  if (!SOLAR || !(kind === '추천' ? R.needCondition(text) : R.needReport(text, D.stores))) return readMeaning(kind, text, async () => { throw new Error('묻지 않음'); });
  for (;;) {
    const r = await fetch(SERVER, { method: 'POST', headers: { 'content-type': 'application/json', 'x-lunch-key': 'score-check-000000000000' }, body: JSON.stringify({ kind, text }) });
    if (r.status === 429) { await new Promise(f => setTimeout(f, 15000)); continue; }
    if (!r.ok) throw new Error('서버의 답 ' + r.status);
    return r.json();
  }
}
const SHORT = { '부드러운 음식': '부드러운', '가벼운 음식': '가벼운', '시원한 음식': '시원한', 샐러드: '가벼운' };
// 알아들은 것을 한 줄로. 서비스가 답을 만드는 차례와 같다
async function heard(text) {
  const x = A.read(all, text), c = x.cond.talk ? x.cond : await read('추천', text), k = A.refine(all, text, c).cond, talk = k.talk || c.talk;
  return talk ? ['말 ' + talk] : [k.cat && '종류 ' + k.cat, k.menu && (SHORT[k.menu] || '메뉴 ' + k.menu), ...(k.words || []), ...(k.not || []).map(w => '제외 ' + w), k.cheap && '저렴', (k.near || (k.dist && k.dist <= 300)) && '가까이', k.full && '가격높은', k.various && '골고루', c.any && '아무거나', ...(c.unknown || []).map(w => '모름 ' + w)].filter(Boolean);
}
(async () => {
  console.error = () => {};
  for (const [name, L] of Object.entries(SETS)) {
    let good = 0;
    for (const [why, want, raw] of L) {
      const [text, bad] = raw.split(' !'), got = await heard(text), has = w => w === '못' ? !got.length : w.endsWith(' *') ? got.some(g => g.startsWith(w.slice(0, -1))) : got.includes(w), ok = want.split('|').some(has) && !(bad && has(bad));
      if (ok) good++; else console.log(`${got.length ? '다르게 읽음' : '못 알아들음'} | ${why} | ${text} | 정답 ${want} | 읽음 ${got.join(', ') || '없음'}`);
    }
    console.log(`${name} ${L.length}건 | 맞음 ${good}`);
  }
  const n = {};
  for (const [why, want, text] of 결제) { const { result } = await read('제보', text), mark = want.split(' ').includes(result) ? '맞음' : result === 'check' ? '사용자에게 물음' : want.includes(result === 'ok' ? 'no' : 'ok') ? '거꾸로' : '틀리게 정함'; n[mark] = (n[mark] || 0) + 1; if (mark !== '맞음') console.log(`${mark} | ${why} | ${text} | 정답 ${want} | 읽음 ${result}`); }
  console.log(`결제 ${결제.length}건 | ${Object.entries(n).map(x => x.join(' ')).join(', ')}`);
})();
