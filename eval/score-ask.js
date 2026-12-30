// 가게 이름 76건과 추천 질문 80건을 규칙만으로 채점한다. 사용법: node eval/score-ask.js
// 이름은 맨 먼저 나온 가게가 정답인지(한 줄 제보는 웹의 제보 칸과 같은 방법으로 읽는다), 추천 질문은 읽은 조건이 정답과 모두 같은지 본다. 결과는 work/score-ask.csv에 남는다
const fs = require('fs'), path = require('path');
const R = require('../src/rules.js'), Names = require('../src/names.js'), Ask = require('../src/ask.js'), DATA = require('../src/data.js'), { condition } = require('./cells.js');
const all = Ask.all(DATA.stores, Names.places(require('../app/places.json')), DATA.campus), csv = v => `"${String(v).replace(/"/g, '""')}"`;
Ask.ready(DATA.stores);

const tidy = L => L.map(x => (x.startsWith('특징') ? '특징 ' + x.slice(3).split('·').sort().join('·') : x)).sort().join(', ');
const line = ([want, text]) => { const [top] = Ask.line(all, DATA.stores, text).list; return { got: top ? top.name : '없음', want, solar: false }; };
const name = ([want, text]) => { const one = Names.one(all, text), [top] = Names.find(all, text); return { got: want === '정하지 않음' ? (one ? one.name : '정하지 않음') : top ? top.name : '없음', want, solar: false }; };
const words = ([want, text]) => {
  const { cond, shop, from } = Ask.read(all, text), cells = Object.entries(condition(cond)).map(([k, v]) => `${k} ${v}`);
  return { got: tidy([...cells, ...(shop ? ['가게 ' + shop.name] : [])]), want: tidy(want.split(', ').filter(Boolean)), solar: !shop && !from && R.needCondition(text) };
};

const rows = [];
for (const [title, sets, read] of [['가게 이름', require('./cases-names.js'), name], ['추천 질문', require('./cases-words.js'), words]]) for (const [set, list] of Object.entries(sets)) {
  const L = list.map(c => ({ title, set, text: c[1], ...(set === '한줄제보' ? line : read)(c) }));
  rows.push(...L);
  for (const x of L.filter(x => x.got !== x.want)) console.log(`틀림 | ${x.text} | 기대 ${x.want || '조건 없음'} | 읽음 ${x.got || '조건 없음'}`);
  console.log(`${title} ${set} | ${L.filter(x => x.got === x.want).length}/${L.length}${title === '추천 질문' ? ` | Solar에 물을 문장 ${L.filter(x => x.solar).length}` : ''}`);
}
fs.writeFileSync(path.join(__dirname, '../work/score-ask.csv'), '\ufeff' + [['종류', '묶음', '문장', '정답', '읽은 것', '결과', 'Solar에 물음'], ...rows.map(x => [x.title, x.set, x.text, x.want || '조건 없음', x.got || '조건 없음', x.got === x.want ? '맞음' : '틀림', x.solar ? '예' : '아니오'])].map(l => l.map(csv).join(',')).join('\n') + '\n');
