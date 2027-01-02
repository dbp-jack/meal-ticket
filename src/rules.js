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
    if (d === 0) return '같은 건물'; // 홈플러스처럼 건물에서 출발하면 그 안의 가게는 0m가 된다
    if (d >= 1000) return (d / 1000).toFixed(d % 1000 === 0 ? 0 : 1).replace(/\.0$/, '') + 'km';
    return d + 'm';
  };

  const priceOf = (s) => s.price ?? s.ref ?? null;

  const usable = (s) => s.status === 'ok' || s.status === 'one';

  const zeroOnly = (s) => s.status === 'check' && !!s.zero && !s.mixed; // 제로페이는 되지만 비플페이는 아직 모르는 곳

  const priceText = (s) => {
    if (s.price != null) return won(s.price);
    if (s.ref != null) return '약 ' + won(s.ref);
    return '가격 미확인';
  };

  const menuText = (s, want) => {
    if (!s.menus || s.menus.length === 0) {
      return s.main ? s.main + ', 메뉴 미확인' : '메뉴 미확인';
    }
    return menuList(s, want).slice(0, 3).map(m => m.name).join(', ');
  };
  // 찾는 메뉴, 식권 금액 안의 메뉴, 나머지 순서로 늘어놓는다. side는 곁들이는 메뉴
  const menuList = (s, want, most = 12000) => { const at = m => (want && eats(m.name, want) ? 0 : 2) + (m.side || m.price > most ? 1 : 0); return (s.menus || []).map((m, i) => [m, i]).sort((a, b) => at(a[0]) - at(b[0]) || a[1] - b[1]).map(x => x[0]); };
  // 찾는 메뉴 하나. 여럿이면 식권 금액 안의 것부터 본다
  const menuHit = (s, want, most = 12000) => { const L = (s.menus || []).filter(m => !m.side && eats(m.name, want)); return L.find(m => m.price && m.price <= most) || L.find(m => !m.price) || L[0]; };

  const when = (s) => {
    if (s.status === 'no') {
      const lastLog = (s.log && s.log.length > 0) ? s.log[s.log.length - 1] : null;
      if (lastLog && lastLog.date) return md(lastLog.date) + (lastLog.via === '검토' ? ' 확인' : ' 제보');
      return '제보 없음';
    }
    if (s.status === 'check') {
      if (s.mixed) return '제보를 확인하는 중';
      return s.zero ? '제로페이만 확인됨' : '결제 여부를 몰라요';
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

    // 먼저: 한글로 적은 가격. '만이천원', '삼만원', '1만 2천원', '구천원'
    const KO = { 일: 1, 이: 2, 삼: 3, 사: 4, 오: 5, 육: 6, 칠: 7, 팔: 8, 구: 9 }, num = x => KO[x] || Number(x);
    const ko = text.match(/(?:^|[^가-힣0-9])([일이삼사오육칠팔구]|\d+)?만\s*(?:([일이삼사오육칠팔구]|\d+)\s*천)?\s*원/), cheon = text.match(/(?:^|[^가-힣0-9])([이삼사오육칠팔구])천\s*원/);
    if (ko) return (ko[1] ? num(ko[1]) : 1) * 10000 + (ko[2] ? num(ko[2]) * 1000 : 0);
    if (cheon) return num(cheon[1]) * 1000;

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

  const SHORT = { 평냉: '평양냉면', 비냉: '비빔냉면', 김찌: '김치찌개', 된찌: '된장찌개' }; // 줄여 부르는 메뉴
  // 흔히 다르게 적는 음식 이름을 한 가지로 맞춘다. 맥에서 풀려 들어온 글자(ㅉㅜ)도 먼저 한 글자로 합친다
  const SPELL = [
    [/[쭈주쮸][꾸구]미/g, '쭈꾸미'], [/쭈삼/g, '쭈꾸미'], [/낚지/g, '낙지'], [/순댓국/g, '순대국'], [/만둣국/g, '만두국'], [/(김치|된장|부대|순두부|두부|고추장|동태|참치|비지)\s?찌게/g, '$1찌개'], [/육계장/g, '육개장'],
    [/돈\s?(?:까쓰|카츠|가츠|까츠|가스|까스)/g, '돈까스'], [/자장면/g, '짜장면'], [/(^|[^간가-힣])짜장(?!면|밥|범벅|라면)/g, '$1짜장면'], [/떡\s?(?:볶기|뽁이|뽁기|복이|볶이)/g, '떡볶이'], [/물냉(?!면)/g, '물냉면'], [/칼국시/g, '칼국수'], [/뚝불(?!고기)/g, '뚝배기불고기'],
    [/콜드\s?브루/g, '콜드 브루'], [/스시/g, '초밥'], [/크로와상/g, '크루아상'], [/(^|[^가-힣]|인도|치킨|비프)커리(?!큘럼|어)/g, '$1카레'],
  ];
  const tidy = t => SPELL.reduce((r, [rx, to]) => r.replace(rx, to), String(t || '').normalize('NFC'));
  const longMenu = t => tidy(t).replace(/평냉|비냉|김찌|된찌/g, x => SHORT[x]);
  const nameRx = n => { const l = [...n.replace(/\s/g, '')].map(c => c.replace(/[.*+?^${}()|[\]\\]/, '\\$&')); return new RegExp(l.join(l.length > 3 ? '\\s*' : ''), 'i'); };
  const readMenu = (text, store) => {
    if (!text) return '';
    const cleaned = longMenu(text);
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
  const DIST = /(\d+(?:\.\d+)?)\s*(km|킬로|키로|m|미터)/i, WALK = /(?:걸어서|도보)\s*(\d+)\s*분|(\d+)\s*분\s*(?:거리|컷|(?:안|이내)(?!(?:에서|에|으로)?\s*(?:먹|나오|끝))(?:에서|에|으로)?)/;
  // 먼저 보는 낱말. '삼각김밥'을 분식으로, '감자튀김'을 튀김으로 읽지 않게 아래 목록보다 앞에 둔다
  const CAT_FIRST = [
    [/삼각\s*김밥|컵\s*라면|컵밥|간편식/, '편의점'], [/패스트\s*푸드|감자\s*튀김|감튀/, '패스트푸드'], [/중국\s*집|중국\s*(요리|음식)|중화/, '중식'], [/(?:^|[^매평휴생요과통제내일종])일식|일본\s*(요리|음식|식|집밥)|(?:^|\s)회(?=\s|$|를|가|집)|횟집|사시미/, '일식'], [/(?:^|[^보영동한])양식/, '양식'], // '생일식사'와 '보양식'은 그 뜻이 아니다
    [/베이커리|제과점|도[너넛]|베이글|크루아상|스콘/, '베이커리'], [/달다구리|디저트|후식|케[이익]크?|달달|달콤|단\s*(거|것|게)(?!\S*\s*말)|당\s*(떨어|땡|충전)|빙수|스무디|에이드|주스|쥬스|버블티|마카롱|와플|크로플|쿠키|아이스크림|요거트|마실\s*(거|것|데|곳)|마시고\s*싶|마시러/, '카페'], [/튀김|순대(?!\s*국)|떡튀순|주먹밥/, '분식'],
  ];
  const CAT_MAP = {
    '한식': '한식', '밥집': '한식', '백반': '한식', '집밥': '한식',
    '분식': '분식', '김밥': '분식',
    '중식': '중식', '짬뽕': '중식', '짜장': '중식',
    '햄버거': '패스트푸드', '버거': '패스트푸드',
    '빵': '베이커리',
    '편의점': '편의점', '도시락': '편의점',
    '카페': '카페', '까페': '카페', '커피': '카페', '음료': '카페', '아아': '카페', '뜨아': '카페',
  };
  const WORD_MAP = {
    '국물': '국물', '뜨끈': '국물', '따뜻': '국물', '뜨뜻': '국물', '뜨신': '국물', '따끈': '국물', '전골': '국물',
    '국밥': '국물', '탕': '국물', '찌개': '국물', '해장': '국물', '몸보신': '국물', '보양식': '국물', '뜨거운': '국물', '속 풀': '국물', '속풀': '국물', '숙취': '국물', '술 마신': '국물',
    '매콤': '매콤', '매운': '매콤', '얼큰': '매콤', '칼칼': '매콤', '매워': '매콤', '맵게': '매콤', '화끈': '매콤', '얼얼': '매콤',
    '빨리': '빨리', '빠른': '빨리', '금방': '빨리', '급해': '빨리', '바로 나오': '빨리', '시간 없': '빨리', '시간이 없': '빨리', '얼른': '빨리', '후딱': '빨리', '분 안에 먹': '빨리',
  };

  // 빼 달라고 한 말: '매운 거 말고', '매운 국물 말고', '편의점은 싫고', '국물 없는 걸로', '안 매운', '맵지 않은'
  const THING = '([가-힣A-Za-z0-9]+(?:\\s*(?:거|건|것|음식|곳|데|메뉴|집))?)\\s*(?:은|는|을|를|이|가)?\\s*';
  const AWAY = new RegExp('((?:[가-힣A-Za-z0-9]+(?:이랑|랑|하고|과|와)\\s+)*(?:(?:매운|매콤한|얼큰한|칼칼한)\\s+)?)' + THING + '(?:말고|말구|빼고|빼줘|제외하고|제외|싫\\S*|없는|없이|못\\s*먹\\S*|안\\s*먹(?:어요|는|고|습|음)\\S*|알[레러][르]?[기지]\\S*|질[려렸]\\S*|물[려렸]\\S*|지[겨긋]\\S*|안\\s*(?:들어[가간갈]\\S*|든|넣\\S*)|(?:한\\s*\\S{1,3}도|하나도|전혀|아예|조금도)\\s*(?:안|없)\\S*(?:\\s*(?:든|들어\\S*|넣\\S*))?|(?:이제|오늘은|오늘)?\\s*(?:그만\\S*|됐(?:고|어|다|습|으)\\S*|패스\\S*|사양\\S*|질리도록)|(?:어제|그제|그저께|아까|방금|아침에|맨날|매일)\\S*\\s+먹(?:었|어서|은|는)\\S*|먹으면\\s*(?:배|속|탈|안)\\S*(?:\\s*(?:아프|아파|아픈|쓰리|쓰려|나|돼|되)\\S*)?)|(?:안|덜)\\s*((?:매운|매콤|맵)[가-힣]*)|(맵|매콤하)지\\s*(?:않|안)[가-힣]*', 'g');
  const HAD = new RegExp('(?:어제|엊그제|그제|그저께|아까|방금|아침에|맨날|매일|계속)\\S*\\s+(?:점심에?\\s+|저녁에?\\s+)?' + THING.replace('이|가)', '이|가|만|도)') + '(?:먹(?:었|어서|은)|마(?:셨|셔서|신))\\S*', 'g'); // '어제 순대국 먹었는데'는 오늘은 다른 것을 찾는 말
  const splitAway = text => {
    const off = [], want = tidy(text).replace(HAD, (m, a) => { off.push(a); return ' '; }).replace(AWAY, (m, more, a, b, c) => { if (/시간|상관|부담|(?:^|\s)돈\s*없/.test(m)) return m; off.push(...(more || '').split(/(?:이랑|랑|하고|과|와)?\s+/).filter(Boolean), a || '매콤'); return ' '; }); // '시간 없는데'는 빨리 먹고 싶다는 말이고, '상관없는데'와 '부담 없는'은 빼 달라는 말이 아니다
    return { off, want };
  };
  // 운영 화면에서 확인해 배운 말(words)과 아는 가게 이름(names). 새 상태를 받을 때마다 넣는다
  // 배운 말의 뜻은 'cat:카페', 'word:국물', 'menu:돈까스', 'pay:no', 'skip'(찾는 데 쓰지 않는 말)으로 적는다
  const bare = t => String(t || '').replace(/[^0-9a-z가-힣]/gi, '').toLowerCase();
  let BOOK = { words: [], names: [], plain: bare };
  const long = f => (a, b) => f(b).length - f(a).length;
  const know = ({ words = [], names = [], plain = bare }) => { BOOK = { words: [...words].sort(long(x => x.word)), names: [...new Set(names)].sort(long(x => x)), plain }; };
  const taught = raw => BOOK.words.filter(x => !/^store:/.test(x.means)).reduce((r, x) => nameRx(x.word).test(r.text) ? { text: r.text.replace(nameRx(x.word), ' '), got: [...r.got, x.means] } : r, { text: tidy(raw), got: [] });
  const nameIn = t => BOOK.names.find(n => BOOK.plain(t).includes(n)); // '롯데리아 말고'의 롯데리아
  const named = (s, n) => BOOK.names.includes(n) && [s.name, ...(s.alias || [])].some(a => BOOK.plain(a).includes(n));

  const toCondition = (text) => {
    const { off, want } = splitAway(text), not = [];
    for (const x of off) { const no = scan(x), name = nameIn(x); const got = [...no.words, no.cat, no.menu].filter(Boolean); not.push(...(name ? [name] : got.length ? got : (x.match(/^[밥떡빵]$/) || []))); }
    return { ...scan(want), not: [...new Set(not.filter(Boolean))] };
  };

  // 아직 파는 가게를 모르지만 자주 찾는 메뉴. 추천 질문에서만 읽고, 비슷한 다른 음식을 대신 고르지 않는다
  const MORE = /치맥|마라샹궈|마라탕|탕수육|피자(?!\s*빵)|파스타|스파게티|스테이크|리[조소]또|치킨(?!\s*버거)|닭강정|닭갈비|찜닭|닭발|삼겹살|갈비찜|족발|보쌈|곱창|막창|샤브샤브|쌀국수|라멘|마제소바|소바|텐동|규동|회덮밥|연어덮밥|오므라이스|카레|만두|돈가스|추어탕|매운탕|알탕|타코(?!야끼)|부리또|케밥|포케|생선구이|고등어|갈치조림|코다리|김치찜|아[구귀]찜|해물찜|닭볶음탕|닭도리탕|닭한마리|닭갈비|백숙|오리고기|장어|육회|수육|쌈밥|보리밥|솥밥|한정식|뷔페|청국장|동태탕|내장탕|콩국수|쫄면|라볶이|밀면|막국수|메밀|[모메]밀국수|모밀|잔치국수|가츠동|돈부리|타코야끼|양꼬치|훠궈|팟타이|똠얌꿍|브런치|오믈렛|토스트|핫도그|오징어|뚝배기불고기|뚝배기|두부김치|두루치기|목살|연어|물회|참치|필라프|카르보나라|까르보나라|(?:전복|호박|야채|팥|소고기|쇠고기|잣|녹두)죽|탕후루|대창|조개구이|월남쌈|똠[얌양]꿍|분짜|나시고랭|감바스|뇨끼|파히타|호떡|붕어빵|랍스터|대게|북경오리|카푸치노|마[끼키]아또/;
  // 여러 음식을 묶어 부르는 말. 글자가 같은 메뉴가 아니라 그 묶음에 드는 메뉴와 가게를 찾는다. 질문에서 읽는 말, 메뉴나 가게 이름에서 찾는 말, 빼 달라고 할 때 더 빼는 말 순서다
  const KINDS = [
    ['갈비', /갈비(?!탕|찜|만두)|갈빗집/, /^(?!.*닭갈비).*갈비(?!탕)/],
    ['고기', /한우(?!물)|(?:^|[^물])고기(?!\s?(?:국|탕|죽)|[가-힣]*[죽밥면탕국찜])|고깃집/, /^(?!리아|.*(?:버거|도시락|토스트|죽$)).*(?:고기|고깃|삼겹|갈비(?!탕)|제육|숯불|정육|한우(?!물|국밥)|수육|보쌈|족발|목살|스테이크)/, /순대|곰탕|육개장|해장국|설렁탕|감자탕|돈[까가]스|카츠|버거|불고기|닭|치킨|함박|쇠고기|도시락/],
    ['해물', /해물|해산물/, /^(?!리아).*(?:해물|해산물|[쭈주]꾸미|낙지|오징어|문어|조개|꽃게|아[구귀]찜|동태|수산|회덮밥|횟집|회집)/, /새우|짬뽕|초밥|생선|알탕|매운탕/],
    ['생선', /(?:^|[^가-힣])생선(?!\s?[까가커])/, /생선|고등어|갈치|삼치|동태|명태|코다리|매운탕|연어|초밥|회덮밥|횟집|회집/],
    ['밀가루', /밀가루|글루텐/, /밀가루/, /국수|면(?!옥)|우동|라면|짬뽕|짜장|파스타|스파게티|수제비|만두|빵|버거|토스트|샌드|피자|돈[까가]스|카츠|튀김|도[너넛]|와플|케[이익]크|쿠키/],
    ['전', /(?:파|김치|감자|부추|해물|녹두|육|모둠)전(?![가-힣])|빈대떡|부침개|^\s*전(?=\s*(?:추천|맛집|집|먹고\s*싶|$))/, /(?:파|김치|감자|부추|해물|녹두|육|모둠)전(?![가-힣])|빈대떡|부침/],
    ['맥주', /맥주|술집|호프집|소주|막걸리|안주/, /^(?!.*커피).*(?:맥주|호프|비어|포차|주점)/],
    ['샐러드', /다이어트|채식|비건/, /샐러드|포케/],
    ['가벼운 음식', /가볍게|가벼운\s*(?:거|것|걸|게|음식|메뉴|요리|점심|저녁|식사|한\s*끼)/, /샐러드|포케|샌드위치|토스트|김밥|죽(?![가-힣])/],
    ['부드러운 음식', /부드러운\s*(?:거|것|걸|게|음식|메뉴)|안\s*씹어도/, /죽(?![가-힣])|순두부(?!.*정식)|계란찜|[수스]프(?![가-힣])/],
    ['시원한 음식', /살얼음|(?:시원한|차가운)\s*(?:거|것|걸|게|음식|메뉴|요리|점심|면)/, /^(?!.*마제).*(?:냉면|막국수|밀면|콩국수|소바|메밀|[모메]밀|물회)/],
  ];
  const kindOf = n => KINDS.find(x => x[0] === n), eats = (name, n, off) => { const k = kindOf(n), t = String(name).replace(/\s/g, ''); return k ? k[2].test(t) || Boolean(off && k[3] && k[3].test(t)) : tidy(name).replace(/\s/g, '') === n || tidy(name).replace(/수육(?=개장)|짬뽕(?=라면|순두부)/g, '').includes(n); }; // 메뉴나 가게 이름이 찾는 음식에 드는지
  const EITHER = /(?:이?나|거나|또는|아니면|혹은)\s/; // '피자나 햄버거'처럼 하나만 맞아도 되는 말
  const moreMenu = text => (((text || '').match(MORE) || [''])[0]).replace('돈가스', '돈까스').replace('치맥', '치킨');

  const SOLO = /(?:^|\s)(죽|면)(?!이(?:는|네|다)|을\s*(?:것|거|만|지|뻔|맛))(?=\s|$|이|을|은|는|집|류|요리|종류|파)/;
  const SICK = /속이?\s*(?:안\s*좋|쓰리|쓰려|쓰린|더부룩|불편)\S*|소화\S*\s*(?:안|잘)\S*|배탈\S*/; // 속이 불편하면 죽을 찾는다

  const scan = (raw) => {
    if (!raw) return { dist: undefined, budget: undefined, cat: undefined, menu: undefined, words: [] };
    const result = { dist: undefined, budget: undefined, cat: undefined, menu: undefined, words: [] };
    let { text, got } = taught(raw);
    text = text.replace(/사탕|설탕|목욕탕|허탕/g, ' ').replace(/가정식/g, '집밥').replace(SICK, ' 죽 '); // '설탕'의 '탕'은 국물이 아니다

    // dist: 적은 숫자를 그대로 쓴다. 걸어서 몇 분은 거리로 바꾼다
    const far = text.match(DIST), walk = text.match(WALK);
    if (far) result.dist = Math.round(Number(far[1]) * (/^(m|미터)$/i.test(far[2]) ? 1 : 1000));
    else if (walk) result.dist = Math.floor(Number(walk[1] || walk[2]) * 66.7 / 1.4);
    const near = /가까운|가까이|근처|바로 앞|코앞/i.test(text);
    if (!result.dist && near) result.dist = 300;
    if (near) result.near = true; // 가까운 순서를 지킨다
    if (/식당|맛집|한\s*끼|끼니|식사/.test(text)) result.meal = true; // 카페와 편의점은 빼고 밥집에서 고른다
    if (/메뉴|[점저아]메추/.test(text)) result.dish = true; // 가게보다 메뉴를 골라 달라는 말
    if (/가성비|저렴|(^|\s)돈(이|도)?\s*없|(^|\s)싼\s|싸고|값싼|안\s*비싼|비싸지\s*(?:않|안)|부담\s*없/.test(text)) result.cheap = true; // 가격이 낮은 곳부터 본다

    if (/꽉|채워서?\s*(?:쓰|쓸)|딱\s*맞[춰추]\S*\s*(?:쓰|쓸)/.test(text) && !/배|속이|막/.test(text)) result.full = true; // 식권 금액을 남기지 않게 값이 가까운 곳부터 본다
    if (/제로\s?페이(?!\s*(?:는|은|도)?\s*(?:안|못))/.test(text)) result.zero = true; // 제로페이만 확인된 곳을 따로 보여 준다

    // budget: 거리 단어 제거 후 readPrice
    let budgetText = text.replace(new RegExp(DIST.source, 'gi'), '').replace(WALK, '');
    budgetText = budgetText.replace(/가까운|근처|바로 앞/g, '');
    const bp = readPrice(budgetText);
    if (bp != null && /[천0]\s*원?\s*대(?![가-힣])|천\s*원?\s*대로/.test(text) && bp < 10000) result.budget = bp - bp % 1000 + 999; // '7천원대'는 7,999원까지
    else if (bp != null) {
      // '만원 이하' → 10000 (이하이므로 상한)
      if (/이하|밑|미만|~원/i.test(text) && bp >= 1000) result.budget = bp;
      else if (bp >= 1000) result.budget = bp;
    }

    // cat: 먼저 menu(도시락·김밥 제외)를 읽고, menu에서 찾지 못한 cat 키워드 찾기
    const first = CAT_FIRST.find(([rx]) => rx.test(text));
    const menuName = readMenu(first ? text.replace(first[0], ' ') : text, null);
    const menuAsCat = (menuName === '도시락' || menuName === '김밥') ? menuName : null;

    // cat 키워드 찾기 (menu로 읽은 단어는 cat에서 제외)
    const menuWords = (menuName && menuName !== '도시락' && menuName !== '김밥') ? [menuName] : [];
    const excludeFromCat = new Set(menuWords);

    // text에서 cat 키워드 찾기
    if (first) result.cat = first[1];
    for (const [k, v] of Object.entries(CAT_MAP)) {
      if (first) break;
      if ([...excludeFromCat].some(m => m.includes(k))) continue;
      const escaped = k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      if (new RegExp(escaped, 'i').test(text)) {
        if (result.cat == null) result.cat = v;
        break;
      }
    }
    // menu가 도시락/김밥이면 cat으로
    if (menuAsCat === '도시락') result.cat = '편의점';
    else if (menuAsCat === '김밥' && !first) result.cat = '분식';

    // menu: readMenu (도시락·김밥은 cat으로만 보내고 menu에서는 제외)
    if (menuName && menuName !== '도시락' && menuName !== '김밥') {
      result.menu = menuName;
    }

    // 한 글자 음식은 따로 떨어져 있을 때만 읽는다. '배고파 죽겠다'의 '죽'은 음식이 아니다
    const solo = !result.menu && text.match(SOLO);
    if (solo) { result.menu = solo[1]; text = text.replace(SOLO, ' '); }

    // 자주 찾는 다른 메뉴. '마라탕'의 '탕'을 국물 요리로 읽지 않게 이름을 지우고 특징을 찾는다
    const more = moreMenu(text);
    if (more && !(EITHER.test(text) && (result.cat || result.menu))) {
      result.menu = more;
      text = text.replace(MORE, ' ');
    }

    // 묶어 부르는 말. '시원한 거 마실래'는 카페를, '고기 많은 국밥'은 국물을 찾는 말이라 그대로 둔다
    const group = !result.menu && !/해장|숙취/.test(text) && KINDS.find(([n, rx]) => rx.test(text) && !(result.cat && /음식|샐러드/.test(n)) && !(n === '고기' && /국밥|찌개|국물|탕(?!수)/.test(text)));
    if (group) {
      result.menu = group[0];
      if (group[0] === '맥주' && result.cat === '카페') result.cat = undefined; // '맥주 마시고 싶어'는 카페가 아니다
      text = text.replace(group[1], ' ');
    }

    // words. 메뉴로 읽은 '김치찌개'의 '찌개'를 특징으로 한 번 더 읽지 않는다
    if (menuName && result.menu === menuName) text = text.replace(nameRx(menuName), ' ');
    if (result.cat === '카페' || result.cat === '베이커리' || /커피|라떼|아메리카노/.test(result.menu || '')) text = text.replace(/뜨끈|따뜻|따듯|뜨뜻|뜨신|따끈|뜨거운/g, ' '); // '따뜻한 커피'는 국물이 아니다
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
    if (!result.cat && !result.menu && !foundWords.length && /간단|후다닥|빠르|급하|급히|서둘/.test(text)) result.words = ['빨리'];
    for (const [k, v] of got.map(m => m.split(':'))) {
      if (k === 'cat') result.cat = v;
      else if (k === 'menu') result.menu = v;
      else if (k === 'word' && !result.words.includes(v)) result.words.push(v);
    }
    return result;
  };

  // ── 5) recommend(stores, origin, cond, { seed, page, only }) ──────
  // 빼 달라고 한 것과 찾는 종류, 메뉴, 특징에 맞는 가게인지
  const fits = (s, q) => {
    const tags = s.tags || [], menus = (s.menus || []).filter(m => !m.side), has = (n, off) => menus.some(m => eats(m.name, n, off)) || Boolean(s.main && eats(s.main, n, off));
    if (q.not.some(n => s.cat === n || tags.includes(n) || has(n, true) || named(s, n))) return false;
    if (q.meal && !q.cat && !q.menu && groupOf(s) > 1) return false;
    return (!q.cat || s.cat === q.cat) && (!q.menu || has(q.menu)) && q.words.every(w => tags.includes(w));
  };
  // 식당 → 패스트푸드 → 편의점과 베이커리 → 카페 묶음
  const groupOf = s => ['한식', '분식', '중식', '일식', '양식'].includes(s.cat) ? 0 : s.cat === '패스트푸드' ? 1 : s.cat === '베이커리' || s.cat === '편의점' ? 2 : s.cat === '카페' ? 3 : 4;
  const FLAGS = ['near', 'meal', 'cheap', 'dish', 'zero', 'full', 'various']; // 가까운 곳, 밥집만, 싼 곳부터, 메뉴로 고르기, 제로페이를 물음, 식권 금액에 가까운 곳부터, 메뉴가 여러 가지인 곳부터. 첫 글자가 서로 달라야 한다(런치봇의 단추)
  // 식권 금액 안에서 가장 비싼 메뉴와, 메뉴판에 적힌 것의 수
  const topMenu = (s, most = 12000) => (s.menus || []).filter(m => !m.side && m.price && m.price <= most).sort((a, b) => b.price - a.price)[0], worth = (s, most) => (topMenu(s, most) || { price: priceOf(s) ?? 0 }).price, kinds = s => (s.menus || []).filter(m => !m.side).length;
  // 종류도 메뉴도 특징도 말하지 않은 넓은 질문. 늘 같은 세 곳만 나오지 않게 순서를 섞는다
  const broad = c => !c.cat && !c.menu && !(c.words || []).length && !c.near && !c.cheap && !c.full && !c.various;
  const mix = (seed, id) => [...String(id)].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 2654435761) >>> 0, seed >>> 0);
  // seed가 있으면 같은 묶음 안에서 순서를 섞고, page는 몇 번째 세 곳인지, only는 더 거르는 조건. 끝까지 보여 줬으면 처음으로 돌아간다
  const recommend = (stores, origin, cond, { seed = 0, page = 0, only = () => true } = {}) => {
    // q 구성
    const q = { dist: 500, budget: 12000, cat: null, menu: null, words: [], not: cond.not || [] };
    if (cond.dist != null) q.dist = cond.dist;
    if (cond.budget != null) q.budget = cond.budget;
    if (cond.cat) q.cat = cond.cat;
    if (cond.menu) q.menu = cond.menu;
    if (cond.words && cond.words.length > 0) q.words = cond.words;
    for (const k of FLAGS) if (cond[k]) q[k] = true;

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
        const menuItem = menuHit(s, q.menu, q.budget);
        const p = menuItem ? menuItem.price : null;
        if (p == null) return true; // 모르면 통과
        return p <= q.budget;
      }
      const price = priceOf(s);
      if (price == null) return true;
      return price <= q.budget;
    });
    steps.push({ k: won(q.budget) + ' 넘는 곳 제외', n: withinBudget.length });

    const filtered = withinBudget.filter(s => fits(s, q) && only(s));
    steps.push({ k: (q.words.length > 0 ? q.words.join('·') : (q.cat ? q.cat : (q.menu ? q.menu : q.dish ? '메뉴를 아는 곳' : q.meal ? '밥 먹을 곳' : ''))), n: filtered.length });

    steps = steps.filter(s => s.k); // 빈 key 제거 — steps는 let이므로 재할당 가능

    const statusOrder = { ok: 0, one: 1 }, order = seed ? new Map(filtered.map(s => [s, mix(seed, s.id)])) : null;
    const known = s => (order && q.budget < 12000 && priceOf(s) == null ? 1 : 0); // 식권 금액보다 낮게 적었으면 가격을 아는 곳부터 보여 준다
    const sorted = [...filtered].sort((a, b) =>
      known(a) - known(b) || (q.cat ? 0 : groupOf(a) - groupOf(b)) || (order ? order.get(a) - order.get(b) : 0) ||
      (q.cheap ? (priceOf(a) ?? 1e9) - (priceOf(b) ?? 1e9) : 0) || (q.full ? worth(b, q.budget) - worth(a, q.budget) : 0) || (q.various ? kinds(b) - kinds(a) : 0) || statusOrder[a.status] - statusOrder[b.status] || meters(a, origin) - meters(b, origin));

    const pages = Math.max(1, Math.ceil(sorted.length / 3)), at = page % pages;
    const top = sorted.slice(at * 3, at * 3 + 3).map(s => {
      const d = meters(s, origin);
      const whyParts = [];

      if (q.menu) {
        // 메뉴 이름에 q.menu가 포함돼 있으면 그 메뉴 이름으로 표시
        const menuItem = menuHit(s, q.menu, q.budget);
        if (menuItem) {
          const last = menuItem.name.charCodeAt(menuItem.name.length - 1) - 44032;
          whyParts.push('메뉴에 ' + menuItem.name + (last >= 0 && last < 11172 && last % 28 ? '이' : '가') + ' 있어요');
        }
      }
      if (q.cat) whyParts.push({ 패스트푸드: '햄버거 같은 패스트푸드', 카페: '커피를 파는 카페', 베이커리: '빵을 파는 베이커리' }[q.cat] || q.cat);
      if (q.various && kinds(s) > 1) whyParts.push('메뉴 ' + kinds(s) + '가지');
      if (q.not.length) whyParts.push(q.not.join('·') + ' 뺌');
      if (q.words.includes('국물')) {
        whyParts.push('국물 메뉴(' + s.main + ')');
      }
      if (q.words.includes('빨리')) {
        whyParts.push('빨리 나온다는 제보');
      }
      if (q.words.includes('매콤')) {
        const spicyMenu = menuHit(s, q.menu, q.budget) || null;
        whyParts.push('매콤한 메뉴(' + (spicyMenu ? spicyMenu.name : s.main) + ')');
      }
      // 가격 조각
      if (q.full && !q.menu && topMenu(s, q.budget)) whyParts.push(topMenu(s, q.budget).name + ' ' + won(topMenu(s, q.budget).price));
      else if (q.menu) {
        const menuItem = menuHit(s, q.menu, q.budget);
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
    if (q.not.length > 0) lastStepKey.push(q.not.join('·') + ' 빼고');
    if (lastStepKey.length > 0) {
      steps[steps.length - 1] = { k: lastStepKey.join('·'), n: filtered.length };
    }

    return { q, top, total, steps, left, seed, page: at, pages };
  };

  // 결제 결과 읽기: 홀이나 자리 이야기는 빼고, 폐업은 결제 안 됨, 단말기 고장이나 교체는 확인 필요로 본다
  const PAID = /됐|되었|됩니다|돼요|돼서|되네|되던|되더|되고|되는데|되지만|되긴|된대|된다|잘\s*돼|결제\s*(완료|했|함)|가능|성공|(^|\s|결제)됨|긁혔|결제\s*먹혔|결제해\s*(줬|주셨|주심)|(이제|지금은|요즘은)\s*받(아요|는대|네|습니다)|(비플\S*|식권)\s*(으로|로)\s*(\S+\s*)?((계산|결제)(?!\s*(하려|할|하러|되는지))|냈|샀|먹었|먹음|긁|찍었|해결|때웠|때움)|(비플\S*|식권)\s*(긁었|긁음|썼|찍었|사용했)|(카드|현금|계좌이체)\s*로\s*(냈|샀|먹었|긁었|계산했)|(비플\S*|식권)\s*(을|를|도)?\s*받(기\s*시작|는대|는다|아요|네|더|습니다|으신)/g;
  const FAIL = /빠꾸|[퇴뺀]짜|안\s*(돼|되|됩|됨|된|됐|될|받|먹혀|먹혔|먹히|먹힘|긁)|되(지|질)\s*않|(비플\S*|식권)\s*안\s*(하신|한대|한다|해요|하더|하네|합니다|하는)|(비플\S*|식권)\s*(을|를|은|는)?\s*(뺐|뺀대|없앴|없앤|끊었|중단|해지)|(카드|현금|계좌이체|상품권|[가-힣]{2,3}페이)만\s*(돼|되|된|됨|받)|불가|못\s*(했|써|썼|쓰|하|씀|냈|내|긁)|거절(?!\s*할\s*수)|거부(?!할)|실패(?!\s*(?:없|한\s*적))|튕|(결제|카드)\s*[가는]?\s*막|취소\s*(됐|되었|돼|됨|당했)/g;
  const ASKING = /(^|\s)아마\S*\s|(되|안\s*될|될)지?\s*않(을까|나요|을지)|(됐|되었|되|돼)으?면\s*(좋|해|했)|(되|된|될|돼|됐|가능한|가능할)\s*(나요|까요?|가요|는지|런지)|(가능한|가능할|될)지|(되|될)려나|(돼|되|됩|된|됨|됐|됬|가능)[가-힣]{0,3}\s*\?|(사실|진짜|정말)\s*(인가요|이에요|예요|인지)|맞(나요|는지)/; // 바람과 질문은 결과가 아니다
  const FLIP = /줄\s*알(았는데|고)|다더니|다고\s*(하|했)더니|다던데|다길래|(물어|여쭤)\s*(봤는데|봤더니|보니까?)/; // 앞은 기대나 소문이나 질문, 뒤가 실제 결과
  const SHAKY = /단말기|포스기|먹통|교체\s*중|오늘만|일시|고장|점검|휴가|휴무|마감/; // 잠깐 안 되는 것
  const PAYS = /비플|식권|카드|현금|계좌|상품권|제로페이|서울페이|카카오페이|네이버페이|삼성페이|애플페이|페이코|토스(?!트)/g;
  const byOther = t => { const m = t.replace(/(비플\S*|식권)\s*카드/g, '비플').match(PAYS); return !!m && !/비플|식권/.test(m[m.length - 1]); }; // 카드나 제로페이 이야기
  const MACHINE = /키오스크|테이블\s*오더|태블릿|바코드|QR|큐알|앱/i; // 기계에서만 안 된 것은 가게가 안 된다는 뜻이 아니다
  // 됐다는 말과 안 됐다는 말을 나온 차례대로 찾는다. t는 앞의 말 다음부터 그 말까지, next는 그 말 다음부터 다음 말까지의 글. '가야 돼요'의 '돼요'는 결과가 아니다
  const outcomes = text => {
    const L = [], blank = text.replace(/(해|가|내|줘|와|써|어|아|봐)야\s*(돼|되|됩|된)[가-힣]*/g, m => ' '.repeat(m.length)).replace(/(예약|주문)\S*\s*취소\S*|안\s*[되돼]면|안\s*(되|돼|된|받)\S*\s*(건|것은|거는|게|것도)\s*아[니닌]\S*/g, m => ' '.repeat(m.length)).replace(FAIL, (m, ...a) => { L.push({ r: 'no', at: a.find(x => typeof x === 'number'), len: m.length }); return ' '.repeat(m.length); });
    for (const m of blank.matchAll(PAID)) L.push({ r: 'ok', at: m.index, len: m[0].length });
    L.sort((a, b) => a.at - b.at);
    return L.map((x, i) => ({ ...x, t: text.slice(i ? L[i - 1].at + L[i - 1].len : 0, x.at + x.len), next: text.slice(x.at + x.len, L[i + 1] ? L[i + 1].at : undefined) }));
  };
  // 될 때도 있고 안 될 때도 있는 곳은 정하지 않는다
  const SPOTTY = /[됐되돼]\S*다가\s*(또\s*)?(안\s*|못\s*)?\S{1,3}다가|어떤\s*날|그때그때|때마다|왔다\s*갔다|복불복|될\s*때도|요일.{1,14}요일/;
  const NEXTDOOR = /옆\s*(집|가게|건물|매장|식당)|다른\s*(집|가게|지점|매장|식당|데|곳)|본점|건너편|맞은편/; // 다른 가게 이야기
  const SELF = /(^|\s)(저는|저도|제가|나는|나도|내가|난)\s/, HEARD = /친구|동기|손님|언니|오빠|누나|누구는|(다른|어떤|옆|앞)\s*(분|사람)|(분|사람)(도|이|은)?\s*있|사람들[은이]|(글|제보|말|얘기|후기|소문)(이|을|도|은|는)?\s*(있|봤|보고|듣|들)|다고\s*(뜨|나오|써|적혀)/; // 내가 겪은 일과 남에게 들은 일
  const PAST = /어제|저번|지난|예전|전에|원래|처음|아까|그때/, NOW = /오늘|지금|이제|방금|이번|요즘/, past = t => PAST.test(t.replace(/(기|주문|결제|계산|식사)\s*전에/g, ' '));
  const TURN = /다시\s*(하니|하면|하고|해|했|찍|긁|결제|시도|가니|가서|갔)|재시도|한\s*번\s*더|실제로|알고\s*보니|막상|결국|(^|다)고\s*(해서|했는데|하는데|하셨는데|들었는데|하길래|뜨는데|나오는데|(써|적혀)\s*있는데)|(글|제보|말|얘기|후기|소문)\S*\s*(보고|봤는데|듣고|들었는데|있는데|있던데)|취소\s*(됐|되었|돼|됨|당했)/; // 이 말이 나온 뒤가 실제 결과다
  const topic = x => (x.t.match(/\S*[가-힣](은|는|만)\s/g) || []).pop() || ''; // '케이크는 안 되고'의 '케이크는'
  const WHERE = { no: /(점|매장|가게|여기|이곳|집|식당)(에서)?(은|는|만)\s$/, ok: /(점|거기|저기|집)(에서)?(은|는|만)\s$/ }, WHO = /(사장|직원|알바|친구|사람|손님|^분)\S*(은|는|만)\s$/, TIMES = /(번|째|날|때|요일|\d일|^일|(^|지난)[주달])(은|는|만)\s$/;
  // 결제가 아닌 것이 되고 안 되는 이야기. '주차는 안 돼요'는 결제 결과가 아니다
  const ASIDE = /주차|기대|가격|말이|포장|배달|예약|웨이팅|대기|줄\s*서|단체|혼밥|합석|동반|입장|자리|좌석|화장실|와이파이|인터넷|콘센트|충전기|리필|곱빼기|사이즈|변경|조절|추가|할인|쿠폰|적립|영수증|환불|전화|통화|주문|촬영|반입|영업|오픈|리모델링|공사|마감|품절|매진|소진|이해|소화|환기|난방|냉방|에어컨|청소|정리|서비스|(먹|앉|찾|가)는\s*데/;
  const CLOSED = /폐업|없어졌|이사\s*(가|갔|간)|문\s*(을\s*)?닫|간판/;
  const PAYWORD = /결제|계산|비플|식권|긁|승인/, aside = x => { const near = x.t.slice(0, -x.len).trim().split(/\s+/).slice(-2).join(' '); return ASIDE.test(near) && !PAYWORD.test(near); }; // 결과 바로 앞 두 낱말만 본다
  // 결제 결과를 말할 때 함께 쓰는 흔한 말. 이 말들을 지우고도 남는 낱말이 있으면 무엇이 됐다는 말인지 규칙은 모른다
  const USUAL = /^(오늘|어제|그제|방금|아까|지금|이제|이젠|요즘|아직|저번|지난|이번|예전|원래|처음|점심|저녁|아침|평일|주말|월|화|수|목|금|토|일|매일|항상|늘|맨날|또|다시|여기|여긴|이곳|거기|저기|근데|그런데|그리고|그래서|하지만|네|넵|예|아|오|와|음|헐|대박|진짜|정말|완전|아주|너무|매우|그냥|바로|금방|쉽게|빠르게|편하게|문제|잘|다|모두|전부|둘|셋|혼자|같이|저|저는|저도|제가|나|나는|나도|내가|우리|친구|동기|언니|오빠|형|누나|사장|직원|알바|점원|분|님|이모|계산대|카운터|키오스크|단말기|포스기?|기계|바코드|큐알|qr|앱|결제|계산|비플\S*|식권|페이|승인|카드|현금|시도|확인|말씀|대답|답|물어\S*|여쭤\S*|하니|했더니|해도|해\S*|하셨\S*|하셔\S*|하시\S*|하네\S*|하더\S*|한다\S*|합니다|했\S*|함|하고|가니\S*|가서|갔\S*|가\S{0,2}|왔\S*|다녀\S*|먹\S*|드셔\S*|냈\S*|써\S*|썼\S*|쓰\S*|사용\S*|찍\S*|받\S*|맛\S*|있\S*|없\S*|번|번째|시|시에|정도|만|도|안|못|걸|거|건|것|수|더라\S*|네요|요|는데|지만|라고\S*|다고\S*|대요|래요|가게|매장|식당|집|지점|점|역시|더|이상|혹시\S*|걱정\S*|말고|ㅇ+|맞[았음고]\S*|\S*세트|드디어|다행히|아쉽\S*|아깝\S*|감사\S*|고마\S*|강추|추천\S*|참고\S*|제보\S*|ㅋ+|ㅎ+|ㅠ+|ㅜ+|친절\S*|든든\S*|좋\S*|여러분|아메리카노|커피|라떼|음료|밥|점|개|잔|명|그릇|인분|원|천원|만원)(은|는|이|가|을|를|도|에|에서|에도|에는|에게|으로|로|만|의|랑|과|와|님|님이|님은|께서|분|분이|분들|까지|부터|마다|요)*$/i;
  const SAYS = new RegExp(`(?:${FAIL.source}|${PAID.source})[가-힣]*`, 'g');
  const spare = (t, menu) => { let x = t.replace(/[0-9,]+\s*(원|천원|만원|번|시|분|월|일|명|개|잔|층)?/g, ' '); if (menu) x = x.replace(nameRx(menu), ' '); x = longMenu(x).replace(new RegExp(MENU_LIST.join('|'), 'g'), ' ').replace(SAYS, ' '); return x.split(/[^0-9a-zㄱ-ㅎㅏ-ㅣ가-힣]+/i).filter(w => w.length > 1 && !USUAL.test(w) && !DISH.test(stem(w))); };
  const MYSIDE = /잔액|한도|충전|배터리|비밀번호|로그인|(제|내)\s*(폰|핸드폰|휴대폰|계정)/; // 내 쪽 문제로 안 된 것은 가게가 안 된다는 뜻이 아니다
  // 섞여 있으면 차례로 좁힌다. 하나로 좁혀지면 확실한 답(clear)이고, 끝까지 섞여 있으면 마지막에 한 말은 짐작일 뿐이다
  const settle = (all, away, mine) => {
    let L = all;
    const mixed = () => new Set(L.map(x => x.r)).size > 1, keep = f => { const n = L.filter(f); if (mixed() && n.length) L = n; };
    keep(x => !byOther(x.t)); // 비플페이 이야기
    keep(x => !away(x.t)); // 이 가게 이야기
    if (L.every(x => SELF.test(x.t) || HEARD.test(x.t + x.next))) keep(x => SELF.test(x.t)); // 남의 말보다 내가 겪은 일
    keep(x => !past(x.t)); keep(x => NOW.test(x.t)); // 지금 이야기
    if (L.some(x => /점심|낮에|평일/.test(x.t))) keep(x => !/저녁|밤에|주말|아침/.test(x.t)); // 점심에 쓰는 식권이다
    keep(x => x.r === 'ok' || !(MACHINE.test(x.t) || MYSIDE.test(x.t) || /카운터|계산대/.test(x.t))); // 한 곳에서만 안 되면 결제되는 가게다
    const turn = L.map(x => TURN.test(x.t)).lastIndexOf(true);
    if (mixed() && turn > 0) L = L.slice(turn);
    if (L.every(x => { const t = topic(x); return t && !WHERE[x.r].test(t) && !WHO.test(t) && !TIMES.test(t) && !(x.r === 'no' && mine(t)); })) keep(x => x.r === 'ok'); // '케이크는 안 되고 빵은 돼요'
    return { last: L[L.length - 1].r, clear: !mixed() };
  };
  // 먹고 남긴 말. 디스코드에 '맛있어요'라고 올라온 곳은 비플페이로 결제하고 먹은 곳이다(2026-12-30 사용자가 정함). 결제 이야기가 함께 있으면 그쪽을 따른다
  const MONEY = /결제|계산|비플|식권|페이|카드|현금|계좌|상품권|토스|긁/;
  const ATE = /맛\s*있|맛(나|난|남|집|도리)|(존|꿀|핵|개)맛|맛[이은도]?\s*(좋|최고|괜찮)|(싹|다|깨끗이)\s*비[웠움]|jmt|먹(었|음|고\s*(왔|옴))|마(셨|심|시고\s*(왔|옴))|강추|추천(해요|합니다|이요|이에요|드려요|드립니다|\s*!|\s*$)|최고(예|에|였|다|네|입|임|\s*!|\s*$)/i;
  const NOTYET = /맛\s*(이\s*)?없|있지\s*않|안\s*맛있|(집|건|게|곳|편)[은이]?\s*아[니닌]|[나까]요|[은는던한]가요|인가|\?|[대래]요|던데|다고|이라고|라고\s*(하|해|들)|(다|이라)(는데|길래|며)|들었|소문|겠|보(여|이네|이는|인다)|[있좋]을|으면|먹으[러려]|려고|예정|내일|이따|나중에|(먹|보)고\s*싶|궁금|추천\s*(좀|부탁|받|해\s*[줘주])|메뉴\s*추천\s*$|찾[아고는]|려나|생겼|많네|먹는\s*법|알려\s*[줘주]|[못안]\s*(먹|마[시셨]|갔|가\s*봤)|그냥\s*(나왔|왔)/;
  const NOTMINE = /배달|사\s*[줘주준]|얻어\s*먹|내\s*돈|작년|예전|옛날|(년|달)\s*전/; // 식권으로 먹었다고 볼 수 없는 때
  // 됐으면 ok, 먹어 보지 않았거나 다른 가게 이야기면 check, 먹었다는 말이 없으면 빈 글자
  const tasted = (text, rest) => {
    // '또 가고 싶어요'는 먹어 본 사람의 말이고, '맛있다고 해서 갔는데 …'는 가 본 뒤의 말만 본다
    const t = text.replace(/또\s*(가|갈|올|오|먹)[^.!?\n]*/, m => (/\?|까/.test(m) ? m : ' 추천해요 ')).replace(/맛나요(?!\s*\?)/g, '맛있어요').split(/(?:갔|가\s*봤|왔|들렀)는데/).pop();
    return !ATE.test(t) ? '' : NOTYET.test(t) || NOTMINE.test(text) || NEXTDOOR.test(text) || rest.length ? 'check' : 'ok';
  };
  // 비플페이 말고 다른 것으로 냈다는 말, 두 번 뒤집은 말. 규칙이 확실히 읽지 못했으면 Solar의 답도 받지 않고 묻는다
  const OTHERPAY = /카드|현금|이체|상품권|(?:네이버|카카오|삼성|애플|서울|제로|토스|페이코)\s*페이|페이코|토스(?!트)|(?:내|제|자기)\s*돈|사비/, TWICE = /안\s*(되|돼|된|받)\S*\s*(건|것은|거는|게|것도)\s*아[니닌]/, GAVEUP = /결국|막(?:혀|혔|힘)|오류|에러|어쩔\s*수\s*없이|할\s*수\s*없이/;
  // sure는 규칙이 확실히 읽었다는 뜻. 확실하지 않으면 정하지 않고(check) 짐작(guess)만 남겨 Solar의 답과 맞춰 본다. mine은 이 가게, rest는 문장에 함께 나온 다른 가게의 이름
  // '나머지는 카드로'처럼 넘는 돈만 다르게 낸 말. 비플페이가 안 됐다는 말이 아니다. '잔액이 모자라서'는 아니다
  const SPLIT = /(?:나머[지진]\S*|모자란\s*(?:건|거|돈|금액|만큼)\S*|부족한\s*(?:건|거|돈|금액|만큼)\S*|차액\S*|초과(?:분|한|된)\S*|넘[는은친]\s*(?:건|거|돈|금액|만큼)\S*|[0-9,일이삼사오육칠팔구천만]+\s*원(?:은|만)(?=\s))(?:\s*[0-9,일이삼사오육칠팔구십천만]+\s*원\S*)?[^.!?\n]{0,8}?(?:카드|현금|이체|페이|내\s*돈|사비|따로)\S*/g;
  // 나눠 냈다는 말이면 결제된 것이다. 나머지를 뺀 말에 안 됐다거나 묻는 말, 다른 페이가 있으면 여기서 정하지 않는다. 얼마를 다르게 냈다고만 했으면 짐작으로 남긴다
  const readSplit = raw => {
    const part = raw.match(SPLIT), text = raw.replace(SPLIT, ' ');
    if (!part || OTHERPAY.test(text) || text.search(FAIL) >= 0 || ASKING.test(raw) || /\?|까\s*$|나요/.test(raw) || !/식권|비플|[되됐된]|긁|찍/.test(text)) return null;
    return /나머|모자|부족|차액|초과|넘/.test(part[0]) ? { result: 'ok', sure: true } : { result: 'check', sure: false, guess: 'ok' };
  };
  // '팔천 원 넘어야 찍어 준대'처럼 얼마부터 된다는 말. 비플페이가 안 된다는 말이 아니므로, 됐다고 확실히 읽은 것이 아니면 Solar가 안 된다고 해도 묻는다
  const FLOOR = /(?:최소|기본)\s*(?:주문|결제|금액)|(?:[0-9,일이삼사오육칠팔구십백천만]+\s*원|[0-9한두세네]+\s*(?:개|그릇|인분|명))\s*(?:은|는|을|를|이|도)?\s*(?:넘어야|넘겨야|넘어가야|넘게|채워야|이상|부터|어치는|미만|이하|밑|아래|(?:안|못)\s*(?:넘(?!겨서|어서|겼|었|긴)|되면|채우))/;
  const readPay = (text, mine = '', rest = []) => {
    const split = readSplit(String(text || '')); if (split) return split;
    const r = readSaid(text, mine, rest); if (FLOOR.test(String(text || '')) && !(r.sure && r.result !== 'no')) return { result: 'check', sure: false, hold: true };
    const t = String(text || '').replace(/(비플\S*|식권)\s*카드/g, '비플');
    if (r.sure || !(OTHERPAY.test(t) || TWICE.test(t))) return r;
    return GAVEUP.test(t) && !TWICE.test(t) && !r.guess ? { ...r, guess: 'no' } : { ...r, hold: true }; // '결국 카드로 냈어요'는 막혔다는 말로 짐작하고 Solar와 맞춰 본다
  };
  const readSaid = (text, mine, rest) => {
    const has = (x, n) => nameRx(n).test(x), here = x => Boolean(mine) && has(x, mine), away = x => NEXTDOOR.test(x) || (rest.some(n => has(x, n)) && !here(x));
    const lesson = taught(text).got.find(m => m.startsWith('pay:')); // 운영 화면에서 확인한 결제 말
    if (lesson) return { result: lesson.slice(4), sure: true };
    const t = String(text || '').replace(/(홀|자리|매장\s*(안|내))(?:(?!결제|카드|비플|식권)[^.!?\n]){0,14}(안\s*(돼|되|됩|됨|된|됐)|불가|못)[^.!?\n]{0,8}/g, ' ');
    const flip = t.match(FLIP), now = flip ? t.slice(flip.index + flip[0].length) : t;
    if (/폐업\s*(했|함|이|하셨|한\s*(거|것|듯)|$)/.test(now) && !ASKING.test(now)) return { result: 'no', sure: true };
    if (/(맛있었|좋았|좋아했|자주\s*갔|단골이었)\S*\s.*문\s*(을\s*)?닫았/.test(now)) return { result: 'no', sure: true }; // 다니던 곳이 문을 닫았다
    if (CLOSED.test(now)) return { result: 'check', sure: false }; // 그날만 쉰 것인지 아주 없어진 것인지 규칙은 모른다
    if (ASKING.test(now) || /결제\s*(는|를|도)?\s*안\s*(하고|했|함)/.test(now)) return { result: 'check', sure: true }; // 묻는 말이거나 결제해 보지 않았다
    if (SPOTTY.test(now)) return { result: 'check', sure: true };
    const every = outcomes(now), all = every.filter(x => !aside(x));
    if (every.length && !all.length) return every.every(x => ASIDE.test(x.t.slice(0, -x.len).trim().split(/\s+/).pop())) ? { result: 'check', sure: true } : { result: 'check', sure: false, guess: every[every.length - 1].r }; // 결제가 아닌 이야기뿐이다
    const L = all.filter(x => x.r === 'no' || !byOther(x.t)), shaky = now.search(SHAKY), last = L[L.length - 1], one = new Set(L.map(x => x.r)).size === 1;
    if (shaky >= 0 && !(last && last.r === 'ok' && last.at > shaky)) return { result: 'check', sure: true };
    const taste = !all.length && !MONEY.test(t) ? tasted(mine ? now.replace(nameRx(mine), ' ') : now, rest) : '';
    if (taste) return mine || taste === 'check' ? { result: taste, sure: true, taste: taste === 'ok' } : { result: 'check', sure: false, guess: 'ok' }; // 가게를 못 찾았으면 정하지 않는다
    if (flip && !all.length) return /^[^가-힣]*(아니|안\s|못)/.test(now) && !outcomes(t.slice(0, flip.index)).some(x => x.r === 'no') ? { result: 'no', sure: true } : { result: 'check', sure: false };
    if (!L.length) return { result: 'check', sure: all.length > 0 && !flip }; // 카드로 냈다는 말은 비플페이가 된다는 말이 아니다
    if (one && last.r === 'no' && L.every(x => MYSIDE.test(x.t) || (MACHINE.test(x.t) && !/카운터|계산대|직원|사장/.test(x.t)))) return { result: 'check', sure: true };
    // '지난달엔 안 됐는데 …', '안 된다고 써 있는데 …'처럼 뒤집는 뒷말을 읽지 못했다
    if (one && ((L.every(x => past(x.t)) && /^\S*(는데|지만|더니)\s.*[가-힣]{2}/.test(last.next)) || (last.r === 'no' && /^다?(고|는).*(는데|지만|더니)\s.*[가-힣]{2}/.test(last.next)))) return { result: 'check', sure: false };
    if (one && L.every(x => byOther(x.t) && !/카드|만\s*(돼|되|된|됨|받)/.test(x.t))) return { result: 'check', sure: false, guess: last.r }; // '제로페이는 안 돼요'
    const { last: said, clear } = settle(L, away, here);
    const own = all.map(x => x.t).join(' ') + (aside(every[every.length - 1]) ? '' : all[all.length - 1].next); // 주차나 배달 이야기를 뺀 나머지 말
    if (clear && L.length === 1 && !PAYWORD.test(now) && spare(mine ? own.replace(nameRx(mine), ' ') : own).length) return { result: 'check', sure: false, guess: said }; // 모르는 낱말이 섞여 있으면 Solar에 묻는다
    return clear ? { result: said, sure: true } : { result: 'check', sure: false, guess: said, hold: true }; // 끝까지 엇갈리면 묻는다
  };

  // ── 6) readReport(text, stores) ──────────────────────────────────
  const readReport = (raw, stores) => {
    const text = String(raw || '').normalize('NFC');
    if (!text) return { store: null, name: '', result: 'check', sure: true, menu: '', price: null };

    // store 찾기: name과 alias 중 가장 긴 이름 매칭. 네 글자부터는 띄어쓰기가 달라도 찾는다
    let matchedStore = null;
    let matchedName = '';
    const nameCandidates = [];
    for (const s of stores) {
      const candidates = [s.name];
      if (s.alias) candidates.push(...s.alias);
      for (const c of candidates) {
        if (nameRx(c).test(text)) nameCandidates.push({ name: c, store: s, len: c.length, as: text.toLowerCase().includes(c.toLowerCase()) });
      }
    }
    if (nameCandidates.length > 0) {
      nameCandidates.sort((a, b) => b.len - a.len);
      matchedStore = nameCandidates[0].store;
      matchedName = nameCandidates.filter(x => x.store === matchedStore).sort((a, b) => b.as - a.as)[0].name; // 적힌 그대로인 이름이 먼저다. '북창동 순두부찌개'의 가게 이름은 '북창동'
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

    const shop = matchedStore ? matchedName : nameIn(text); // 모르는 지점이어도 '김밥천국 됐어요'의 '김밥'은 메뉴가 아니다
    const menu = readMenu(shop ? text.replace(nameRx(shop), ' ') : text, matchedStore); // '관사부 간짬뽕'에서 '관사부'만 가게 이름으로 본다
    const price = readPrice(text);
    const flat = t => t.replace(/\s/g, '').toLowerCase(), rest = nameCandidates.filter(x => x.store !== matchedStore && !flat(matchedName).includes(flat(x.name))).map(x => x.name), { result, sure, guess, taste, hold } = readPay(text, matchedName, rest);

    return { store: matchedStore, name, result, sure, ...(guess && { guess }), ...(taste && { taste }), ...(hold && { hold }), menu, price }; // taste: 결제 이야기 없이 먹고 남긴 말로 읽었다
  };

  // ── 7) Solar에게 물어볼 문장 고르기: 규칙이 확실히 읽은 문장은 보내지 않는다
  // 조건이 아닌 말. 이 말들을 지우고도 남는 낱말이 있으면 뜻을 모르는 말이다
  const PLAIN = new RegExp([
    '맛있\\S*|맛난|맛집|괜찮\\S*|좋은|좋을\\S*|좋아\\S*|배고\\S*|한\\s?끼|끼니|식사|한\\s?잔|한\\s?번|같이|다른|다시|적당\\S*|무난\\S*|인기\\S*|유명\\S*|요즘|되나\\S*|땡\\S*|당기\\S*|시키\\S*|시켜\\S*|시킬\\S*|갈까\\S*|가고|가자|가지|갈\\s?만\\S*|갈\\s?데|들를|마시\\S*|마실\\S*|파는|살\\s?만\\S*|사\\s?(?:먹|갈|러)\\S*|종류|친구\\S*|동기\\S*|우리|랜덤|알아서',
    '조용\\S*|분위기\\S*|양\\s?(?:이\\s?)?많\\S*|푸짐\\S*|배부\\S*|든든\\S*|혼밥\\S*|혼자\\S*|친절\\S*|넓\\S*|단체\\S*|깔끔\\S*|깨끗\\S*|포장\\S*|테이크\\s?아웃\\S*|가성비\\S*|쓰고|쓰러|쓸\\S*|쓰는|남은|남아\\S*|꽉|채워\\S*|채울\\S*|맞춰\\S*|맞추\\S*|회식\\S*|죽겠\\S*|죽을\\s?(?:것|거|맛)\\S*|같아\\S*|같은데|보여\\S*|먹어\\S*|먹나|먹냐|제일|가장|순으로|순서로|새로운|제로\\s?페이|[점저아]메추|[일이삼사오육칠팔구]천\\s?원?|[일이삼사오육칠팔구십]+만\\s?(?:[일이삼사오육칠팔구]?천)?\\s?원?|상관\\s?없\\S*|부담\\s?없\\S*|돈[이도]?\\s?없\\S*|저렴\\S*|값싼|싼|싸고|간단\\S*|후다닥|빠르\\S*|급하\\S*|급히|서둘\\S*',
    '가까운|가까이|근처|캠퍼스|금천\\S*|독산\\S*|동네|회사|학교|학원|교육장|강의장|바로|코앞|걸어서|도보|안에서|안에|안으로|이내|이하|미만|아래|밑으로|정도|추천\\S*|찾아\\S*|알려\\S*|골라\\S*|점심|저녁|식당|식권|비플페이|비플|결제|가게|음식|메뉴|먹을\\S*|먹고|먹지|만한|싶\\S*|오늘|지금|여기|어디\\S*|뭐\\S*|무엇|있어|있나|있을까|되는|아무\\S*|조건|없이|해줘|해주세요|주세요|부탁\\S*|걸로|곳|데|거|것|좀|요|은|는|이|가|을|를|로|에|서|만원|천원|원|분|안',
  ].join('|'), 'g');
  // 뜻은 알지만 자료가 없어 고르는 데 쓰지 못하는 말
  const WISH = [[/조용|분위기/, '분위기'], [/양\s?(이\s?)?많|푸짐|배부[르른]|든든/, '양'], [/혼밥|혼자/, '혼자 먹기 좋은지'], [/친절/, '친절한지'], [/넓|단체|회식/, '자리 크기'], [/깔끔|깨끗/, '깔끔한지'], [/포장(?!마차)|테이크\s?아웃/, '포장되는지'],
    [/영업|문\s*(?:을\s*)?(?:연|여는|열)|브레이크\s*타임/, '지금 여는지'], [/계단|엘리베이터|휠체어/, '계단이 있는지'], [/웨이팅|줄\s*(?:안\s*)?서/, '얼마나 기다리는지']];
  // Solar가 알아들은 바람(c.unknown). 이름은 server/solar.js의 UNKNOWN과 같다
  const UNSURE = { 분위기: '분위기', 양: '양', 혼자: '혼자 먹기 좋은지', 친절: '친절한지', 자리: '자리 크기', 깔끔: '깔끔한지', 포장: '포장되는지', 영업시간: '지금 여는지', 계단: '계단이 있는지', 기다림: '얼마나 기다리는지' };
  const wishes = (text, c = {}) => [...new Set([...WISH.filter(([rx]) => rx.test(text || '')).map(x => x[1]), ...(c.unknown || []).map(k => UNSURE[k]).filter(Boolean)])];
  // 음식 이름은 없어도 Solar가 뜻을 알아들은 말인지: 고르는 순서, 자료가 없는 바람, 점심이 아닌 말
  const got = c => c.by === 'Solar' && Boolean(c.cheap || c.near || c.full || c.various || c.any || c.talk || (c.unknown || []).length);
  // '마리오아울렛 근처'처럼 어디 가까이인지 적은 말. 위치를 아는 곳은 ask.js의 SPOTS에 있다
  const PLACE = /((?!\S*(?:지역|구역))[가-힣A-Za-z0-9]{2,}(?:역|아울렛|백화점|사거리|공원|타워|빌딩|마트|플러스))(?=\s*(?:\d번\s*출구)?\s*(?:근처|옆|앞|주변|쪽|에서|안|$|\s))/;
  const rest = text => text.replace(DIST, ' ').replace(WALK, ' ').replace(PLACE, ' ').replace(PLAIN, '').replace(/[^가-힣a-z]/gi, '');
  const ends = w => { const c = w.charCodeAt(w.length - 1) - 44032; return c >= 0 && c < 11172 && c % 28 > 0; }; // 받침으로 끝나는지
  const stem = w => { const m = w.match(/^(.{2,}?)(에서|하[고기러자]|할까|이나|이지|이야|으로|이랑|은|이|을|과|는|가|를|와|랑|로|도|만|의|에|좀)$/); return m && (/^(에서|하[고기러자]|할까|도|만|의|에|좀)$/.test(m[2]) || ends(m[1]) === /^(이나|이지|이야|으로|이랑|은|이|을|과)$/.test(m[2])) ? m[1] : w; };
  // 낱말 하나로 떨어져 있으면 뜻이 없는 말. '치맥 하고 싶다'의 '하고'
  const FILL = /^(하[고기러자는]|할까\S*|했\S*|어때\S*|어떨까\S*|먹으러|먹자|갈래\S*|가보\S*|가볼\S*|퇴근\S*|중(?:이\S*|인데)|각|콜|진짜|너무|그냥|제발|막)$/;
  const strange = text => text.replace(PLACE, ' ').split(/\s+/).filter(w => !FILL.test(w) && rest(w).length > 1).map(w => stem(w.replace(/[^0-9a-z가-힣]/gi, '')));
  // 추천 질문을 규칙이 다 읽지 못한 까닭과 모르는 말. 다 읽었으면 null
  const whyNot = text => {
    const { off, want } = splitAway(text), c = toCondition(text), left = taught(want).text.replace(/비싸지\s*(?:않|안)\S*/g, ' '), lost = off.filter(x => { const n = scan(x); return !nameIn(x) && !n.cat && !n.menu && !n.words.length && rest(x).length > 1; });
    if (lost.length) return { why: '무엇을 빼 달라는지 모름', words: lost };
    if (/아닌|않|덜\s|제외|싫/.test(left)) return { why: '아닌 것을 고르는 말', words: [] };
    if (c.cat || c.menu || c.words.length || rest(left).length <= (c.not.length ? 3 : 1)) return null;
    const words = strange(left);
    return words.length || (rest(left).length > 2 && !FILL.test(rest(left))) ? { why: '모르는 말', words } : null; // '하자'처럼 물어볼 낱말이 없으면 다 읽은 것으로 본다
  };
  // 조건을 하나라도 읽었지만 돈, 시간, 거리, 싫은 것 이야기를 놓친 말. '돈까스 먹고 싶은데 지갑이 얇아'의 '지갑'
  const HINTS = [
    [/지갑|통장|잔고|주머니|월급|용돈|비싸|비싼|부담|(?:^|\s)돈(?!\s?[까가])/, c => c.cheap || c.budget],
    [/시간|수업|강의|늦[어었으지는]|뛰어|바빠|바쁘|쫓기|쉬는/, c => c.words.includes('빨리')],
    [/멀리|멀어|먼\s|걷|걸어|걸을|다리\S*\s*아|발\S*\s*아|우산|나가기|움직이/, c => c.near || c.dist],
    [/질색|별로|싫|자극|못\s*먹|금지|피하|끊|줄[여이]|안\s*[돼되]|무리|곤란|큰일|좀\s*[.…~]+\s*$/, c => c.not.length],
  ];
  // 음식에 '은, 는, 도, 만, 로는'이 붙었는데 찾는 말이 없다. '또 국밥은 좀…', '떡볶이만 아니면 돼'처럼 그 음식을 빼 달라는 말일 수 있어 Solar에 묻는다
  const FOODS = new RegExp(`(?:${[...MENU_LIST, ...Object.keys(CAT_MAP), '국물', '국밥', '찌개', '전골', '중국집', '회', '고기', '해산물', '해물', '생선', '튀김'].sort(long(x => x)).join('|')}|${MORE.source})[가-힣]{0,2}?(?:\\s*(?:거|것|음식|국물|육수))?(?:은|는|도|만|로는|이면)\\s+\\S`), WANTED = /추천|싶|땡|당기|필요|먹자|먹을|어디|어때|뭐|[데곳]|줘|주세|없나|있[나어을]|되나|[될되]까|콜|최고|좋/;
  const doubt = text => { const t = splitAway(text).want; return !WANTED.test(t) && (FOODS.test(t) || ATEIT.test(t)); };
  const ATEIT = /(?:먹|마)(?:었|셨|셔서|어서|은\s*지|다가|고\s*(?:체|탈|토))|[깠깐]|들이부|비우고|줄[여이]|못\s/; // 이미 먹고 마신 이야기이거나 먹지 않겠다는 말
  // 사람마다 먹고 싶은 것이 다른 말('한 명은 면, 한 명은 밥'). 한 사람의 것만 읽고 고르지 않게 Solar에 묻는다
  const apart = text => (text.match(/(?:^|[\s,.])(?:(?:한|두|다른)\s*(?:명|사람|분)|친구|동기|언니|오빠|형|누나|동생|얘|걔|쟤|나|저)(?:은|는)(?=\s)|(?:^|[\s,.])(?:난|전)(?=\s)/g) || []).length > 1;
  const extra = text => { const c = toCondition(text); return !whyNot(text) && Boolean(c.cat || c.menu || c.words.length) && (doubt(text) || apart(text) || HINTS.some(([rx, got]) => rx.test(splitAway(text).want) && !got(c))); };
  // 추천 칸에 적은 결제 이야기. 확실하면 'yes', 그럴 수도 있으면 'maybe'('어제 간 분식집 카드만 받더라'), 찾거나 묻는 말이면 ''
  const payTalk = text => {
    if (!/카드|현금|결제|비플|식권|긁|승인/.test(text) || /추천|찾|어디|뭐|먹을|먹고\s*싶|땡|당기|갈\s*만|있[나어을는]|좋|[되된될]\s*(?:는|만한)?\s*(?:데|곳|집|가게|식당|카페|거)|[가-힣]는\s*(?:데|곳|집)|\?|까\s*$/.test(text)) return '';
    const r = readPay(text);
    return r.sure && r.result !== 'check' && !r.taste ? 'yes' : r.guess || r.hold ? 'maybe' : '';
  };
  // Solar에 물을 추천 질문: 모르는 말이 있거나, 빼 달라는 말이 있을 때. 빼 달라는 말은 규칙이 거꾸로 읽기 쉬워 한 번 더 읽힌다
  const needCondition = text => Boolean(whyNot(text)) || splitAway(text).off.length > 0 || extra(text) || payTalk(text) === 'maybe' || /(?:^|\s)(?:너|넌|널|너는|너도|너랑|네가|니가)(?=\s|$)/.test(text); // 이 서비스에 거는 말
  const josa = (w, a, b) => w + (ends(w) ? a : b);
  // 질문에 적은 음식 이름. '돼지국밥'을 '국물'로만 읽고 다른 음식을 고르지 않게 통째로도 찾아본다
  const DISH = /^[가-힣]{1,7}(?:국밥|탕|찌개|전골|볶음|구이|조림|찜|덮밥|비빔밥|볶음밥|주먹밥|김밥|초밥|국수|우동|냉면|라면|만두|까스|버거|피자|파스타|떡볶이|순두부|불고기|정식|라떼|토스트|샐러드|케이크|죽|떡|빵|짬뽕|튀김|갈비|스테이크|커피)$|^(?:순대|육회|쫄면|케이크|와플|빙수|마카롱|아이스크림|도넛|베이글|크루아상|스콘|스무디|에이드|튀김|떡국|북엇국|미역국|순두부|두부|수육|술국|라볶이|삼각김밥|컵라면|쌀국수|청국장|뼈해장국|뼈다귀해장국|간짜장|요거트|크로플)$/;
  const dishes = text => splitAway(text).want.split(/[\s,.!?~]+/).map(w => stem(w).replace(/(?:맛집|전문점|집)$/, '')).filter(w => DISH.test(w) && !nameIn(w) && !/빵빵|생일|회식|가정식|일정식/.test(w));
  // 규칙도 Solar도 다 읽지 못했을 때 알리는 말. 읽었으면 빈 글자
  const missed = (text, c) => {
    const none = !c.cat && !c.menu && !(c.words || []).length && !(c.not || []).length && !got(c), no = text && whyNot(text);
    if (!no || (c.by === 'Solar' && !none)) return '';
    const what = no.words.length ? `${josa('‘' + no.words.slice(0, 3).join(', '), '’은', '’는')} 아직 모르는 말이라` : none ? '이 말은 읽지 못해' : '읽지 못한 말이 있어';
    return none ? `${what} 맞는 곳을 찾지 못했어요. 음식 이름으로 다시 적거나 조건 없이 골라 보세요.` : `${what} 읽은 조건으로만 골랐어요.`;
  };
  const PAYTALK = /결제|비플|식권|페이|계산|카드|긁|됐|되|돼|된|안\s|못|거부|받/;
  const EATTALK = /먹|맛|추천|좋(았|아)|만족|든든|배부|친절|후기|다녀|갔다/;
  // 가게 이름만 적은 것이 아니라 한 줄로 적은 제보인지
  const talks = (text, stores, r = readReport(text, stores)) => {
    if (!r.store) return PAYTALK.test(text) || EATTALK.test(text) || text.trim().split(/\s+/).length > 1;
    return !/^(?:\S*점|에서|에|은|는|이|가|도|요)?$/.test(text.replace(nameRx(r.name), ' ').replace(/[^0-9a-zㄱ-ㅎㅏ-ㅣ가-힣]/gi, ''));
  };
  // 규칙이 못 읽은 제보: 결과가 확실하지 않거나 가게를 찾지 못했다. 이런 제보만 Solar에 묻고 못 읽은 말로 모은다
  const needReport = (text, stores) => {
    const r = readReport(text, stores);
    return talks(text, stores, r) && (!r.sure || !r.store);
  };

  // ── 8) reflect(s, result, day) ────────────────────────────────────
  // 결제 결과 하나로 가게 상태를 바꾼다. okNew는 마지막 '안 됐어요' 뒤에 쌓인 '됐어요' 수
  const reflect = (s, result, day) => {
    const before = s.status;
    const a = { ...s, okNew: s.okNew || 0, no: s.no || 0, mixed: !!s.mixed, log: [...(s.log || [])] };
    if (result === 'ok') {
      a.okNew += 1;
      a.last = day;
      if (before === 'one' || (before !== 'ok' && a.okNew >= 2)) a.status = 'ok';
      else if (before === 'check' && !a.mixed) a.status = 'one';
      else if (before === 'no') { a.status = 'check'; a.mixed = true; }
    } else if (result === 'no') {
      a.no += 1;
      a.okNew = 0;
      // 되던 곳은 한 명이면 확인 필요, 두 명이면 결제 불가. 모르던 곳은 바로 결제 불가
      a.status = (before === 'ok' || before === 'one') && a.no < 2 ? 'check' : 'no';
      if (a.status === 'check') a.mixed = true;
    }
    // 다시 결제 가능이 되면 '안 됐어요'를 처음부터 센다
    if (a.status === 'ok' && before !== 'ok') { a.no = 0; a.mixed = false; }
    a.log.push({ date: day || '', text: { ok: '비플페이 결제됨', no: '비플페이 결제 안 됨', check: '결제 여부는 모름' }[result] });
    return { before: { ...s }, after: a };
  };

  return {
    LABEL,
    won, md, meters, walkMin, distText,
    priceOf, usable, zeroOnly, priceText, menuText, when,
    readPrice, readMenu, toCondition,
    recommend, fits, broad, FLAGS, readReport, reflect, needCondition, extra, needReport, talks, isKind: n => Boolean(kindOf(n)), away: text => splitAway(text).off.length > 0, whyNot, missed, got, payTalk, doubt, dishes, tidy, menuList, menuHit, wishes, eats, PLACE, longMenu, nameRx, know, josa,
  };
})();

if (typeof module !== 'undefined') module.exports = Rules;
