// POST /api/read: 규칙이 놓친 문장의 뜻을 읽는다. 못 읽은 문장은 이름과 연락처를 지우고 담아 두었다가 규칙을 고치는 데 쓴다
const { waitUntil } = require('@vercel/functions');
const { lunch, guard, reply, read, who, OPTIONS } = require('../server/web.js'), { readMeaning, MAX } = require('../server/solar.js');

// 서버 하나가 도는 동안의 한도: 한 사람은 1분에 10번, 전체는 하루에 500번
const seen = new Map(), DAY = 86400000;
let day = 0, all = 0;
function room(me, now = Date.now()) {
  if (now - day > DAY) { day = now; all = 0; seen.clear(); }
  const mine = (seen.get(me) || []).filter(t => now - t < 60000);
  if (mine.length >= 10 || all >= 500) return false;
  seen.set(me, [...mine, now]); all += 1;
  return true;
}
const POST = guard('read', async req => {
  const body = await read(req), me = who(req);
  if (!body || !me || !['추천', '제보', '가게'].includes(body.kind) || typeof body.text !== 'string' || !body.text.trim() || body.text.length > MAX) return reply(req, { error: '문장을 읽지 못했어요.' }, 400);
  if (!room(me)) return reply(req, { error: '잠시 뒤 다시 적어 주세요.' }, 429);
  const { learn, now, count } = lunch(), score = /^score-check/.test(req.headers.get('x-lunch-key')); // 채점할 때 보낸 문장은 담지 않는다
  if (body.kind === '가게') { if (!score) waitUntil(learn.name(body.text)); return reply(req, {}); } // 목록에서 찾지 못한 가게 이름
  const live = await now().catch(() => ({})); // 배운 말을 먼저 불러온다. 저장소가 답하지 않아도 문장은 읽는다
  const x = await readMeaning(body.kind, body.text, undefined, score ? null : learn, live.stores);
  if ((x.by === 'Solar' && !x.old) || x.slow) waitUntil(count(x.slow ? 'slow' : 'solar'));
  return reply(req, x);
});
module.exports = { POST, OPTIONS, room };
