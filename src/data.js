// 식권 어디서 써? 가게 자료. 2026-12-28 기준
const DATA = {
  ticket: 12000,
  campus: { name: 'SeSAC 금천캠퍼스', addr: '가산로 70', lat: 37.472592, lon: 126.896063 },
  stores: [
    {
      id: 's01', name: '진영면옥', cat: '한식', status: 'ok', last: '2026-12-21',
      addr: '가산로 22-5, 지하1층', lat: 37.471582, lon: 126.900416, check: '확인',
      main: '양지곰탕', price: null, ref: 12000,
      menus: [{ name: '양지곰탕', price: 12000 }, { name: '평양냉면', price: 12000 }, { name: '비빔냉면', price: 12000 }, { name: '녹두전', price: 9000 }],
      src: '뽈레 메뉴판 12/28', tags: ['국물'], alias: ['주식회사진영면옥'], note: '',
      no: 0,
      log: [{ date: '2026-12-21', text: '비플식권으로 결제한 매장 목록에 있음' }, { date: '2026-12-21', text: '양지곰탕. 삼삼하고 따뜻하고 맛있음' }]
    },
    {
      id: 's02', name: '정든소문난순대국', cat: '한식', status: 'ok', last: '2026-12-21',
      addr: '시흥대로123길 24', lat: 37.470861, lon: 126.897196, check: '확인',
      main: '순대국', price: null, ref: null,
      menus: [{ name: '순대국', price: null }],
      src: '교육생 제보 12/21', tags: ['국물'], alias: ['정든소문난', '정든순대국'], note: '',
      no: 0,
      log: [{ date: '2026-12-21', text: '비플식권으로 결제한 매장 목록에 있음' }]
    },
    {
      id: 's03', name: '진미식당', cat: '한식', status: 'ok', last: '2026-12-21',
      addr: '가산로3길 25', lat: 37.472158, lon: 126.894119, check: '추정',
      main: '그날의 점심 메뉴 한 가지', price: 9000, ref: null,
      menus: [{ name: '오늘의 점심 한 가지', price: 9000 }],
      src: '교육생 제보 12/21', tags: ['빨리'], alias: ['진미'], note: '평일 점심은 한 가지 메뉴만 나와요',
      no: 0,
      log: [{ date: '2026-12-21', text: '비플식권으로 결제한 매장 목록에 있음' }, { date: '2026-12-21', text: '함바집 스타일. 9,000원. 엄청 빨리 나옴' }]
    },
    {
      id: 's04', name: '빨간불 쭈꾸미', cat: '한식', status: 'ok', last: '2026-12-21',
      addr: '시흥대로 399, 시티렉스 1층 119호', lat: 37.469427, lon: 126.897467, check: '확인',
      main: '쭈꾸미', price: null, ref: null,
      menus: [],
      src: '-', tags: ['매콤'], alias: ['빨간불쭈꾸미', '빨간불'], note: '',
      no: 0,
      log: [{ date: '2026-12-21', text: '비플식권으로 결제한 매장 목록에 있음' }]
    },
    {
      id: 's05', name: '쭈꾸미랑낙지랑', cat: '한식', status: 'ok', last: '2026-12-21',
      addr: '가산로3길 13, 1층', lat: 37.472201, lon: 126.894872, check: '확인',
      main: '쭈꾸미·낙지', price: null, ref: 10000,
      menus: [{ name: '쭈꾸미정식', price: 10000 }, { name: '우삼겹정식', price: 10000 }, { name: '쭈꾸미 돌판볶음', price: 16000 }, { name: '쭈꾸미 생삼겹 돌판', price: 17000 }],
      src: '당근 업체 소개 12/28', tags: ['매콤'], alias: ['쭈꾸미랑'], note: '',
      no: 0,
      log: [{ date: '2026-12-21', text: '비플식권으로 결제한 매장 목록에 있음' }]
    },
    {
      id: 's06', name: '본죽&비빔밥', cat: '한식', status: 'ok', last: '2026-12-21',
      addr: '시흥대로 399 시티렉스', lat: 37.469427, lon: 126.897467, check: '추정',
      main: '죽·비빔밥', price: null, ref: 11500,
      menus: [{ name: '뚝배기제육볶음', price: 11500 }, { name: '쇠고기야채죽', price: 12000 }],
      src: '교육생 공유 목록 12/22', tags: [], alias: ['본죽비빔밥', '본죽'], note: '',
      no: 0,
      log: [{ date: '2026-12-21', text: '비플식권으로 결제한 매장 목록에 있음' }]
    },
    {
      id: 's07', name: '수앤지 김밥천국', cat: '분식', status: 'ok', last: '2026-12-21',
      addr: '시흥대로138길 10-6', lat: 37.472468, lon: 126.899102, check: '확인',
      main: '김밥·분식', price: null, ref: null,
      menus: [],
      src: '-', tags: [], alias: ['수앤지김밥천국', '수앤지'], note: '',
      no: 0,
      log: [{ date: '2026-12-21', text: '비플식권으로 결제한 매장 목록에 있음' }]
    },
    {
      id: 's08', name: '롯데리아 독산점', cat: '패스트푸드', status: 'ok', last: '2026-12-21',
      addr: '시흥대로 411, 1층', lat: 37.470431, lon: 126.897587, check: '확인',
      main: '햄버거', price: null, ref: 8500,
      menus: [{ name: '리아 불고기 레드 세트', price: 8500 }, { name: '리아 불고기', price: 5100 }, { name: '리아 새우', price: 5100 }],
      src: '교육생 공유 목록 12/22', tags: [], alias: ['롯데리아독산점', '롯데리아'], note: '',
      no: 0,
      log: [{ date: '2026-12-21', text: '비플식권으로 결제한 매장 목록에 있음' }]
    },
    {
      id: 's09', name: '파리바게뜨 금천독산점', cat: '베이커리', status: 'ok', last: '2026-12-21',
      addr: '시흥대로 405, 1층', lat: 37.469949, lon: 126.897558, check: '확인',
      main: '빵·샌드위치', price: null, ref: null,
      menus: [{ name: '샌드위치', price: null }, { name: '샐러드', price: null }, { name: '빵', price: null }],
      src: '파리바게뜨 상품 안내 12/28', tags: [], alias: ['파리바게뜨', '파리바게트', '파바'], note: '',
      no: 0,
      log: [{ date: '2026-12-21', text: '비플식권으로 결제한 매장 목록에 있음' }]
    },
    {
      id: 's10', name: 'GS25 금천태양점', cat: '편의점', status: 'ok', last: '2026-12-21',
      addr: '시흥대로141길 47, 1층', lat: 37.474981, lon: 126.89753, check: '확인',
      main: '도시락·간편식', price: null, ref: null,
      menus: [],
      src: '-', tags: [], alias: ['gs25금천태양점', '금천태양점', '태양점', 'gs25'], note: '',
      no: 0,
      log: [{ date: '2026-12-21', text: '비플식권으로 결제한 매장 목록에 있음' }]
    },
    {
      id: 's11', name: 'CU 금천예스점', cat: '편의점', status: 'ok', last: '2026-12-21',
      addr: '가산로3길 13, 1층', lat: 37.472201, lon: 126.894872, check: '확인',
      main: '도시락·간편식', price: null, ref: 5900,
      menus: [{ name: '감자크런치닭강정 도시락', price: 5900 }, { name: '양많이김치제육정식 도시락', price: 6700 }, { name: '두툼함박마제소밥 도시락', price: 5000 }],
      src: 'CU 상품 안내 12/28', tags: [], alias: ['cu금천예스점', '금천예스점', '씨유금천예스점', '예스점'], note: '',
      no: 0,
      log: [{ date: '2026-12-21', text: '비플식권으로 결제한 매장 목록에 있음' }]
    },
    {
      id: 's12', name: 'CU 독산메이퀸점', cat: '편의점', status: 'ok', last: '2026-12-21',
      addr: '시흥대로139길 14, 1층', lat: 37.473, lon: 126.897289, check: '확인',
      main: '도시락·간편식', price: null, ref: 5900,
      menus: [{ name: '감자크런치닭강정 도시락', price: 5900 }, { name: '양많이김치제육정식 도시락', price: 6700 }, { name: '두툼함박마제소밥 도시락', price: 5000 }],
      src: 'CU 상품 안내 12/28', tags: [], alias: ['cu독산메이퀸점', '독산메이퀸점', '메이퀸'], note: '',
      no: 0,
      log: [{ date: '2026-12-21', text: '비플식권으로 결제한 매장 목록에 있음' }]
    },
    {
      id: 's13', name: '자작나무 카페', cat: '카페', status: 'ok', last: '2026-12-21',
      addr: '가산로 61, 1층', lat: 37.471872, lon: 126.895944, check: '추정',
      main: '음료', price: null, ref: 4500,
      menus: [{ name: '콜드 브루', price: 4500 }, { name: '콜드 브루 라떼', price: 4900 }, { name: '에스프레소', price: 4100 }, { name: '그린티 라떼', price: 5300 }, { name: '밀크티', price: 5500 }],
      src: '당근 업체 소개 12/28', tags: [], alias: ['자작나무카페', '카페자작나무', '자작나무'], note: '',
      no: 0,
      log: [{ date: '2026-12-21', text: '비플식권으로 결제한 매장 목록에 있음' }]
    },
    {
      id: 's14', name: '가비당', cat: '카페', status: 'ok', last: '2026-12-21',
      addr: '시흥대로139길 8, 1층 1-3호', lat: 37.472986, lon: 126.897596, check: '확인',
      main: '음료', price: null, ref: 2500,
      menus: [{ name: '아메리카노', price: 2500 }],
      src: '당근 업체 소개 12/28', tags: [], alias: ['가비당'], note: '',
      no: 0,
      log: [{ date: '2026-12-21', text: '비플식권으로 결제한 매장 목록에 있음' }]
    },
    {
      id: 's15', name: '구천동 순대국', cat: '한식', status: 'no', last: '',
      addr: '가산로 57', lat: 37.471545, lon: 126.896566, check: '확인',
      main: '순대국', price: null, ref: null,
      menus: [{ name: '순대국', price: 10000 }, { name: '콩나물국밥', price: 7000 }],
      src: '교육생 공유 목록 12/22', tags: ['국물'], alias: ['구천동순대국', '구천동'], note: '제로페이 목록에는 있지만 비플페이는 안 된다는 제보가 있어요',
      no: 1,
      log: [{ date: '2026-12-21', text: '아침에 공유된 가게인데 비플페이가 안 됨' }]
    },
    {
      id: 's16', name: '행복한식당', cat: '한식', status: 'no', last: '',
      addr: '시흥대로147길 24, 1층', lat: 37.474458, lon: 126.89692, check: '확인',
      main: '한식', price: null, ref: null,
      menus: [],
      src: '-', tags: [], alias: ['행복한식당'], note: '',
      no: 1,
      log: [{ date: '2026-12-21', text: '비플페이 안 됨' }]
    },
    {
      id: 's17', name: '따뜻한밥상 미가', cat: '한식', status: 'no', last: '',
      addr: '가산로5길 72, 1층 102호', lat: 37.473801, lon: 126.890744, check: '확인',
      main: '밥집', price: null, ref: null,
      menus: [],
      src: '-', tags: [], alias: ['따뜻한밥상미가', '따뜻한밥상'], note: '',
      no: 1,
      log: [{ date: '2026-12-22', text: '지도에 있는데 비플페이 안 됨' }]
    },
    {
      id: 's18', name: '관사부 간짬뽕 독산직영점', cat: '중식', status: 'no', last: '',
      addr: '시흥대로123길 14, 1층 101호', lat: 37.470525, lon: 126.897311, check: '확인',
      main: '간짬뽕', price: null, ref: null,
      menus: [],
      src: '-', tags: [], alias: ['관사부간짬뽕', '관사부', '간짬뽕'], note: '',
      no: 1,
      log: [{ date: '', text: '비플페이 안 됨' }]
    },
    {
      id: 's19', name: '소공동뚝배기집', cat: '한식', status: 'check', last: '',
      addr: '두산로 70, 지하1층 T-L122호', lat: 37.469028, lon: 126.895617, check: '추정',
      main: '뚝배기', price: null, ref: null,
      menus: [],
      src: '-', tags: [], alias: ['소공동뚝배기', '소공동'], note: '맛있었다는 제보만 있고 결제 여부는 없어요',
      no: 0,
      log: [{ date: '2026-12-22', text: '맛있었어요 (결제 여부 언급 없음)' }]
    },
    {
      id: 's20', name: '북창동순두부 독산점', cat: '한식', status: 'check', last: '',
      addr: '', lat: null, lon: null, check: '모름',
      main: '순두부찌개와 솥밥', price: 12000, ref: null,
      menus: [{ name: '순두부찌개와 솥밥', price: 12000 }],
      src: '교육생 제보', tags: ['국물'], alias: ['북창동순두부', '북창동'], note: '메뉴 제보만 있고 결제 여부는 없어요',
      no: 0,
      log: [{ date: '', text: '순두부찌개와 솥밥 12,000원 (결제 여부 언급 없음)' }]
    }
  ]
};
if (typeof module !== 'undefined') module.exports = DATA;
