// cells.js: 채점 문장을 규칙이 읽은 칸과 틀린 칸. 채점(score20.js)과, 새 말을 배우기 전 확인(server/learn.js)이 함께 쓴다
const R = require('../src/rules.js'), DATA = require('../src/data.js');
const clean = o => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== null && v !== ''));

const condition = q => clean({ 거리: q.dist, 예산: q.budget, 종류: q.cat, 메뉴: q.menu, 특징: (q.words || []).join('·'), 제외: (q.not || []).join('·') });
const report = (p, name) => clean({ 가게: name || '없음', 결과: p.result, 메뉴: p.menu, 가격: p.price });
// 말하지 않은 것을 읽어도 틀린 칸이다. 가게가 없는 말은 가게 칸만 본다
const wrong = (want, got) => [...new Set([...Object.keys(want), ...Object.keys(got)])].filter(k => want[k] !== got[k]);
const missed = c => {
  if (c.kind === '추천') return wrong(c.read, condition(R.toCondition(c.text))).length;
  const p = R.readReport(c.text, DATA.stores), name = p.store ? p.store.name : p.name;
  return c.read.가게 === '없음' ? Number((name || '없음') !== '없음') : wrong(c.read, report(p, name)).length;
};

// 채점 문장 전부: 추천과 제보 80건, 넓힌 추천 문장 80건, 헷갈리는 제보와 먹고 남긴 말 293건
const read = t => Object.fromEntries(t.split(', ').filter(Boolean).map(x => { const [k, ...v] = x.split(' '); return [k, /거리|예산/.test(k) ? Number(v[0]) : v.join(' ')]; }));
const result = (want, t) => ({ kind: '제보', text: t, miss: () => { const r = R.readReport(t, DATA.stores), got = want.includes(':') ? `${r.store ? r.store.name : ''}:${r.result}` : r.result; return Number(!want.split(' ').includes(got)); } });
const all = () => [
  ...['cases20', 'cases-new', 'cases-last', 'cases-report'].flatMap(f => require(`./${f}.js`)).map(c => ({ kind: c.kind, text: c.text, miss: () => missed(c) })),
  ...Object.values(require('./cases-words.js')).flat().map(([want, text]) => ({ kind: '추천', text, miss: () => missed({ kind: '추천', text, read: read(want) }) })),
  ...['cases-mixed', 'cases-taste'].flatMap(f => Object.values(require(`./${f}.js`)).flat()).map(([want, t]) => result(want, t)),
];

module.exports = { condition, report, wrong, all };
