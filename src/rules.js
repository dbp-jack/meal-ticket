// 식권 로직 — 가게 추천, 제보 읽기, 상태 변경 규칙
const Rules = (() => {

  // ── 1) 값 보여 주기 ──────────────────────────────────────────────
  const LABEL = { ok:'비플페이 결제 가능', one:'가능 제보 1명', check:'결제 확인 필요', no:'비플페이 결제 불가' };

  const won = (n) => {
    if (n == null || isNaN(n)) return '';
    return Number(n).toLocaleString('ko-KR') + '원';
  };

  const md = (date) => {
    if (!date) return '날짜 모름';
    const m = date.slice(5, 7);
    const d = date.slice(8, 10);
    if (!m || !d || m === '00' || d === '00') return '날짜 모름';
    return m + '/' + d;
  };

  const meters = (a, b) => {
    if (!a || !a.lat || !a.lon || !b || !b.lat || !b.lon) return Infinity;
    return Math.round(Math.hypot((a.lat - b.lat) * 110990, (a.lon - b.lon) * 88352));
  };

  const walkMin = (d) => Math.max(1, Math.ceil(d * 1.4 / 66.7));

  const distText = (d) => {
    if (d == null || d === Infinity) return '';
    if (d >= 1000) return (d / 1000).toFixed(d % 1000 === 0 ? 0 : 1).replace(/\.0$/, '') + 'km';
    return d + 'm';
  };

  const priceOf = (s) => s.price ?? s.ref ?? null;

  const usable = (s) => s.status === 'ok' || s.status === 'one';

  const priceText = (s) => {
    if (s.price != null) return won(s.price);
    if (s.ref != null) return '약 ' + won(s.ref);
    return '가격 미확인';
  };

  const menuText = (s) => {
    if (!s.menus || s.menus.length === 0) {
      return s.main ? s.main + ', 메뉴 미확인' : '메뉴 미확인';
    }
    const names = s.menus.slice(0, 3).map(m => m.name);
    return names.join(', ');
  };

  const when = (s) => {
    if (s.status === 'no') {
      const lastLog = (s.log && s.log.length > 0) ? s.log[s.log.length - 1] : null;
      if (lastLog && lastLog.date) return md(lastLog.date) + ' 제보';
      return '제보 없음';
    }
    if (s.status === 'check') {
      if (s.mixed) return '제보가 엇갈려요';
      return '결제 여부를 몰라요';
    }
    // ok / one
    if (s.last) return md(s.last) + ' 결제 확인';
    return '결제 확인';
  };

  // ── 2) readPrice(text) ────────────────────────────────────────────
  // '9,000원'→9000, '9천원'→9000, '만원'→10000, '만이천원'→12000,
  // '1만 2천원'→12000, '6700'→6700, 없으면 null.
  // 네 자리보다 작은 숫자(예: 119호, 2명)는 가격이 아닙니다.
  const readPrice = (text) => {
    if (!text) return null;

    // 0단계: '만'+'원'이 모두 있고 아랍숫자가 섞인 복합형 우선 처리.
    //       예: '1만 2천원' → 1만(10000)+2천(2000)=12000.
    //       '만이천원'처럼 한글만 섞인 것은 2단계에서 처리.
    const manIdx = text.indexOf('만');
    const wonIdx = text.lastIndexOf('원');
    if (manIdx >= 0 && wonIdx > manIdx) {
      const beforeMan = text.slice(0, manIdx).replace(/[^0-9]/g, '');
      const beforeWon = text.slice(manIdx + 1, wonIdx);
      const 천Match = beforeWon.match(/(\d+)\s*천/);
      const 만 = beforeMan ? Number(beforeMan) : 0;
      const 천 = 천Match ? Number(천Match[1]) : 0;
      const sum = (만 >= 1 ? 만 : 0) * 10000 + (천 >= 1 ? 천 : 0) * 1000;
      if (sum >= 1000 && (만 >= 1 || 천 >= 1)) return sum;
    }

    // 1단계: 아랍숫자 + 원 패턴 (쉼표 제거). '9,000원', '6700원' 등.
    const arabicWon = text.match(/[0-9,]+원/g);
    if (arabicWon) {
      for (const m of arabicWon) {
        const numStr = m.replace(/,/g, '').replace('원', '');
        const num = Number(numStr);
        if (isNaN(num)) continue;
        if (num >= 1000) return num;                      // '6700원' → 6700
      }
    }
    // 아랍숫자 + 천원/만원 처리. '9천원' → 9000, '1만원' → 10000
    const arabicUnit = text.match(/[0-9,]+\s*(천원|만원)/g);
    if (arabicUnit) {
      for (const m of arabicUnit) {
        const clean = m.replace(/,/g, '');
        const numStr = clean.replace(/천원|만원/g, '').trim();
        const num = Number(numStr);
        if (isNaN(num)) continue;
        if (clean.endsWith('천원') && num >= 1) return num * 1000;
        if (clean.endsWith('만원') && num >= 1) return num * 10000;
      }
    }

    // 2단계: 한글 '만원' 표현
    const han = text.replace(/[^가-힣]/g, '');
    const korToArab = { 일:1, 이:2, 삼:3, 사:4, 오:5, 육:6, 칠:7, 팔:8, 구:9, 십:10, 백:100 };
    // '만원'이 들어 있는 모든 케이스 처리
    if (han.includes('만원')) {
      // 순수 '만원' 단독 (예: '만원' → 10000)
      if (/^만원$/.test(han)) return 10000;
      // '만' 앞에 한글 숫자가 있는 형태: '삼만원' → 3×10000=30000
      const manFront = han.match(/^([가-힣]+)만원$/);
      if (manFront) {
        const numWord = manFront[1]; // '삼'
        const num = korToArab[numWord] || 0;
        if (num >= 1) return num * 10000;
      }
      // '만원이하기', '만2천원' 등: '만' + (중간 한글/숫자) + '원' 구조
      // → '만'만 인식해서 일단 10000원 단위로 보고, 뒤의 '천' 단위는 별도 합산
      const manToken = han.match(/만([가-힣0-9]*)원/);
      if (manToken) {
        const middle = manToken[1]; // '이하기' 또는 '2천' 등
        let 만 = 1; // 기본 만 단위 계수 (1만)
        let 천 = 0;
        // 만 앞 한글 숫자 처리: '삼만원' → 만=3
        const firstWord = middle.match(/^([가-힣]+)/);
        if (firstWord) {
          const num = korToArab[firstWord[1]] || 0;
          if (num >= 1) 만 = num;
        }
        // 중간에 'X천'이 있으면 천 단위 합산
        const 천Match = middle.match(/(\d+|[가-힣]+)천/);
        if (천Match) {
          const 천Str = 천Match[1];
          const 천Num = korToArab[천Str] || Number(천Str) || 0;
          천 = 천Num;
        }
        const total = 만 * 10000 + 천 * 1000;
        if (total >= 1000) return total;
      }
    }
    // '천원이하기' 등 천 원 단위 (한글 숫자 + 천원)
    if (han.includes('천원')) {
      const hwan = han.match(/[가-힣]+천원/);
      if (hwan) {
        const numWord = hwan[0].replace('천원', '');
        const num = korToArab[numWord] || 0;
        if (num >= 1) return num * 1000;
      }
    }

    // 3단계: 쉼표 없는 순수 아랍숫자 (네 자리 이상만)
    const pureNum = text.replace(/[^0-9\s]/g, ' ').replace(/\s+/g, ' ').trim().split(' ');
    let best = null;
    for (const t of pureNum) {
      const n = Number(t);
      if (n >= 1000 && Number.isInteger(n) && t.trim() !== '') {
        if (best == null || n > best) best = n;
      }
    }
    if (best != null) return best;

    return null;
  };

  // ── 3) readMenu(text, store) ─────────────────────────────────────
  const MENU_LIST = [
    '순두부찌개','김치찌개','된장찌개','부대찌개','콩나물국밥','순대국','해장국',
    '감자탕','곰탕','갈비탕','설렁탕','삼계탕','육개장','평양냉면','비빔냉면',
    '냉면','칼국수','국수','수제비','우동','라면','돈까스','제육볶음','제육',
    '오징어볶음','쭈꾸미','낙지','비빔밥','볶음밥','덮밥','솜밥','백반','정식',
    '녹두전','순두부','간짬뽕','짬뽕','짜장면','떡볶이','김밥','불고기','초밥',
    '샐러드','샌드위치','아메리카노','콜드 브루','에스프레소','밀크티','라떼',
    '도시락'
  ];

  const readMenu = (text, store) => {
    if (!text) return '';
    let cleaned = text;
    // store가 있으면 가게 이름/별명을 글에서 제거
    if (store) {
      const exclusions = new Set();
      exclusions.add(store.name);
      if (store.alias) store.alias.forEach(a => exclusions.add(a));
      const sorted = [...exclusions].sort((a, b) => b.length - a.length);
      for (const ex of sorted) {
        const escaped = ex.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        cleaned = cleaned.replace(new RegExp(escaped, 'gi'), '');
      }
    }
    // menus에 있는 이름이 글에 들어있으면 그것 반환
    if (store && store.menus && store.menus.length > 0) {
      const sortedMenus = [...store.menus].sort((a, b) => b.name.length - a.name.length);
      for (const m of sortedMenus) {
        const escaped = m.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        if (new RegExp(escaped, 'i').test(cleaned)) return m.name;
      }
    }
    // MENU_LIST에서 가장 긴 것 찾기
    let longest = '';
    const upper = cleaned.toUpperCase();
    for (const name of MENU_LIST) {
      const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      if (new RegExp(escaped, 'i').test(cleaned)) {
        if (name.length > longest.length) longest = name;
      }
    }
    return longest;
  };

  // ── 4) toCondition(text) ─────────────────────────────────────────
  const DIST_MAP = {
    '500m': 500, '500미터': 500, '500 미터': 500, '500미터 이내': 500,
    '1km': 1000, '1킬로': 1000, '1키로': 1000, '1km 이내': 1000,
  };
  const CAT_MAP = {
    '한식': '한식', '밥집': '한식', '백반': '한식',
    '분식': '분식', '김밥': '분식',
    '중식': '중식', '짬뽕': '중식', '짜장': '중식',
    '햄버거': '패스트푸드', '버거': '패스트푸드',
    '빵': '베이커리',
    '편의점': '편의점', '도시락': '편의점',
    '카페': '카페', '커피': '카페', '음료': '카페',
  };
  const WORD_MAP = {
    '국물': '국물', '뜨끈': '국물', '따뜻': '국물',
    '국밥': '국물', '탕': '국물', '찌개': '국물', '해장': '국물',
    '매콤': '매콤', '매운': '매콤', '얼큰': '매콤',
    '빨리': '빨리', '빠른': '빨리', '금방': '빨리',
  };

  const toCondition = (text) => {
    if (!text) return { dist: undefined, budget: undefined, cat: undefined, menu: undefined, words: [] };
    const result = { dist: undefined, budget: undefined, cat: undefined, menu: undefined, words: [] };

    // dist
    for (const [key, val] of Object.entries(DIST_MAP)) {
      const escaped = key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      if (new RegExp(escaped, 'i').test(text)) { result.dist = val; break; }
    }
    if (result.dist == null && /가까운|근처|바로 앞/i.test(text)) result.dist = 300;

    // budget: 거리 단어 제거 후 readPrice
    let budgetText = text;
    for (const k of Object.keys(DIST_MAP)) {
      const escaped = k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      budgetText = budgetText.replace(new RegExp(escaped, 'gi'), '');
    }
    budgetText = budgetText.replace(/\d+m|\d+km|\d+미터|\d+킬로|\d+키로/g, '');
    budgetText = budgetText.replace(/가까운|근처|바로 앞/g, '');
    const bp = readPrice(budgetText);
    if (bp != null) {
      // '만원 이하' → 10000 (이하이므로 상한)
      if (/이하|밑|미만|~원/i.test(text) && bp >= 1000) result.budget = bp;
      else if (bp >= 1000) result.budget = bp;
    }

    // cat: 먼저 menu(도시락·김밥 제외)를 읽고, menu에서 찾지 못한 cat 키워드 찾기
    const menuName = readMenu(text, null);
    const menuAsCat = (menuName === '도시락' || menuName === '김밥') ? menuName : null;

    // cat 키워드 찾기 (menu로 읽은 단어는 cat에서 제외)
    const menuWords = (menuName && menuName !== '도시락' && menuName !== '김밥') ? [menuName] : [];
    const excludeFromCat = new Set(menuWords);

    // text에서 cat 키워드 찾기
    for (const [k, v] of Object.entries(CAT_MAP)) {
      if (excludeFromCat.has(k)) continue;
      const escaped = k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      if (new RegExp(escaped, 'i').test(text)) {
        if (result.cat == null) result.cat = v;
        break;
      }
    }
    // menu가 도시락/김밥이면 cat으로
    if (menuAsCat === '도시락') result.cat = '편의점';
    else if (menuAsCat === '김밥') result.cat = '분식';

    // menu: readMenu (도시락·김밥은 cat으로만 보내고 menu에서는 제외)
    if (menuName && menuName !== '도시락' && menuName !== '김밥') {
      result.menu = menuName;
    }

    // words
    const usedWords = new Set();
    if (result.menu) usedWords.add(result.menu);
    let foundWords = [];
    for (const [k, v] of Object.entries(WORD_MAP)) {
      if (usedWords.has(k)) continue;
      const escaped = k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      if (new RegExp(escaped, 'i').test(text)) {
        if (!foundWords.includes(v)) foundWords.push(v);
      }
    }
    result.words = foundWords;

    return result;
  };

  // ── 5) recommend(stores, origin, cond) ───────────────────────────
  const recommend = (stores, origin, cond) => {
    // q 구성
    const q = { dist: 500, budget: 12000, cat: null, menu: null, words: [] };
    if (cond.dist != null) q.dist = cond.dist;
    if (cond.budget != null) q.budget = cond.budget;
    if (cond.cat) q.cat = cond.cat;
    if (cond.menu) q.menu = cond.menu;
    if (cond.words && cond.words.length > 0) q.words = cond.words;

    // 위치가 있는 가게만 거리 계산에 사용 (전체 개수·left는 stores 기준)
    const withLoc = stores.filter(s => s.lat != null && s.lon != null);

    let steps = [
      { k: '전체', n: stores.length },
    ];

    // usable 필터 (전체 stores 기준)
    const usableList = stores.filter(usable);
    steps.push({ k: '결제 가능', n: usableList.length });

    // 거리 필터 (usable ∧ 거리)
    const nearList = usableList.filter(s => meters(s, origin) <= q.dist);
    steps.push({ k: distText(q.dist) + ' 안', n: nearList.length });

    // 예산 필터 (가격 모르면 통과)
    const withinBudget = nearList.filter(s => {
      if (q.menu) {
        // 해당 메뉴의 가격을 본다 (메뉴 이름에 q.menu가 포함돼 있으면 매칭)
        const menuItem = (s.menus || []).find(m => m.name.includes(q.menu));
        const p = menuItem ? menuItem.price : null;
        if (p == null) return true; // 모르면 통과
        return p <= q.budget;
      }
      const price = priceOf(s);
      if (price == null) return true;
      return price <= q.budget;
    });
    steps.push({ k: won(q.budget) + ' 넘는 곳 제외', n: withinBudget.length });

    // cat/menu/words 필터
    let filtered = withinBudget;
    if (q.cat || q.menu || q.words.length > 0) {
      filtered = withinBudget.filter(s => {
        if (q.cat) {
          if (s.cat !== q.cat) return false;
        }
        if (q.menu) {
          // 메뉴 이름에 q.menu가 포함돼 있으면 매칭 (예: '냉면' ⊂ '평양냉면')
          const menuMatch = (s.menus || []).some(m => m.name.includes(q.menu))
            || (s.main && s.main.includes(q.menu));
          if (!menuMatch) return false;
        }
        if (q.words.length > 0) {
          const tags = s.tags || [];
          if (!q.words.every(w => tags.includes(w))) return false;
        }
        return true;
      });
    }
    steps.push({ k: (q.words.length > 0 ? q.words.join('·') : (q.cat ? q.cat : (q.menu ? q.menu : ''))), n: filtered.length });

    steps = steps.filter(s => s.k); // 빈 key 제거 — steps는 let이므로 재할당 가능

    // 정렬: cat을 고르지 않았으면 식당 → 편의점·베이커리 → 카페 묶음 순서
    const categoryOrder = { '한식': 0, '분식': 0, '중식': 0, '패스트푸드': 1, '기타': 1, '베이커리': 2, '편의점': 2, '카페': 3 };
    const groupOrder = (s) => {
      if (q.cat) return 0; // cat 지정 시 순서 무관
      const cat = s.cat;
      if (cat === '한식' || cat === '분식' || cat === '중식') return 0;
      if (cat === '패스트푸드') return 1;
      if (cat === '베이커리' || cat === '편의점') return 2;
      if (cat === '카페') return 3;
      return 4;
    };

    const sorted = [...filtered].sort((a, b) => {
      const ga = groupOrder(a), gb = groupOrder(b);
      if (ga !== gb) return ga - gb;
      // 같은 그룹: ok > one, 그다음 가까운 순
      const statusOrder = { ok: 0, one: 1 };
      const sa = statusOrder[a.status] ?? 9;
      const sb = statusOrder[b.status] ?? 9;
      if (sa !== sb) return sa - sb;
      return meters(a, origin) - meters(b, origin);
    });

    const top = sorted.slice(0, 3).map(s => {
      const d = meters(s, origin);
      const whyParts = [];

      if (q.menu) {
        // 메뉴 이름에 q.menu가 포함돼 있으면 그 메뉴 이름으로 표시
        const menuItem = (s.menus || []).find(m => m.name.includes(q.menu));
        if (menuItem) {
          const last = menuItem.name.charCodeAt(menuItem.name.length - 1) - 44032;
          whyParts.push('메뉴에 ' + menuItem.name + (last >= 0 && last < 11172 && last % 28 ? '이' : '가') + ' 있어요');
        }
      }
      if (q.words.includes('국물')) {
        whyParts.push('국물 메뉴(' + s.main + ')');
      }
      if (q.words.includes('빨리')) {
        whyParts.push('빨리 나온다는 제보');
      }
      if (q.words.includes('매콤')) {
        const spicyMenu = (s.menus || []).find(m => m.name.includes(q.menu)) || null;
        whyParts.push('매콤한 메뉴(' + (spicyMenu ? spicyMenu.name : s.main) + ')');
      }
      // 가격 조각
      if (q.menu) {
        const menuItem = (s.menus || []).find(m => m.name.includes(q.menu));
        if (menuItem && menuItem.price != null) {
          whyParts.push(s.price != null ? won(menuItem.price) + '이라 식권 안에서 결제' : '참고 가격 ' + won(menuItem.price));
        } else if (s.price != null) {
          whyParts.push(won(s.price) + '이라 식권 안에서 결제');
        } else if (s.ref != null) {
          whyParts.push('참고 가격 ' + won(s.ref));
        } else {
          whyParts.push('가격은 가서 확인 필요');
        }
      } else {
        if (s.price != null) {
          whyParts.push(won(s.price) + '이라 식권 안에서 결제');
        } else if (s.ref != null) {
          whyParts.push('참고 가격 ' + won(s.ref));
        } else {
          whyParts.push('가격은 가서 확인 필요');
        }
      }

      return { s, d, why: whyParts.join(', ') };
    });

    const total = filtered.length;

    // left: 거리 안이지만 usable이 아닌 곳 (좌표 있는 stores 기준)
    const nearAll = withLoc.filter(s => meters(s, origin) <= q.dist);
    const left = nearAll.filter(s => !usable(s))
      .map(s => ({ s, d: meters(s, origin) }))
      .sort((a, b) => a.d - b.d);

    // steps 마지막 칸: 조건 있을 때만, 여러 개면 '·'로 잇기
    const lastStepKey = [];
    if (q.cat) lastStepKey.push(q.cat);
    if (q.menu) lastStepKey.push(q.menu);
    if (q.words.length > 0) lastStepKey.push(q.words.join('·'));
    if (lastStepKey.length > 0) {
      steps[steps.length - 1] = { k: lastStepKey.join('·'), n: filtered.length };
    }

    return { q, top, total, steps, left };
  };

  // ── 6) readReport(text, stores) ──────────────────────────────────
  const readReport = (text, stores) => {
    if (!text) return { store: null, name: '', result: 'check', menu: '', price: null };
    const lower = text.toLowerCase();

    // 결제 결과 읽기: 홀이나 자리 이야기는 빼고, 폐업은 결제 안 됨, 단말기 교체는 확인 필요로 본다
    const t = text.replace(/(홀|자리|매장\s*(안|내))[^.!?\n]{0,14}(안\s*(돼|되|됩|됨|된)|불가|못)[^.!?\n]{0,8}/g, ' ');
    const gone = /폐업|간판이|없어졌|이사\s*갔|문\s*닫았/.test(t);
    const wait = /단말기|교체\s*중|오늘만|일시/.test(t);
    const no = /안\s*(돼|되|됩|됨|된|됐|받)|불가|못\s*(했|써|쓰|하|씀)|거절|실패/.test(t);
    const yes = /됐|되었|됩니다|돼요|되네|되던|잘\s*돼|결제\s*(완료|했|함)|가능|성공/.test(t);
    const result = gone ? 'no' : wait ? 'check' : no ? 'no' : yes ? 'ok' : 'check';

    // store 찾기: name과 alias 중 가장 긴 이름 매칭
    let matchedStore = null;
    let matchedName = '';
    const nameCandidates = [];
    for (const s of stores) {
      const candidates = [s.name];
      if (s.alias) candidates.push(...s.alias);
      for (const c of candidates) {
        const escaped = c.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        if (new RegExp(escaped, 'i').test(text)) {
          nameCandidates.push({ name: c, store: s, len: c.length });
        }
      }
    }
    if (nameCandidates.length > 0) {
      nameCandidates.sort((a, b) => b.len - a.len);
      matchedStore = nameCandidates[0].store;
      matchedName = nameCandidates[0].name;
    }

    // store가 없을 때: 결제 말 앞에 나오는 가게 이름 찾기
    let name = matchedName;
    if (!matchedStore) {
      // 가게 이름 후보들에서 결제 관련 말 앞에 나오는 것 찾기
      const storeNames = stores.map(s => ({ name: s.name, len: s.name.length }))
        .sort((a, b) => b.len - a.len);
      for (const sn of storeNames) {
        const escaped = sn.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const idx = new RegExp(escaped, 'i').exec(text);
        if (idx && idx.index >= 0) {
          // 결제 말 앞인지 확인
          const before = text.slice(0, idx.index);
          if (/결제|됐|안|불가|가능/i.test(before) || before.trim() === '') {
            name = sn.name;
            break;
          }
        }
      }
    }

    const menu = readMenu(text, matchedStore);
    const price = readPrice(text);

    return { store: matchedStore, name, result, menu, price };
  };

  // ── 7) reflect(s, result, day) ────────────────────────────────────
  const reflect = (s, result, day) => {
    const before = { ...s };
    const copy = {
      ...s,
      okNew: s.okNew || 0,
      mixed: s.mixed || false,
      no: s.no || 0,
      log: s.log ? [...s.log] : [],
    };

    if (result === 'ok') {
      copy.okNew = (copy.okNew || 0) + 1;
      copy.last = day;

      if (before.status === 'ok') {
        // 그대로 ok
      } else if (before.status === 'one') {
        copy.status = 'ok';
      } else if (before.status === 'check') {
        if (copy.mixed) {
          copy.status = 'ok';
        } else {
          copy.status = 'one';
        }
      } else if (before.status === 'no') {
        if (copy.okNew === 1) {
          copy.status = 'check';
          copy.mixed = true;
        } else if (copy.okNew >= 2) {
          copy.status = 'ok';
          copy.no = 0;
          copy.mixed = false;
        }
      }
    } else if (result === 'no') {
      copy.no = (copy.no || 0) + 1;
      copy.okNew = 0;

      if (before.status === 'ok' || before.status === 'one') {
        if (copy.no < 2) {
          copy.status = 'check';
          copy.mixed = true;
        } else {
          copy.status = 'no';
        }
      } else if (before.status === 'no') {
        // 그대로 no
      } else if (before.status === 'check') {
        // check 상태에서 no 제보: no가 2 이상이면 no로
        if (copy.no >= 2) {
          copy.status = 'no';
        }
        // no가 1이면 check 유지 (mixed는 이미 true일 수 있음)
      }
    } else if (result === 'check') {
      // 상태 바꾸지 않음
    }

    // 다시 ok가 되면 no=0, mixed=false (위에서 이미 처리했지만 명시적으로)
    if (copy.status === 'ok') {
      copy.no = 0;
      copy.mixed = false;
    }

    // log 추가
    let logText = '';
    if (result === 'ok') logText = '비플페이 결제됨';
    else if (result === 'no') logText = '비플페이 결제 안 됨';
    else if (result === 'check') logText = '결제 여부는 모름';

    copy.log.push({ date: day || '', text: logText });

    // before와 after 비교용 상태만 남김
    const beforeStatus = { ...s };
    const after = {
      ...copy,
      status: copy.status,
    };

    return { before: beforeStatus, after };
  };

  return {
    LABEL,
    won, md, meters, walkMin, distText,
    priceOf, usable, priceText, menuText, when,
    readPrice, readMenu, toCondition,
    recommend, readReport, reflect,
  };
})();

if (typeof module !== 'undefined') module.exports = Rules;
