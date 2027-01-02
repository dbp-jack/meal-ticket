// reco.js — '추천' 화면. 조건에 맞는 곳을 세 곳씩 보여 주고, 가게를 콕 집어 물으면 그 가게의 메뉴를 고른다
const IDEAS = [
  ['메뉴 추천해줘', 'bapsang'],
  ['본죽 메뉴 추천', 'juk'],
  ['따뜻한 국물', 'gomtang'],
  ['매콤한 거', 'jjukkumi'],
  ['만원 이하 한식', 'sundubu'],
  ['가까운 카페', 'coffee'],
  ['냉면', 'naengmyeon'],
  ['빨리 나오는 곳', 'gimbap'],
];

let _recoId = 0;
const pause = (ms, x) => new Promise(go => setTimeout(go, ms, x));

/* 규칙으로 먼저 읽는다. 모르는 말이나 빼 달라는 말이 있을 때 서버에 뜻을 묻는다 */
const meaning = async text => {
  await Promise.race([Places.load(), pause(3000)]);
  const x = Ask.read(Places.all(), text);
  return x.shop || x.from ? x : { cond: (await Share.read('추천', text)) || x.cond, plain: true };
};
const answer = (t, opt) => { t.res = t.x.shop ? Ask.about(Places.all(), S.origin, t.x) : Ask.picks(Places.all(), S.origin, t.x, opt); };
const showTurn = t => { const el = $(`#turn${t.id}`), scr = $('#scr'); if (el && scr) scr.scrollTo({ top: el.offsetTop - 12, behavior: 'smooth' }); };

/* 질문 하나에 답한다. x는 읽을 필요가 없는 조건(단추로 찾을 때). 같은 질문을 다시 하면 앞에서 본 곳 다음 세 곳을 보여 준다 */
const ask = async (text, x) => {
  if (!text) return;
  const t = { id: ++_recoId, text, at: S.origin, res: null }, was = !x && [...S.log].reverse().find(v => v.text === text && v.at === S.origin && v.res && v.res.pages > 1);
  S.log.push(t);
  if (S.log.length > 6) S.log = S.log.slice(-6);
  S.tab = 'reco';
  S.open = false;
  render();
  [t.x] = await Promise.all([x || (was && was.x) || meaning(text), pause(560)]);
  const fit = x || t.x.shop ? null : Ask.refine(Places.all(), text, t.x.cond);
  if (t.x.plain) t.miss = Rules.missed(text, t.x.cond);
  t.wish = x ? '' : (fit && fit.note !== t.miss && fit.note) || Ask.wish(text, t.x.cond);
  if (!x) Share.tick('web', t.miss && 'miss');
  if (fit) { t.x = { ...t.x, cond: fit.cond }; if (!fit.cond.stuck) t.miss = fit.note === t.miss ? t.miss : ''; }
  answer(t, was ? { seed: was.res.seed, page: was.res.page + 1 } : { seed: 1 + Math.floor(Math.random() * 99998) });
  render();
  showTurn(t);
};

const tagsOf = q => [Rules.distText(q.dist) + ' 안', Rules.won(q.budget) + ' 이하', ...Ask.tell(q)].map(x => `<span class="tag">${esc(x)}</span>`).join('');
const farBox = L => L.length ? `<div class="sect"><h3>조금 더 걸으면 되는 곳</h3></div><div class="rows">${L.map(x => row(x.s, x.d)).join('')}</div>` : '';
const maybeBox = (L, ask) => L.length ? `<div class="sect"><h3>결제를 아직 모르는 곳</h3></div><p class="care">${esc(ask)}</p><div class="rows">${L.map(x => row(x.s, x.d)).join('')}</div>` : '';

