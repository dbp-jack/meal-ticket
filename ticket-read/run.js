// 한 줄을 받아 src/rules.js의 규칙대로 처리한다. 사용법: node ticket-read/run.js "한 줄 글"
const path = require('path');
const R = require(path.join(__dirname, '../src/rules.js'));
const D = require(path.join(__dirname, '../src/data.js'));
const RESULT = { ok: '결제됨', no: '결제 안 됨', check: '결제 언급 없음' };
const today = new Date(Date.now() + 9 * 36e5).toISOString().slice(0, 10);
function handle(text) {
  const p = R.readReport(text, D.stores), said = p.result !== 'check';
  if (p.store || p.name) {
    const out = [p.store ? p.store.name : '새 가게 ' + p.name, RESULT[p.result], p.menu ? '메뉴 ' + p.menu : '메뉴 없음', p.price ? R.won(p.price) : '가격 없음'];
    if (!said) out.push('결제 여부는 바꾸지 않음');
    else if (p.store) { const r = R.reflect(p.store, p.result, today); out.push(R.LABEL[r.before.status] + ' → ' + R.LABEL[r.after.status]); }
    return ['제보', out.join(', ')];
  }
  const c = R.toCondition(text), asked = c.dist || c.budget || c.cat || c.menu || c.words.length || /아무거나|추천|어디/.test(text);
  if (said || !asked) return ['모름', '가게 이름이 없어서 반영하지 않음'];
  const r = R.recommend(D.stores, D.campus, c);
  return ['추천', r.total ? r.total + '곳: ' + r.top.map((x, i) => (i + 1) + '. ' + x.s.name + ' ' + x.d + 'm').join(', ') : '0곳, 확인된 가게가 없다고 답함'];
}
if (require.main === module) { const [kind, answer] = handle(process.argv.slice(2).join(' ')); console.log(kind + ' | ' + answer); }
module.exports = handle;
