// POST /api/report: 제보 보내기. 보낸 제보를 고칠 때는 replace에 그 번호를 넣는다
const { lunch, guard, reply, read, who, OPTIONS } = require('../server/web.js');

const POST = guard('report', async req => {
  const body = await read(req), me = who(req);
  if (!body || !me) return reply(req, { error: '화면을 새로고침한 뒤 다시 보내 주세요.' }, 400);
  const r = await lunch().report(body, me, '웹');
  return reply(req, r, r.error ? 400 : 200);
});
module.exports = { POST, OPTIONS };
