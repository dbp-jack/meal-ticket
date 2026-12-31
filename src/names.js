// names.js: 적은 이름으로 가게를 찾는다. 웹, 서버, 런치봇이 함께 쓴다
// 간판과 등록된 이름이 다르거나('메가커피'와 '메가엠지씨커피') 낱말 차례가 달라도('홈플러스 금천사거리'와 '금천 홈플러스 사거리점') 찾는다
const Names = (() => {
  const bare = t => String(t || '').normalize('NFC').replace(/[^0-9a-z가-힣]/gi, '').toLowerCase();
  // 한 상표를 부르는 여러 이름. 앞의 이름 하나로 맞춘 뒤 비교한다. 짧은 이름은 뒤에 지점 이름이 올 때만 그 상표로 본다('GS육천냉면'은 편의점이 아니다)
  const SPOT = '(?=$|금천|독산|가산|구로|시흥)';
  const SAME = [
    ['메가커피', '메가(?:엠지씨|mgc)(?:커피)?'], ['컴포즈커피', '컴포즈(?!커피)'], ['빽다방', '백다방'], ['스타벅스', '스벅|스타벅스커피'], ['투썸플레이스', '투[썸섬](?!플레이스)'], ['매머드', '[매메]머드(?:커피|익스프레스)?'],
    ['텐퍼센트', '텐퍼센트(?:스페셜티)?(?:커피)?|10퍼센트(?:커피)?'], ['이디야', '이디야커피'], ['배스킨라빈스', '베스킨라빈스|baskinrobbins|배라' + SPOT], ['던킨', '던킨도[너넛][츠트]?'], ['엔제리너스', '엔젤리너스'],
    ['파리바게뜨', '파리바[게케]트|파바(?!게)'], ['뚜레쥬르', '뚜레주르|뚜쥬(?:르)?'], ['맥도날드', '한국맥도날드(?:유)?|맥날'], ['kfc', '케이에프씨'], ['서브웨이', '써브웨이|섭웨이'], ['맘스터치', '맘터'],
    ['cu', '씨유'], ['gs25', '지에스25|(?:지에스|^gs)' + SPOT], ['세븐일레븐', '^세븐' + SPOT], ['bbq', '비비큐'], ['bhc', '비에이치씨'], ['본죽', '본죽앤?비빔밥(?:cafe|카페)?'], ['돈까스', '돈가스|돈[까카]츠'], ['쭈꾸미', '주꾸미'],
  ].map(([to, from]) => [to, new RegExp(from, 'g')]);
  const kept = new Map(); // 음식점이 2천 곳이 넘어서 한 번 다듬은 이름은 기억해 둔다
  const plain = t => { const k = String(t || ''); if (!kept.has(k)) { if (kept.size > 9000) kept.clear(); kept.set(k, SAME.reduce((s, [to, rx]) => s.replace(rx, to), bare(k))); } return kept.get(k); };
  const BRANDS = [...SAME.map(x => x[0]).filter(b => !/돈까스|쭈꾸미/.test(b)), ...'바나프레소 더벤티 공차 파스쿠찌 감성커피 요거프레소 롯데리아 버거킹 이마트24 한솥도시락 한솥 이삭토스트 홍콩반점 김밥천국 신전떡볶이 교촌치킨 피자스쿨 놀부부대찌개 역전할머니맥주'.split(' ')];
  const label = b => /^[a-z]/.test(b) ? b.toUpperCase() : b;
  // 동네와 건물 이름. 어느 가게인지보다 어느 지점인지를 알려 준다
  const AREA = /금천|독산|가산|구로|시흥|디지털(?:단지)?|홈플러스|롯데캐슬|롯데타워|아울렛|테크노타운|정훈단지|시티렉스|퍼블릭|로데오|사거리|오거리|직영|본점|\d*호?점$|역/g;
  // q의 글자 가운데 n에 두 글자 넘게 이어서 나오는 글자 수
  const cover = (q, n) => { let c = 0; for (let i = 0; i < q.length;) { let l = 0; while (i + l < q.length && n.includes(q.slice(i, i + l + 1))) l++; if (l > 1) c += l; i += Math.max(l, 1); } return c; };
  // 적은 이름 k와 가게 이름 n이 얼마나 맞는지. 1이면 적은 말이 모두 들어 있다. in은 가게 이름 뒤에 메뉴처럼 다른 말이 붙었을 때 그 이름의 길이
  const rate = (k, own, n) => {
    if (n.includes(k)) return { r: 1, eq: n === k };
    if (n.length > 1 && k.includes(n)) { // 붙은 말이 지점 이름이면 그 지점이어야 한다
      const left = (k.replace(n, '').match(AREA) || []).join('');
      return left ? { r: n.length / (n.length + left.length) } : { r: 0.9, in: n.length };
    }
    const all = Math.min(1, cover(k, n) / (k.replace(/점$/, '') || k).length); // '메가커피 홈플러스점'의 '점'은 없어도 된다
    return { r: 0.99 * (own.length > 1 ? (cover(own, n) / own.length < 0.6 ? 0 : all) : Number(all === 1)) };
  };
  const of = s => [s.name, ...(s.alias || [])].map(plain);
  // 맞는 정도가 높은 차례. 같으면 이미 아는 가게를 앞에 두고, 그다음은 받은 차례(가까운 순)를 지킨다. 이름이 똑같은 곳이 있으면 글자만 겹치는 곳은 뺀다
  const rank = (list, typed) => {
    const k = plain(typed), own = k.replace(AREA, '');
    if (!k) return [];
    const L = list.map(s => ({ s, ...of(s).map(n => rate(k, own, n)).sort((a, b) => b.r - a.r || (b.in || 0) - (a.in || 0))[0] })).filter(x => x.r >= 0.5), top = Math.max(...L.map(x => x.r)), long = Math.max(...L.map(x => x.in || 0)), sure = L.some(x => x.eq);
    return L.filter(x => (sure ? x.r === 1 : x.r > top - 0.12) && (!x.in || x.in === long)).sort((a, b) => b.r - a.r || Boolean(a.s.place) - Boolean(b.s.place));
  };
  const find = (list, typed) => rank(list, typed).map(x => x.s);
  const exact = (list, typed) => { const k = plain(typed); return k ? list.filter(s => of(s).includes(k)) : []; };
  // 한 곳으로 정해도 되는 이름이면 그 가게, 아니면 null. '가산초밥'을 '백초밥 가산점'으로 정하지 않는다
  const one = (list, typed) => {
    const same = exact(list, typed), sure = same.filter(s => !s.place), [s, more] = sure.length === 1 ? sure : same.length ? same : find(list, typed), k = plain(typed), own = k.replace(AREA, '');
    if (!s || more) return null;
    return same.length || of(s).some(n => (n.length > 1 && k.includes(n)) || (cover(k, n) === k.length && ((own && n.startsWith(own)) || cover(n, k) >= n.length * 0.8))) ? s : null;
  };

  // 한 줄 제보에서 가게 이름만 남긴다. 앞에 적은 때('점심에')를 떼고, 다녀왔다거나 결제됐다는 이야기부터 뒤를 버린다
  const WHEN = /^(?:(?:오늘|어제|그제|방금|아까|지금|점심|저녁|아침|주말)(?:은|에|때|에는)?|이번에)\s+/;
  const TALK = /에서\s+|\s+(?=비플|식권|결제|계산|제로페이|카드|현금|안\s*[돼되됐됨됩받]|못\s|됐|되|돼(?!지)|됨|됩|맛|먹|마[시셨]|\S*[만천백]원|갔|가\s?[봤서]|다녀|들렀|추천|강추|또\s|잘\s|\d)/;
  const head = text => {
    let t = String(text || '').trim().replace(/(?:에|앞에|옆에|안에)\s+있는\s+/g, ' ').replace(/(\S+)에서\s+/, (m, a) => (plain(a).replace(AREA, '') ? m : a + ' ')); // '홈플러스에서 메가커피'의 가게는 메가커피다
    while (WHEN.test(t)) t = t.replace(WHEN, '');
    return /^(?:비플|식권|결제|계산|제로페이|카드|현금|안\s|못\s)/.test(t) ? '' : t.split(TALK)[0].trim().slice(0, 40); // '비플 안 되는 곳 많네요'에는 이름이 없다
  };
  // 이름 뒤에 메뉴까지 이어 적었으면('메가커피 금천 홈플러스 아메리카노') 맨 뒤의 말부터 떼며 다시 찾는다. part는 그때 이름으로 본 글이다
  const look = (list, typed) => {
    const w = head(typed).split(/\s+/).filter(Boolean), parts = w.map((_, i) => w.slice(0, w.length - i).join(' '));
    const clear = (part, L) => { const own = part.split(' ').map(x => plain(x).replace(AREA, '')).find(x => x.length > 1) || ''; return own.length > 1 && of(L[0].s).some(n => n.startsWith(own)) && (L.length <= 8 || BRANDS.includes(own)); }; // '학교 앞 분식'의 '학교'나 '김밥'만 남으면 가게 이름이 아니다
    let near = null; // 이름이 통째로 맞는 데까지 떼어 본다. 'GS25 도시락'에서 아는 지점 하나로 정하지 않고 'GS25'의 지점을 모두 보여 준다
    for (const part of [typed, ...parts]) {
      const L = rank(list, part), good = L.length > 0 && L[0].r >= 0.9 && (part === typed || clear(part, L)), found = good && { list: L.map(x => x.s), part };
      if (good && L[0].r >= 0.99) return found;
      near = near || found;
    }
    return near || { list: find(list, typed), part: '' };
  };

  // 이름으로 아는 음식 종류. 인허가 자료에는 같은 상표도 종류가 제각각이라(스타벅스가 '기타') 이름이 뚜렷하면 이름을 따른다
  const NOPE = /호프|맥주|포차|주점|키즈|뽀로로|pc|피씨|스터디|만화|보드게임|라이브/;
  const KIND = [
    ['분식', /분식|김밥|떡볶이/], ['패스트푸드', /롯데리아|버거|맥도날드|맘스터치|kfc|서브웨이/], ['편의점', /^cu(?![a-z])|gs25|세븐일레븐|이마트24|편의점/], ['베이커리', /파리바게뜨|뚜레쥬르|던킨|베이커리(?!카페)|제과/],
    ['카페', /커피|카페|다방|coffee|cafe|스타벅스|투썸플레이스|매머드|텐퍼센트|이디야|배스킨라빈스|엔제리너스|바나프레소|더벤티|공차|파스쿠찌|요거프레소/], ['일식', /초밥|스시|사시미|라멘|소바|돈까스|카츠|규동|텐동|일식/], ['양식', /파스타|스파게티|피자|스테이크|레스토랑|비스트로|양식/],
  ];
  const kind = (name, cat = '') => { const n = plain(name), hit = !NOPE.test(n) && KIND.find(([, rx]) => rx.test(n)); return hit ? hit[0] : cat; };

  // 1.5km 안 음식점 목록(app/places.json). 결제 여부는 모르는 곳이라 추천하지 않고, 제보할 때 이름과 위치를 찾는 데 쓴다
  // 번호는 이름과 위치로 만든다. 목록을 새로 받아 차례가 바뀌어도 전에 보낸 단추가 다른 가게를 가리키지 않는다
  const tag = t => 'p' + [...t].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0, 2166136261).toString(36);
  const places = rows => rows.map(([name, addr, lat, lon, cat]) => ({ id: tag(name + lat + lon), name, addr, lat, lon, cat: kind(name, cat), status: 'check', main: '', menus: [], alias: [], tags: [], log: [], check: '확인', place: true }));
  // 목록의 음식점이 이미 아는 가게인지. 이름이 같고 가깝거나, 같은 자리에서 한쪽 이름이 다른 쪽에 들어 있으면 같은 곳이다
  const same = (p, s, far) => of(s).some(a => { const b = plain(p.name); return a === b ? !s.lat || far(s, p) <= 150 : Boolean(s.lat) && Math.min(a.length, b.length) > 2 && (a.includes(b) || b.includes(a)) && far(s, p) <= 30; });
  const others = (list, stores, far) => list.filter(p => !stores.some(s => same(p, s, far)));
  // 운영 화면에서 배운 가게 별명을 붙인다. 뜻은 'store:가게 번호'로 적혀 있다
  const nick = (list, words = []) => { const L = words.filter(w => /^store:/.test(w.means)); return L.length ? list.map(s => { const a = L.filter(w => w.means === 'store:' + s.id).map(w => w.word); return a.length ? { ...s, alias: [...(s.alias || []), ...a] } : s; }) : list; };

  return { plain, find, look, head, exact, one, places, same, others, nick, kind, BRANDS, AREA, label };
})();

if (typeof module !== 'undefined') module.exports = Names;
