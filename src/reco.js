// reco.js — '추천' 화면
const IDEAS = [
  ['따뜻한 국물', 'gomtang'],
  ['냉면', 'naengmyeon'],
  ['매콤한 거', 'jjukkumi'],
  ['만원 이하 한식', 'bapsang'],
  ['빨리 나오는 곳', 'gimbap'],
  ['가까운 카페', 'coffee'],
];

let _recoId = 0;

const ask = (text, cond) => {
  if (!text) return;
  const t = { id: ++_recoId, text, from: S.origin.name, res: null };
  S.log.push(t);
  if (S.log.length > 6) S.log = S.log.slice(-6);
  S.tab = 'reco';
  S.open = false;
  render();
  Promise.all([cond || Share.read('추천', text), new Promise(go => setTimeout(go, 560))]).then(([read]) => {
    const c = read || Rules.toCondition(text);
    t.miss = cond ? '' : Rules.missed(text, c);
    if (!cond) Share.tick('web', t.miss && 'miss');
    t.res = Rules.recommend(DATA.stores, S.origin, c);
    render();
    const lastTurn = document.querySelector('.turn:last-of-type');
    if (lastTurn) {
      const y = lastTurn.offsetTop - 12;
      const scr = $('#scr');
      if (scr) scr.scrollTo({ top: y, behavior: 'smooth' });
    }
  });
};

const tagsOf = q => [Rules.distText(q.dist) + ' 안', Rules.won(q.budget) + ' 이하', q.cat, q.menu, ...(q.words || []), ...(q.not || []).map(n => n + ' 빼고')].filter(Boolean).map(x => `<span class="tag">${esc(x)}</span>`).join('');

const turn = t => {
  const wrap = x => `<section class="turn"><div class="bub me">${esc(t.text)}</div>${x}</section>`;
  if (!t.res) return wrap('<div class="bub bot dots" aria-label="찾는 중"><i></i><i></i><i></i></div>');
  const { q, top, total } = t.res;
  if (top.length) return wrap(`<div class="bub bot"><b>${total > 3 ? total + '곳 중 먼저 가 볼 3곳이에요' : total + '곳 찾았어요'}</b><p>${esc(t.miss || t.from + '에서 가까운 순으로 골랐어요.')}</p><div class="tags">${tagsOf(q)}</div></div><div class="list">${top.map((x, i) => card({ ...x, rank: i + 1 }, i)).join('')}</div>`);
  const far = q.dist < 1000 && Rules.recommend(DATA.stores, S.origin, { ...q, dist: 1000 }).top.length > 0, food = q.menu && !far;
  const title = food ? q.menu + josa(q.menu, '이', '가') + ' 확인된 가게가 아직 없어요' : '딱 맞는 곳이 없어요';
  const say = food ? '아직 메뉴를 모르는 가게도 있어요. 다른 음식으로 찾아보세요.' : far ? '거리를 1km로 넓혀 볼까요?' : '음식 종류나 가격 조건을 빼 보세요.';
  return wrap(`<div class="bub bot"><b>${esc(title)}</b><p>${esc(t.miss || say)}</p><div class="tags">${tagsOf(q)}</div><div class="acts"><button class="btn s" data-act="${far ? 'widen' : 'loose'}">${far ? '1km까지 찾기' : '조건 없이 찾기'}</button></div></div>`);
};

const vReco = () => {
  const hi = `
    <div class="hi">
      <h2>오늘 뭐 먹을까요?</h2>
      <p>먹고 싶은 걸 적으면 식권이 되는 곳만 골라 드려요.</p>
    </div>`;
  const ideas = S.log.length === 0
    ? `<div class="ideas">${IDEAS.map(([label, key], i) =>
        `<button data-act="ask" data-v="${esc(label)}" style="--n:${i}">
          ${Food.thumb(key)}<b>${esc(label)}</b>
        </button>`).join('')}</div>`
    : '';
  const turns = S.log.map(turn).join('');
  const quick = S.log.length > 0
    ? `<div class="quick">${IDEAS.map(([label]) =>
        `<button type="button" data-act="ask" data-v="${esc(label)}">${esc(label)}</button>`).join('')}</div>`
    : '';
  return `
    ${head()}
    <main class="scr chat" id="scr">
      ${hi}
      ${ideas}
      ${turns}
    </main>
    <form class="askbar" data-form="ask">
      ${quick}
      <div class="in">
        <input name="q" placeholder="예: 500m 안에서 순대국" aria-label="먹고 싶은 것과 조건" autocomplete="off" enterkeyhint="search">
        <button aria-label="찾기">${icon('send')}</button>
      </div>
    </form>`;
};

ACT.ask = (v) => ask(v);
FORM.ask = (form) => {
  const input = form.querySelector('input[name=q]');
  const text = input ? input.value.trim() : '';
  if (input) input.value = '';
  ask(text);
};
ACT.widen = () => {
  const last = S.log[S.log.length - 1];
  if (!last || !last.res) return;
  const cond = { ...last.res.q, dist: 1000 };
  ask('1km까지 넓혀서', cond);
};
ACT.loose = () => ask('조건 없이 가까운 곳', { dist: 1000, words: [] });