const dearBox = (q, L) => L.length ? `<div class="sect"><h3>식권 금액을 넘는 곳</h3></div><p class="care">넘는 금액은 비플머니로 내요.</p><div class="rows">${L.map(x => row({ ...x.s, addr: `${q.menu ? (Rules.menuHit(x.s, q.menu) || { name: x.s.main }).name : x.s.main} ${Rules.won(x.price)}` }, x.d)).join('')}</div>` : '';
const lostBox = L => L.length ? `<div class="sect"><h3>결제되지만 위치를 모르는 곳</h3></div><p class="care">결제됐다는 제보가 있어요. 어디인지 안다면 가게를 눌러 지도에 찍어 주세요.</p><div class="rows">${L.map(s => row(s)).join('')}</div>` : '';

/* 제로페이를 직접 물었을 때만. 비플페이로 추천하는 곳과 섞지 않는다 */
const zeroBox = (q, L) => q.zero ? `<div class="sect"><h3>제로페이만 확인된 곳</h3></div><p class="care">${L.length ? '비플페이는 아직 몰라요. 주문 전에 물어보세요.' : '조건에 맞는 곳을 1km 안에서 찾지 못했어요.'}</p>${L.length ? `<div class="rows">${L.map(x => row(x.s, x.d)).join('')}</div>` : ''}` : '';

/* 한 가게의 메뉴. 지점이 여럿이면 가까운 세 곳을 보여 준다 */
const menuRow = (m, s) => `<div>${Food.thumb(Food.pick(m.name, s.cat), 'xs')}<span>${esc(m.name)}</span><b class="num ${m.price ? '' : 'none'}">${m.price ? Rules.won(m.price) : '가격 미확인'}</b></div>`;
const shopTurn = a => `<div class="bub bot"><b>${esc(a.title)}</b><p>${esc(a.say)}</p>${a.pay ? `<p class="ask">${esc(a.pay)}</p>` : ''}</div>${a.items.map(({ s, d, list }) => `<section class="mbox">${row(s, d)}<div class="ms">${chip(s.status)}${s.place ? '' : `<small>${esc(Rules.when(s))}</small>`}</div>${list.length ? `<div class="menus">${list.slice(0, a.items.length > 1 ? 3 : 5).map(m => menuRow(m, s)).join('')}</div>${s.menus.length > Math.min(list.length, a.items.length > 1 ? 3 : 5) ? `<button class="btn s sub" data-act="open" data-v="${s.id}">메뉴 ${s.menus.length}개 모두 보기</button>` : ''}` : `<div class="links"><a href="https://map.kakao.com/link/search/${encodeURIComponent(s.name)}" target="_blank" rel="noopener">카카오맵에서 메뉴 보기</a></div>`}</section>`).join('')}${a.instead.length ? `<div class="sect"><h3>대신 결제되는 곳</h3></div><div class="rows">${a.instead.map(x => row(x.s, x.d)).join('')}</div>` : ''}`;

/* 추천은 세 곳만 고르니, 나머지는 찾기 화면의 검색으로 이어 준다 */
const allBtn = q => { const n = q && q.menu ? Ask.total(Places.all(), q.menu) : 0; return n > 1 ? `<button class="btn s sub again" data-act="lookup" data-v="${esc(q.menu)}">${icon('search')}‘${esc(q.menu)}’ 검색 결과 ${n}곳 모두 보기</button>` : ''; };
ACT.lookup = v => { ACT.tab('find'); S.q = v; render(); };

