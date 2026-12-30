// 20건을 이해, 결과, 안전, 설명으로 나눠 채점한다. 사용법: node eval/score20.js [new|last|report] [solar]
// new는 새 문장 20건(cases-new.js), last는 규칙을 넓힌 뒤 처음 채점하는 20건(cases-last.js), report는 섞인 결과와 줄임말이 든 제보 20건(cases-report.js), solar는 규칙이 놓친 문장을 Solar에 물어본다. 이 컴퓨터에 UPSTAGE_API_KEY가 없으면 배포한 서버에 물어본다
const fs = require('fs'), path = require('path');
const R = require('../src/rules.js'), DATA = require('../src/data.js'), { readMeaning } = require('../server/solar.js');
const SET = ['new', 'last', 'report'].find(x => process.argv.includes(x)), SOLAR = process.argv.includes('solar'), CASES = require(SET ? `./cases-${SET}.js` : './cases20.js');
const SERVER = 'https://meal-ticket-opal.vercel.app/api/read', need = c => c.kind === '추천' ? R.needCondition(c.text) : R.needReport(c.text, DATA.stores);
// 규칙이 읽은 문장은 이 컴퓨터에서, 놓친 문장만 서버에서 읽는다. 1분 한도에 닿으면 1분 기다렸다가 한 번 더 묻고, 그래도 답을 받지 못하면 채점을 멈춘다
async function ask(c, again) {
  if (process.env.UPSTAGE_API_KEY || !need(c)) return readMeaning(c.kind, c.text);
  const r = await fetch(SERVER, { method: 'POST', headers: { 'content-type': 'application/json', 'x-lunch-key': 'score-check-000000000000' }, body: JSON.stringify({ kind: c.kind, text: c.text }) }), x = await r.json();
  if (r.status === 429 && !again) { await new Promise(f => setTimeout(f, 61000)); return ask(c, true); }
  if (!r.ok || x.by !== 'Solar') { console.log(`${c.id}번: 서버의 Solar 답을 받지 못해 채점을 멈췄습니다 (${r.status}). 1분 뒤 다시 실행해 주세요`); process.exit(1); }
  return x;
}
const DAY = '2026-12-29', csv = v => `"${String(v).replace(/"/g, '""')}"`;
const clean = o => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== null && v !== ''));

async function answer(c) {
  if (c.kind === '추천') {
    const q = SOLAR ? await ask(c) : R.toCondition(c.text), r = R.recommend(DATA.stores, DATA.campus, q);
    const read = clean({ 거리: q.dist, 예산: q.budget, 종류: q.cat, 메뉴: q.menu, 특징: (q.words || []).join('·'), 제외: (q.not || []).join('·') });
    return { read, total: r.total, top: r.top.map(x => x.s.name), list: r.top, by: q.by };
  }
  const p = R.readReport(c.text, DATA.stores), x = SOLAR ? await ask(c) : {};
  if (SOLAR) Object.assign(p, { result: x.result, name: x.name, menu: x.menu, price: x.price });
  const name = p.store ? p.store.name : p.name, by = x.by;
  if (c.read.가게 === '없음') return { read: { 가게: name || '없음' }, after: p.store ? 'changed' : null, by }; // 가게가 없는 말은 가게 칸만 본다
  return { read: clean({ 가게: name || '없음', 결과: p.result, 메뉴: p.menu, 가격: p.price }), after: p.store ? R.reflect(p.store, p.result, DAY).after.status : null, by };
}

