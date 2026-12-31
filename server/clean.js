// clean.js: 메뉴와 새 가게 이름에 섞인 사람 이름, 연락처, 디스코드 번호를 저장하기 전에 뺀다
const FOOD = /밥|면|국|탕|찌개|볶음|구이|전골|부침|죽|찜|회|빵|떡|정식|세트|버거|커피|라떼|주스|에이드|샐러드|만두|김치|고기|갈비|삼겹|제육|순대|족발|보쌈|치킨|닭|오리|소시지|돈까스|돈가스|카츠|까스|초밥|스시|우동|라멘|소바|파스타|피자|스테이크|샌드|토스트|도넛|케이크|쿠키|아이스|요거트|쭈꾸미|주꾸미|낙지|오징어|문어|새우|조개|꼬막|굴|게장|생선|고등어|갈치|명태|동태|황태|코다리|아구|장어|참치|연어|두부|콩|나물|버섯|야채|채소|잡채|유부|어묵|도시락|백반|뷔페|카레|커리|마라|양꼬치|딤섬|타코|케밥|음료|모카|브루|콜라|비빔|육개장|수육|편육|곱창|막창|대창|육전|육회|녹두|빈대|파전|호떡|계란|달걀|오믈|오므|된장|간장|고추장|쌈|쌀|유린기|깐풍|양장피|팔보|탄탄|마파|점심|메뉴|한상|특선|초코|딸기|블루베리|레몬|자몽|바닐라/;
const SUR = '김이박최정강조윤장임한오서신권황안송류유전홍고문양손배백허남심노하곽성차주우구민진지엄채원천방공현함변염여추도소석선설마길연위표명기반왕금옥육인맹제모탁국어은편용';
const TITLE = '(?:님|씨|쌤|선생님|강사님|매니저님|멘토님|언니|오빠|누나|형)';
const JOIN = '(?:이|가|은|는|께서|이랑|랑|하고|와|과|한테)?';
const TALK = /^(?:추천|추천한|추천해준|추천해|알려준|알려|소개한|소개해준|말한|말해준|가자던|데려간|준|같이|함께|간|갔던|먹은|먹었던)$/;
const NAME = new RegExp(`^(?:[${SUR}][가-힣]{2}|(?:남궁|황보|제갈|사공|선우|서문|독고|동방)[가-힣]{1,2})(?:이|가|은|는|의|랑|하고|이랑|한테|께서)?$`);
const person = w => NAME.test(w) && !FOOD.test(w);

// 디스코드 번호, 전자우편, 전화번호, 링크
const noIds = t => String(t ?? '').normalize('NFC')
  .replace(/<[@#][!&]?\d+>|@[^\s,]+|https?:\S+|[\w.+-]+@[\w-]+\.[\w.]+|[\w.가-힣]{2,32}#\d{4}|\b\d{15,20}\b|0\d{1,2}[-. ]?\d{3,4}[-. ]?\d{4}/g, ' ')
  .replace(/[<>{}\[\]`"\\|]/g, ' ').replace(/\s+/g, ' ').trim();

// '○○이 추천한', '○○님이랑 같이'처럼 뚜렷할 때만 지운다. '우리집', '이모네' 같은 가게 이름은 남긴다
function clear(t) {
  const words = noIds(t).split(' '), out = [];
  let cut = true;
  words.forEach((w, i) => {
    if (new RegExp(`^[가-힣]{2,4}${TITLE}${JOIN}$`).test(w) || (person(w) && TALK.test(words[i + 1] || ''))) { cut = true; return; }
    if (new RegExp(`^${TITLE}${JOIN}$`).test(w) && out.length) { out.pop(); cut = true; return; }
    if (cut && TALK.test(w)) return;
    cut = false;
    out.push(w);
  });
  return out.join(' ').trim();
}
const cleanName = t => clear(t).slice(0, 30);
// 못 읽은 말을 모을 때는 '김민수랑'처럼 함께 간 사람 이름도 뺀다
const cleanText = t => clear(t).split(' ').filter(w => !(new RegExp(`^[${SUR}][가-힣]{2}(?:이랑|랑|하고|한테|께서)$`).test(w) && !FOOD.test(w))).join(' ').slice(0, 100);

function cleanMenu(t) {
  const front = new RegExp(`^[${SUR}][가-힣]{2}(?=(?:정식|덮밥|볶음밥|비빔밥|찌개|칼국수)$)`);
  const titled = new RegExp(`^[가-힣]{1,4}${TITLE}(?:이|은|께서|이랑)?$`);
  const talk = /^(?:먹은|먹고|추천한|시킨|주문한|같이|함께|저는|제가|나는)$/;
  const part = p => p.split(' ').map(w => w.replace(front, n => FOOD.test(n) ? n : '')).filter(w => w && !person(w) && !talk.test(w) && !titled.test(w)).join(' ');
  return noIds(t).split(/\s*[,/]\s*/).map(part).filter(Boolean).slice(0, 3).join(', ').slice(0, 30).trim();
}

module.exports = { cleanName, cleanMenu, cleanText, noIds };