const turn = t => {
  const wrap = x => `<section class="turn" id="turn${t.id}"><div class="bub me">${esc(t.text)}</div>${x}</section>`;
  if (!t.res) return wrap('<div class="bub bot dots" aria-label="찾는 중"><i></i><i></i><i></i></div>');
  if (t.res.items) return wrap(shopTurn(t.res));
  const { q, top, total, page, pages, dish, how, far, maybe, zero, lost, dear, talk } = t.res, note = t.miss || t.wish;
  if (top.length) {
    const title = dish ? '이 메뉴는 어때요?' : pages < 2 ? `${total}곳 찾았어요` : `${total}곳 중 ${page ? '다른' : '먼저 가 볼'} ${top.length}곳이에요`;
    return wrap(`<div class="bub bot"><b>${title}</b><p>${esc(note || how)}</p><div class="tags">${tagsOf(q)}</div></div><div class="list">${top.map((x, i) => card({ ...x, rank: page * 3 + i + 1, want: q.menu }, i)).join('')}</div>${pages > 1 ? `<button class="btn s sub again" data-act="nextpick" data-v="${t.id}">다른 곳 보기</button>` : ''}${zeroBox(q, zero)}${farBox(far)}${dearBox(q, dear)}${lostBox(lost)}${maybeBox(maybe, t.res.ask)}${allBtn(q)}`);
  }
  const food = q.menu && !far.length;
  const title = far.length ? Rules.distText(q.dist) + ' 안에는 없어요' : talk ? talk.title : t.x.cond.stuck ? '맞는 곳을 찾지 못했어요' : dear.length ? '식권 금액 안에서는 없어요' : lost.length ? '위치를 모르는 곳만 찾았어요' : maybe.length ? '식권이 되는 곳은 아직 없어요' : food ? q.menu + josa(q.menu, '이', '가') + ' 확인된 가게가 아직 없어요' : '딱 맞는 곳이 없어요';
  const say = far.length ? '조금 더 걸으면 식권이 되는 곳이 있어요.' : dear.length ? '조금 더 내면 먹을 수 있는 곳이 있어요.' : lost.length ? '식권으로 결제됐다는 제보가 있는 곳이에요.' : maybe.length ? '결제를 아직 모르는 곳을 찾았어요.' : food ? '아직 메뉴를 모르는 가게도 있어요. 다른 음식으로 찾아보세요.' : '음식 종류나 가격 조건을 빼 보세요.';
  return wrap(`<div class="bub bot"><b>${esc(title)}</b><p>${esc(note || say)}</p>${t.x.cond.stuck ? '' : `<div class="tags">${tagsOf(q)}</div>`}<div class="acts">${talk && talk.to === '제보' ? '<button class="btn s" data-act="tab" data-v="report">제보하러 가기</button>' : `<button class="btn s" data-act="${far.length ? 'widen' : 'loose'}">${far.length ? '1km까지 찾기' : '조건 없이 찾기'}</button>`}</div></div>${zeroBox(q, zero)}${farBox(far)}${dearBox(q, dear)}${lostBox(lost)}${maybeBox(maybe, t.res.ask)}${allBtn(q)}`);
};

const vReco = () => {
  const hi = `
    <div class="hi">
      <h2>오늘 뭐 먹을까요?</h2>
      <p>먹고 싶은 것이나 가게 이름을 적으면 식권이 되는 곳과 메뉴를 골라 드려요.</p>
    </div>`;
  const ideas = S.log.length === 0
    ? `<div class="ideas">${IDEAS.slice(0, 6).map(([label, key], i) =>
        `<button data-act="ask" data-v="${esc(label)}" style="--n:${i}">
          ${Food.thumb(key)}<b>${esc(label)}</b>
        </button>`).join('')}</div>
      <p class="hint c">못 읽은 문장은 이름을 지우고 30일 동안 모아 두었다가 배워요. 누가 적었는지는 남기지 않아요.</p>`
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
        <input name="q" placeholder="예: 본죽 메뉴 추천, 매콤한 거" aria-label="먹고 싶은 것이나 가게 이름" autocomplete="off" enterkeyhint="search" maxlength="100">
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
ACT.nextpick = v => {
  const t = S.log.find(x => x.id === Number(v));
  if (!t || !t.res) return;
  answer(t, { seed: t.res.seed, page: t.res.page + 1 });
  render();
  showTurn(t);
};
ACT.widen = () => {
  const last = S.log[S.log.length - 1];
  if (!last || !last.res) return;
  ask('1km까지 넓혀서', { ...last.x, cond: { ...last.res.q, dist: 1000 } });
};
ACT.loose = () => ask('조건 없이 가까운 곳', { cond: { dist: 1000, words: [], near: true } });