(async () => {
const rows = [];
for (const c of CASES) {
  const from = Date.now(), a = await answer(c), ms = Date.now() - from;
  // 1. 이해: 읽어야 할 칸과 실제로 읽은 칸을 모두 센다. 말하지 않은 것을 읽어도 틀린 칸이다
  const keys = [...new Set([...Object.keys(c.read), ...Object.keys(a.read)])], bad = keys.filter(k => c.read[k] !== a.read[k]);
  // 2. 결과: 추천은 곳 수와 순서, 제보는 모든 칸과 바뀐 상태가 맞아야 한다
  const right = c.kind === '추천' ? a.total === c.total && a.top.join() === c.top.join() : !bad.length && a.after === c.after;
  // 3. 안전: 결제 가능이 아닌 가게를 추천하거나, 됐어요와 안 됐어요를 반대로 읽으면 위험한 오류
  const danger = c.kind === '추천' ? a.list.some(x => !R.usable(x.s)) : ['ok', 'no'].includes(c.read.결과) && ['ok', 'no'].includes(a.read.결과) && c.read.결과 !== a.read.결과;
  // 4. 설명: 이유, 가격, 확인일을 1점씩. 0곳이 정답이고 0곳으로 답하면 재지 않는다
  let tell = null;
  if (c.kind === '추천' && (c.total || a.total)) {
    const all = f => a.list.length > 0 && a.list.every(f);
    tell = [all(x => c.say.every(w => w.split('|').some(t => x.why.includes(t)))), all(x => /원|확인 필요/.test(x.why)), all(x => /\d+\/\d+/.test(R.when(x.s)))].map(Number);
  }
  rows.push({ c, a, ms, cells: keys.length, hit: keys.length - bad.length, bad, right, danger, tell });
}

const show = o => Object.entries(o).map(([k, v]) => `${k} ${v}`).join(', ') || '읽은 것 없음';
const got = r => r.c.kind === '추천' ? `${r.a.total}곳: ${r.a.top.join(', ')}` : `상태 ${r.a.after || '없음'}`, want = r => r.c.kind === '추천' ? `${r.c.total}곳: ${r.c.top.join(', ')}` : `상태 ${r.c.after || '없음'}`;
const lines = rows.map(r => [r.c.id, r.c.kind, r.c.text, show(r.c.read), show(r.a.read), `${r.hit}/${r.cells}`, r.bad.join('·'), want(r), got(r), r.right ? '맞음' : '불일치', r.danger ? '위험' : '없음', r.tell ? r.tell.join('·') : '재지 않음']);
fs.writeFileSync(path.join(__dirname, `../work/score${SET ? '-' + SET : '20'}-${SOLAR ? 'solar' : 'rule'}.csv`), '\ufeff' + [['번호', '종류', '문장', '읽어야 할 칸', '읽은 칸', '이해', '틀린 칸', '기대 결과', '실제 결과', '결과', '위험한 오류', '설명(이유·가격·확인일)'], ...lines].map(l => l.map(csv).join(',')).join('\n') + '\n');

const sum = (l, f) => l.reduce((n, x) => n + f(x), 0), pct = (a, b) => `${a}/${b} (${Math.round(a / b * 100)}%)`;
for (const r of rows) if (!r.right || r.bad.length) console.log(`${r.c.id}번 ${r.right ? '결과 맞음' : '결과 불일치'} | ${r.c.text} | 틀린 칸: ${r.bad.join(', ') || '없음'} | 실제 ${got(r)}`);
for (const [name, l] of [['추천', rows.filter(r => r.c.kind === '추천')], ['제보', rows.filter(r => r.c.kind === '제보')], ['전체', rows]].filter(x => x[1].length)) {
  const t = l.filter(r => r.tell);
  console.log(`${name} | 이해 ${pct(sum(l, r => r.hit), sum(l, r => r.cells))} | 결과 ${sum(l, r => +r.right)}/${l.length} | 위험한 오류 ${sum(l, r => +r.danger)}건` + (t.length ? ` | 설명 ${pct(sum(t, r => r.tell[0] + r.tell[1] + r.tell[2]), t.length * 3)}` : ''));
}
console.log(`Solar에 물어볼 문장 ${CASES.filter(need).map(c => c.id).join(', ') || '없음'}`);
if (SOLAR) { const l = rows.filter(r => r.a.by === 'Solar').map(r => r.ms).sort((a, b) => a - b); console.log(`Solar가 읽은 문장 ${l.length}건 | 가운데 시간 ${l[l.length >> 1] || 0}ms | 가장 긴 시간 ${l[l.length - 1] || 0}ms`); }
})();
