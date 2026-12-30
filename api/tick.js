// POST /api/tick: 웹에서 쓴 횟수를 날짜별로 센다. 적은 문장과 쓴 사람은 받지도 남기지도 않는다
const { waitUntil } = require('@vercel/functions');
const { lunch, guard, reply, read, who, OPTIONS } = require('../server/web.js');

const KINDS = ['visit', 'web', 'miss']; // 연 기기, 추천, 다 읽지 못한 문장
// 서버 하나가 도는 동안의 한도: 한 사람은 1분에 20번, 전체는 하루에 3000번
const seen = new Map(), DAY = 86400000;
let day = 0, all = 0;
function room(me, now = Date.now()) {
  if (now - day > DAY) { day = now; all = 0; seen.clear(); }
  const mine = (seen.get(me) || []).filter(t => now - t < 60000);
  if (mine.length >= 20 || all >= 3000) return false;
  seen.set(me, [...mine, now]); all += 1;
  return true;
}
const POST = guard('tick', async req => {
  const body = await read(req), me = who(req), what = body && Array.isArray(body.what) ? [...new Set(body.what)].filter(x => KINDS.includes(x)) : [];
  if (!me || !what.length) return reply(req, { error: '셀 수 없는 값이에요.' }, 400);
  if (room(me)) waitUntil(lunch().count(...what));
  return reply(req, {});
});
module.exports = { POST, OPTIONS, room };
