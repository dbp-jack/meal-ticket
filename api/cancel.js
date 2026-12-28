// POST /api/cancel: 내가 보낸 제보 취소
const { lunch, guard, reply, read, who, OPTIONS } = require('../server/web.js');

const POST = guard('cancel', async req => {
  const body = await read(req), me = who(req);
  if (!body || !me) return reply(req, { error: '화면을 새로고침한 뒤 다시 해 주세요.' }, 400);
  const r = await lunch().cancel(body.id, me, '웹');
  return reply(req, r, r.error ? 400 : 200);
});
module.exports = { POST, OPTIONS };
