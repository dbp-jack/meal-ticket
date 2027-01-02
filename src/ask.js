// ask.js: 추천 질문 하나를 통째로 다룬다. 가게를 콕 집어 묻는 말이면 그 가게의 메뉴를 고르고, 결제를 아직 모르는 곳은 추천과 따로 찾는다. 웹과 런치봇이 함께 쓴다
const Ask = ((R, N) => {
  const names = s => [s.name, ...(s.alias || [])].map(N.plain);
  const food = n => { const m = n.replace(/이?랑$/, ''); return R.readMenu(m) === m; }; // '간짬뽕'은 가게 별명이지만 음식을 찾는 말로 본다
  // 배운 말과 아는 가게 이름을 규칙에 알려 준다. 가게 목록이 바뀔 때마다 부른다
  const ready = (stores, words = []) => R.know({ words, names: [...stores.flatMap(names), ...N.BRANDS].filter(n => n.length > 1 && !food(n)), plain: N.plain });
  // 아는 가게와 1.5km 안 음식점을 가까운 순으로 한 줄로 세운다. 이미 아는 곳과 같은 음식점은 뺀다
  const all = (stores, places, from) => [...stores, ...N.others(places, stores, R.meters)].map(s => ({ s, d: s.lat ? R.meters(s, from) : 1e9 })).sort((a, b) => a.d - b.d).map(x => x.s);

  const NOT = /^(?:은|는|이랑|랑|하고|도)?(?:말고|말구|빼고|빼줘|제외|싫|없|같은|처럼|비슷)/, BY = /^(?:에서)?(?:근처|옆|앞|주변|쪽|가까운|가까이)/;
  // 이 근처에서 찾을 수 있는 역과 큰 건물. 건물은 음식점 인허가 자료에 있는 같은 주소의 좌표를 쓴다
  const SPOTS = [{ id: 'dok', name: '독산역', lat: 37.466069, lon: 126.889476 }, { id: 'home', name: '홈플러스', lat: 37.468704, lon: 126.896913 }, { id: 'lotte', name: '롯데마트', as: '롯데\\s*마트|빅마켓', lat: 37.470613, lon: 126.895728 }, { id: 'hyun', name: '현대시티아울렛', as: '현대\\s*(?:시티)?\\s*아울렛', lat: 37.477601, lon: 126.889099 }];
  const spotIn = (text, tail = '') => SPOTS.find(x => new RegExp(`(?:${x.as || x.name})${tail}`).test(text)), NEAR = '\\s*(?:\\d번\\s*출구)?\\s*(?:근처|옆|앞|주변|쪽|안|에서)(?:에서)?';
  // 음식점 목록에만 있는 가게를 콕 집어 묻는 말('연화루 메뉴 추천'). 음식이나 종류가 든 말은 띄어쓰기까지 이름과 같을 때만 가게로 본다('국수집 추천', '동네 보쌈'은 가게 이름이 아니다)
  const ASKS = /(?:에서는?|에선|에는|은|는|의)?\s*(?:메뉴|뭐|뭘|무엇|무슨|추천|골라|인기|대표|얼마|가격|맛있|파는|어때).*$/;
  const told = (list, text) => {
    const part = text.trim().replace(ASKS, '').trim(), k = N.plain(part), c = R.toCondition(part), known = Boolean(c.cat || c.menu || c.words.length);
    if (k.length < 2 || !(known ? k.replace(c.menu || '', '').replace(/카페|커피|분식|한식|중식|일식|양식|베이커리|빵|편의점|버거|집|가게|식당|전문점|[부뷔]페/g, '') : R.needCondition(part))) return { part, L: [] };
    return { part, L: list.filter(s => s.place && (known ? s.name.startsWith(part) : N.plain(s.name).startsWith(k)) && !N.plain(s.name).slice(k.length).replace(N.AREA, '')) };
  };
  // 질문을 읽는다. '본죽 메뉴 추천해줘'는 shop, '본죽 근처 카페'는 from(출발하는 가게), 나머지는 조건(cond)만 준다
  const read = (list, text) => {
    if (R.payTalk(text) === 'yes') return { cond: { words: [], not: [], talk: '결제' } }; // 추천 칸에 적은 결제 이야기
    let k = N.plain(text); const plain = { cond: R.toCondition(text) };
    const found = [...list.filter(s => !s.place).flatMap(s => names(s).map(n => ({ n, s }))), ...N.BRANDS.map(n => ({ n }))].filter(x => x.n.length > 1 && k.includes(x.n) && !food(x.n)).sort((a, b) => b.n.length - a.n.length);
    for (const { n } of found) { const i = k.indexOf(n), no = i >= 0 && k.slice(i + n.length).match(NOT); if (no) k = k.slice(0, i) + ' ' + k.slice(i + n.length + no[0].length); } // 'GS25 말고 CU'는 CU를 묻는 말
    const hit = found.find(x => k.includes(x.n));
    if (!hit) { // 가게가 아니라 역 가까이에서 찾는 말
      const at = spotIn(text, NEAR);
      if (at) return { from: at, cond: R.toCondition(text.replace(new RegExp(`(?:${at.as || at.name})${NEAR}`), ' ')) };
      const { part, L } = told(list, text), { dist, cat, near, meal, ...cond } = R.toCondition(L.length ? text.replace(part, ' ') : '');
      return L.length ? { shop: { name: L.length === 1 ? L[0].name : part, list: L }, cond } : plain;
    }
    const at = k.indexOf(hit.n), after = k.slice(at + hit.n.length), rest = k.slice(0, at) + ' ' + after;
    const area = rest.match(N.AREA) || [], same = N.find(list, hit.n), L = area.length ? N.find(list, hit.n + area.join('')) : hit.s ? [hit.s] : same;
    if (BY.test(after)) {
      const from = L.find(s => s.lat), cond = R.toCondition(k.slice(0, at) + ' ' + after.replace(BY, ' '));
      return from ? { from, cond: { ...cond, dist: /\d\s*(?:m|km|미터|킬로|키로|분)/i.test(text) ? plain.cond.dist : undefined } } : plain;
    }
    const left = rest.replace(N.AREA, ' '), { dist, cat, near, meal, ...cond } = R.toCondition(left);
    if (!L.length || R.needCondition(left) || (cat && !L.some(s => s.cat === cat))) return plain;
    return { shop: { name: L.length === 1 ? L[0].name : N.label(hit.n), list: L }, cond };
  };

  // 한 가게에서 먹을 메뉴 고르기. 적은 조건에 맞고 식권 금액 안인 것만 준다. 비싸서 뺀 것(dear), 맞는 것이 없어 다른 메뉴를 보여 주는지(miss), 메뉴를 모르는지(none)도 알려 준다
  const KIND = { 국물: /탕|국(?!수)|찌개|전골|우동|라면|칼국수|수제비|짬뽕/, 매콤: /매[운콤]|불(?!고기)|얼큰|쭈꾸미|낙지|제육|떡볶이|마라|비빔냉면|짬뽕|김치/ };
  const menus = (s, c = {}) => {
    const most = c.budget || 12000, has = (m, w, off) => R.eats(m.name, w, off) || Boolean(KIND[w] && KIND[w].test(m.name)), L = (s.menus || []).filter(m => !(c.not || []).some(w => has(m, w, true)));
    const fit = L.filter(m => (!c.menu || R.eats(m.name, c.menu)) && (c.words || []).every(w => !KIND[w] || has(m, w))), miss = L.length > 0 && !fit.length, from = miss ? L : fit;
    return { list: from.filter(m => !(m.price > most) && !(m.side && !c.menu)), dear: from.filter(m => m.price > most), none: !(s.menus || []).length, miss };
  };

  // 결제를 아직 모르는 곳 가운데 조건에 맞는 가까운 곳. 안 된다는 제보가 있는 곳은 뺀다
  // 음식점 목록은 이름과 종류만 알아서, 음식 이름이 가게 이름에 들어 있거나 종류가 뚜렷한 곳만 고른다
  const maybe = (list, from, q, n = 3) => {
    const said = (s, w, off) => N.plain(s.name).replace(/수육개장/, '육개장').includes(N.plain(w)) || R.eats(N.plain(s.name), w, off), sort = s => s.cat === q.cat && (q.cat !== '카페' || N.kind(s.name) === '카페') && (!q.look || q.look.test(N.plain(s.name)));
    const fit = s => s.status === 'check' && !s.mixed && s.lat && !q.not.some(w => said(s, w, true)) && (s.place ? (q.menu ? said(s, q.menu) : !q.words.length && sort(s)) : R.fits(s, q) || Boolean(q.menu && said(s, q.menu)));
    if (!q.cat && !q.menu && !q.words.length) return [];
    const L = list.filter(fit).map(s => ({ s, d: R.meters(s, from) })).sort((a, b) => Boolean(a.s.place) - Boolean(b.s.place) || a.d - b.d), near = L.filter(x => x.d <= q.dist);
    return (near.length ? near : L.filter(x => x.d <= 1000)).slice(0, n);
  };
  // 이름에 그 음식이 든 가게가 없을 때 대신 찾아볼 종류. '짜장면'이면 이름이 중국집다운 곳을 찾는다
  const KIN = [[/짜장|짬뽕|탕수육|볶음밥/, '중식', /반점|짬뽕|짜장|중화|중국|[루각성원]$/], [/라면|떡볶이|쫄면|라볶이|순대|튀김|어묵/, '분식'], [/라멘|우동|소바|텐동|규동|덮밥|돈까스|가츠|초밥|연어/, '일식'], [/파스타|스파게티|스테이크|리[조소]또|피자/, '양식'], [/찌개|백반|제육|불고기|비빔밥/, '한식', /찌개|백반|밥상|집밥|가정식/]];
  const HOUSE = { 카페: '카페', 베이커리: '베이커리', 편의점: '편의점', 패스트푸드: '패스트푸드점' };
  const kin = q => { const [, cat, look] = KIN.find(([rx]) => rx.test(q.menu)) || []; return q.cat ? { cat: q.cat } : cat ? { cat, look } : null; };
  // 제로페이를 물었을 때 따로 보여 줄 곳. 제로페이만 확인된 가게 가운데 조건에 맞는 가까운 곳이고, 비플페이로 추천하는 곳과 섞지 않는다
  const zeros = (list, from, q, n = 3) => {
    const fit = s => R.zeroOnly(s) && s.lat && (R.fits(s, { ...q, meal: false }) || Boolean(q.menu && !q.not.some(w => R.fits(s, { not: [], words: [], menu: w })) && N.plain(s.name).includes(N.plain(q.menu))));
    const L = list.filter(fit).map(s => ({ s, d: R.meters(s, from) })).sort((a, b) => a.d - b.d), near = L.filter(x => x.d <= q.dist);
    return (near.length ? near : L.filter(x => x.d <= 1000)).slice(0, n);
  };
  // 결제를 아직 모르는 곳과, 그 위에 적을 말
  const unsure = (list, from, q) => {
    const L = maybe(list, from, q), k = L.length < 2 && q.menu ? kin(q) : null;
    if (!k) return { maybe: L, ask: '비플페이가 되는지 아직 몰라요. 주문 전에 물어보세요.' };
    const more = maybe(list, from, { ...q, ...k, menu: null }).filter(x => !L.some(y => y.s === x.s)).slice(0, 3 - L.length);
    if (L.length) return { maybe: [...L, ...more], ask: '비플페이가 되는지 아직 몰라요. 주문 전에 물어보세요.' + (more.length ? ` 뒤쪽은 가까운 ${HOUSE[k.cat] || k.cat + '집'}이라 그 메뉴를 파는지도 물어보세요.` : '') };
    return { maybe: more, ask: `이름에 ‘${q.menu}’${R.josa(q.menu, '이', '가').slice(q.menu.length)} 든 곳이 없어 가까운 ${HOUSE[k.cat] || k.cat + '집'}${R.josa(HOUSE[k.cat] || k.cat + '집', '을', '를').slice(-1)} 찾았어요. 비플페이가 되는지, 그 메뉴를 파는지 물어보세요.` };
  };

  // 점심을 찾는 말이 아닐 때의 답. 식권 규정은 자료가 없어 지어내지 않고 모른다고 한다. to는 이어 갈 곳
  const TALK = {
    결제: { title: '결제 이야기로 읽었어요', say: '여기는 추천을 찾는 곳이라 저장하지 않았어요. 가게 이름과 함께 제보에 적어 주시면 다음 사람에게 알려 드려요.', to: '제보' },
    불만: { title: '안내가 맞지 않았다면 죄송해요', say: '어느 가게가 어떻게 달랐는지 제보에 적어 주시면 확인해서 고칠게요.', to: '제보' },
    식권: { title: '식권 규정은 제가 몰라요', say: '제가 가진 것은 가게와 메뉴 자료뿐이에요. 식권을 나눠 준 담당자나 비플페이 고객센터에 물어보세요.', to: '' },
    잡담: { title: '저는 점심 고르는 일만 할 줄 알아요', say: '먹고 싶은 것이나 지금 상황을 적어 주시면 식권이 되는 곳을 골라 드릴게요.', to: '추천' },
  };
  const tell = q => [q.cat, q.menu, q.full && '식권 금액에 가깝게', q.various && '메뉴 여러 가지', ...(q.words || []), ...(q.not || []).map(x => N.label(x) + ' 빼고')].filter(Boolean);
  // 뜻은 알지만 자료가 없어 빼고 고른 말
  const wish = (text, c = {}) => { const L = R.wishes(text, c), U = c.unknown || [], [, at] = (text || '').match(R.PLACE) || []; return [R.toCondition(text).zero && '제로페이만 확인된 곳은 아래에 따로 보여 드려요. 먼저 나온 곳은 비플페이가 되는 곳이에요.', /채식|비건/.test(text || '') && R.toCondition(text).menu === '샐러드' && '채식 메뉴인지는 아직 몰라서 샐러드를 파는 곳으로 찾았어요. 들어가는 재료는 주문 전에 물어보세요.', !c.various && (U.includes('재료') || /알[레러]르?[기지]|못\s*먹|안\s*(?:들어[가간갈]|든|넣)/.test(text || '') || R.toCondition(text).not.some(n => /^(?:고기|해물|생선|밀가루)$/.test(n)) || (c.by === 'Solar' && (c.not || []).some(n => !R.toCondition(n).words.length && !R.readMenu(n) && !/식$|카페|베이커리|편의점|패스트푸드|국물|매콤|빨리/.test(n) && !R.toCondition(text).not.includes(n)))) && '음식에 들어가는 재료까지는 몰라요. 못 먹는 재료는 주문 전에 꼭 물어보세요.', at && !spotIn(at) && `${R.josa('‘' + at, '’은', '’는')} 위치를 아직 몰라서 캠퍼스에서 찾았어요.`, L.length && `${R.josa(L.join(', '), '은', '는')} 아직 몰라요. 아는 조건으로만 골랐어요.`, !L.length && U.includes('그밖') && '말씀하신 것에 맞춰 고를 자료는 아직 없어요. 아는 조건으로만 골랐어요.', c.various && '같이 먹는 사람과 입맛이 달라도 고르기 쉽게 메뉴가 여러 가지인 곳부터 골랐어요.'].filter(Boolean).join(' '); };

  // 가게를 묻는 말의 답: 가까운 지점 세 곳과 메뉴, 결제되는 곳이 없으면 대신 갈 곳
  const rank = s => R.usable(s) ? 0 : s.status === 'no' ? 3 : s.place ? 2 : 1;
  const about = (list, from, { shop, cond }) => {
    const L = [...shop.list].sort((a, b) => rank(a) - rank(b)), items = L.slice(0, 3).map(s => ({ s, d: s.lat ? R.meters(s, from) : null, ...menus(s, cond) })), [x] = items, many = L.length > 1;
    const good = L.some(R.usable), near = c => R.recommend(list.filter(s => !s.place), from, { dist: 1000, words: [], ...c }).top.slice(0, 2), alike = good ? [] : near({ cat: L[0].cat });
    const title = many ? `${R.josa(shop.name, '은', '는')} ${L.length}곳이에요` : x.none ? `${shop.name}의 메뉴는 아직 몰라요` : x.miss ? `${shop.name}에서 찾는 메뉴는 못 찾았어요` : `${shop.name}에서는 이거 어때요?`;
    const dear = x.dear.map(m => `${m.name} ${R.won(m.price)}`), over = !dear.length ? '' : dear.length > 2 ? `${R.won(cond.budget || 12000)}을 넘는 메뉴 ${dear.length}개는 뺐어요.` : `${R.josa(dear.join(', '), '은', '는')} ${R.won(cond.budget || 12000)}을 넘어서 뺐어요.`;
    const say = many ? '가까운 곳부터 보여 드려요.' : x.none ? '먹어 보고 메뉴를 제보해 주시면 다음 사람에게 보여 드려요.' : x.miss ? '대신 이런 메뉴가 있어요.' : over || `${R.won(cond.budget || 12000)} 안에서 골랐어요.`;
    const pay = good ? '' : L.every(s => s.status === 'no') ? '비플페이가 안 된다는 제보가 있어요.' : `${many ? '모두 ' : ''}비플페이가 되는지 아직 몰라요. 주문 전에 물어보세요.`;
    return { shop, cond, items, title, say, pay, instead: alike.length || good ? alike : near({}) };
  };

  // 물은 음식과 상관없는 곳을 고르지 않게 조건을 다시 맞춘다. 적은 음식이 어느 가게의 메뉴나 이름에 있으면 그 음식으로 찾고,
  // 없으면 비슷한 곳이라고 알린다(note). 아무것도 읽지 못했으면 아무 데나 고르지 않는다(stuck)
  // 이름만 다르고 같은 음식인 것은 짧은 쪽으로 찾는다
  const SAME = [[/순두부찌개/g, '순두부'], [/순대국밥/g, '순대국']], brief = w => w && SAME.reduce((r, [rx, to]) => r.replace(rx, to), w);
  const refine = (list, text, c) => { const talk = c.talk || (R.payTalk(text) === 'yes' && '결제'); if (talk) return { cond: { words: [], not: [], talk, stuck: true }, note: TALK[talk].say }; const r = narrow(list, text, c); return { ...r, cond: { ...r.cond, ...(r.cond.menu && { menu: brief(r.cond.menu) }) } }; };
  const narrow = (list, text, c) => {
    const blank = !c.cat && !c.menu && !(c.words || []).length && !(c.not || []).length && !R.got(c), why = R.whyNot(text), miss = R.missed(text, c);
    const own = R.dishes(text).filter(w => w !== c.menu), words = why && blank ? why.words.filter(w => w.length > 1) : [], part = words.length ? R.tidy(text).trim().replace(ASKS, '').trim() : '';
    const sells = (s, w) => (s.menus || []).some(m => R.eats(m.name, w)) || Boolean(s.main && R.eats(s.main, w)), called = (s, w) => N.plain(s.name).replace(/수육개장/, '').includes(N.plain(w)), at = w => list.some(s => s.status !== 'no' && (sells(s, w) || called(s, w)));
    // '얼큰수제비'처럼 메뉴판에 있는 이름을 그대로 적었으면 앞말을 조건으로 떼지 않고 그 메뉴로 찾는다
    const whole = new Set(list.flatMap(s => s.status === 'no' ? [] : (s.menus || []).map(m => N.plain(R.tidy(m.name))))), just = N.plain(R.tidy(text).trim().replace(ASKS, ''));
    if (just.length > 2 && just !== c.menu && whole.has(just) && !R.isKind(just)) return { cond: { menu: just, words: [], not: [] }, note: '' };
    const hit = own.find(at) || (part.length > 1 && N.plain(part).length > 1 && at(part) && part) || (words.length === 1 ? words.find(at) : words.find(w => list.some(s => !s.place && sells(s, w)))); // 낱말이 여럿이면 우연히 이름이 겹친 가게를 고르지 않게 메뉴만 본다
    if (hit) return { cond: { ...c, ...R.toCondition(R.tidy(text).replace(hit, ' ')), menu: hit }, note: '' };
    const quick = own.find(w => /^(?:삼각김밥|컵라면)$/.test(w));
    if (quick) return { cond: { ...c, menu: undefined, words: [], cat: '편의점' }, note: `${R.josa('‘' + quick, '’은', '’는')} 편의점에서 찾았어요.` };
    // '참치김치찌개'처럼 앞에 말이 붙은 이름은 뒤쪽 이름의 메뉴('김치찌개')로 찾는다
    const tail = own.map(w => [w, [...w].map((_, i) => w.slice(i)).slice(1).find(t => t.length > 1 && whole.has(t))]).find(x => x[1]);
    if (tail && tail[1] !== c.menu) return { cond: { ...c, ...R.toCondition(R.tidy(text).replace(tail[0], ' ')), menu: tail[1] }, note: `${R.josa('‘' + tail[0], '’을', '’를')} 파는 것이 확인된 곳은 아직 없어서 ${tail[1]} 파는 곳을 골랐어요.` };
    if (blank && miss) return { cond: { ...c, stuck: true }, note: miss };
    return { cond: c, note: miss || (own.length && !blank ? `${R.josa('‘' + own[0], '’을', '’를')} 파는 것이 확인된 곳은 아직 없어서 비슷한 곳을 골랐어요.` : '') };
  };

  // 물은 음식을 찾기 화면에서 검색하면 나올 곳의 수. 비슷한 이름으로 어림잡은 것은 세지 않는다
  const total = (list, word) => { const k = N.plain(word), r = word && !R.isKind(word) ? search(list, word) : { known: [], more: [] }; return [...r.known, ...r.more].filter(s => names(s).some(n => n.includes(k)) || [...(s.menus || []).map(m => m.name), s.main || ''].some(m => N.plain(R.tidy(m)).includes(k))).length; };

  // 조건에 맞는 세 곳. 넓은 질문은 순서를 섞는다. 세 곳이 안 되면 1km 안에서 결제되는 곳(far)을 더하고, 그래도 모자라면 결제를 아직 모르는 곳(maybe)을 따로 준다
  const picks = (list, from, x, { seed = 0, page = 0 } = {}) => {
    const start = x.from || from, c = x.cond, dish = Boolean(c.dish && !c.menu), mixed = R.broad(c) && seed > 0, first = s => menus(s, c).list;
    const known = list.filter(s => !s.place), r = R.recommend(known, start, c, { seed: mixed ? seed : 0, page, ...(dish && { only: s => first(s).length > 0 }) });
    const top = dish ? r.top.map(v => { const L = first(v.s); return { ...v, dish: L[seed % L.length] }; }) : r.top;
    if (c.stuck) return { ...r, top: [], total: 0, page: 0, pages: 1, far: [], lost: [], dear: [], maybe: [], zero: [], ask: '', seed, start, dish: false, how: '', stuck: true, talk: TALK[c.talk] || null };
    const lack = 3 - r.total, far = lack > 0 && !dish && r.q.dist < 1000 ? R.recommend(known, start, { ...c, dist: 1000 }).top.filter(x => !top.some(t => t.s === x.s)).slice(0, lack) : [];
    // 결제는 되지만 위치를 아직 모르는 곳. 거리를 잴 수 없어 차례에 넣지 않고 따로 알려 준다
    const lost = page || dish || x.from || c.near ? [] : known.filter(s => R.usable(s) && !s.lat && R.fits(s, r.q) && !(R.priceOf(s) > r.q.budget)).slice(0, 2);
    // 찾는 음식은 있지만 식권 금액을 넘는 곳. 금액을 따로 적지 않았을 때만 알려 준다
    const dear = page || dish || c.budget || R.broad(c) ? [] : known.filter(s => R.usable(s) && s.lat && R.meters(s, start) <= Math.max(r.q.dist, 500) && R.fits(s, r.q)).map(s => ({ s, d: R.meters(s, start), price: c.menu ? (R.menuHit(s, c.menu) || {}).price || R.priceOf(s) : R.priceOf(s) })).filter(x => x.price > r.q.budget).sort((a, b) => a.d - b.d).slice(0, 2);
    return { ...r, top, far, lost, dear, seed, start, dish, ...(lack > far.length ? unsure(c.zero ? list.filter(s => !R.zeroOnly(s)) : list, start, r.q) : { maybe: [], ask: '' }), zero: c.zero ? zeros(known, start, r.q) : [], how: `${start.name}에서 ${mixed ? '걸어갈 만한 곳을 섞어서' : c.full ? '값이 식권 금액에 가까운 곳부터' : c.various ? '메뉴가 여러 가지인 곳부터' : c.cheap ? '가격이 낮은 곳부터' : '가까운 순으로'} 골랐어요.` };
  };
  // 한 줄 제보에서 가게와 결제 결과를 함께 읽는다. 음식점 목록에서 찾은 곳도 아는 가게처럼 이름을 빼고 읽어야 뒤에 붙은 메뉴와 '맛있어요'를 놓치지 않는다
  const line = (list, stores, text) => {
    const near = N.look(list, text), top = near.list[0], own = near.part.split(/\s+/).find(w => N.plain(w).replace(N.AREA, '').length > 1), known = top && top.place ? [...stores, { ...top, alias: [...(top.alias || []), near.part, own].filter(Boolean) }] : stores;
    const p = R.readReport(text, known), said = p.result !== 'check' || Boolean(p.price), s = p.store && !p.store.place ? p.store : null;
    let name = said || /결제|페이|비플|식권/.test(text) ? N.head(text) || p.name || text : text;
    const { list: shops, part } = N.look(list, name), shop = N.one(list, part || name) || (shops.length ? null : s); // shop은 한 곳으로 정해도 되는 가게
    while (p.menu && /\s/.test(name) && name.split(/\s+/).pop().includes(p.menu)) name = name.replace(/\s+\S+$/, ''); // 새 가게로 적을 이름에서 메뉴를 뺀다
    const word = p.menu && text.slice(Math.max(text.indexOf(name), 0) + name.length).split(/[\s,.!?]+/).find(w => w.endsWith(p.menu)); // '모둠초밥'을 '초밥'으로 줄이지 않는다
    return { p: { ...p, store: s, menu: word || p.menu }, said, name, known, shop, list: s && !shops.includes(s) && !shop ? [...shops, s] : shops };
  };
  // 찾기 화면의 검색: 이름에 그 말이 든 곳, 그 메뉴를 파는 곳, 그 종류인 곳. 하나도 없으면 비슷한 이름을 찾는다. known은 결제 여부를 적어 둔 가게, more는 음식점 목록에만 있는 곳
  const search = (list, text) => {
    const q = String(text || '').trim(), k = N.plain(q);
    if (!k) return { known: [], more: [] };
    const hit = s => names(s).some(n => n.includes(k)) ? 1 : (s.menus || []).some(m => N.plain(m.name).includes(k)) || (s.main && N.plain(s.main).includes(k)) ? 2 : s.cat === q || (s.tags || []).includes(q) ? 3 : 0;
    const L = list.map(s => ({ s, h: hit(s) })).filter(x => x.h), found = L.length ? L.sort((a, b) => a.h - b.h || rank(a.s) - rank(b.s)).map(x => x.s) : N.look(list, q).list;
    return { known: found.filter(s => !s.place), more: found.filter(s => s.place) };
  };
  return { ready, all, search, read, line, menus, tell, wish, about, refine, total, picks, SPOTS };
})(typeof Rules === 'undefined' ? require('./rules.js') : Rules, typeof Names === 'undefined' ? require('./names.js') : Names);

if (typeof module !== 'undefined') module.exports = Ask;
