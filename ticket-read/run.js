// 한 줄을 받아 src의 규칙대로 처리한다. 사용법: node ticket-read/run.js "한 줄 글"
const path = require('path'), from = f => require(path.join(__dirname, '..', f));
const R = from('src/rules.js'), Names = from('src/names.js'), Ask = from('src/ask.js'), D = from('src/data.js');
const all = Ask.all(D.stores, Names.places(from('app/places.json')), D.campus);
const RESULT = { ok: '결제됨', no: '결제 안 됨', check: '결제 언급 없음' };
const today = new Date(Date.now() + 9 * 36e5).toISOString().slice(0, 10);
Ask.ready(D.stores);
function handle(text) {
  const { p, name, list, shop } = Ask.line(all, D.stores, text), said = p.result !== 'check', ask = Ask.read(all, text);
  if (!said && ask.shop && /메뉴|추천|뭐|뭘|골라|얼마|가격|파는|\?/.test(text)) { // 한 가게의 메뉴를 묻는 말
    const a = Ask.about(all, D.campus, ask);
    return ['추천', a.title + ': ' + a.items.map(x => `${x.s.name} ${x.list.map(m => m.name).join('·') || '메뉴 모름'} (${R.LABEL[x.s.status]})`).join(', ')];
  }
  const fresh = said && !list.length && name !== text;
  if ((shop && (said || p.store)) || fresh) {
    const out = [shop ? shop.name : '새 가게 ' + name, RESULT[p.result], p.menu ? '메뉴 ' + p.menu : '메뉴 없음', p.price ? R.won(p.price) : '가격 없음'];
    if (!said) out.push('결제 여부는 바꾸지 않음');
    else if (shop) { const r = R.reflect(shop, p.result, today); out.push((shop.place ? '목록에 없던 곳' : R.LABEL[r.before.status]) + ' → ' + R.LABEL[r.after.status]); }
    return ['제보', out.join(', ')];
  }
  if (said) return ['모름', list.length > 1 ? `이름이 비슷한 곳이 ${list.length}곳이라 어느 지점인지 물어봄: ${list.slice(0, 3).map(s => s.name).join(', ')}` : list.length ? `'${list[0].name}'인지 새 가게 '${name}'인지 물어봄` : '가게 이름을 찾지 못해서 반영하지 않음'];
  const c = ask.cond, asked = ask.from || c.dist || c.budget || c.cat || c.menu || c.words.length || c.not.length || c.dish || /아무거나|추천|어디/.test(text);
  if (!asked) return ['모름', '가게 이름이 없어서 반영하지 않음'];
  const r = Ask.picks(all, D.campus, ask);
  return ['추천', (r.total ? r.total + '곳: ' + r.top.map((x, i) => (i + 1) + '. ' + x.s.name + ' ' + x.d + 'm' + (x.dish ? ' ' + x.dish.name : '')).join(', ') : '0곳, 확인된 가게가 없다고 답함')];
}
if (require.main === module) { const [kind, answer] = handle(process.argv.slice(2).join(' ')); console.log(kind + ' | ' + answer); }
module.exports = handle;
