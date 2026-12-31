// POST /api/report: 제보 보내기. 보낸 제보를 고칠 때는 replace에 그 번호를 넣는다
// said는 웹에서 한 줄로 적은 문장. 제보와 따로, 이름을 지우고 사용자가 고른 결과와 함께 예문으로 담는다
const { waitUntil } = require('@vercel/functions');
const { lunch, guard, reply, read, who, OPTIONS } = require('../server/web.js');

const POST = guard('report', async req => {
  const body = await read(req), me = who(req);
  if (!body || !me) return reply(req, { error: '화면을 새로고침한 뒤 다시 보내 주세요.' }, 400);
  const r = await lunch().report(body, me, '웹');
  if (!r.error && typeof body.said === 'string' && body.said.trim() && body.said.length <= 100) waitUntil(lunch().learn.pick(body.said, body.result));
  return reply(req, r, r.error ? 400 : 200);
});
module.exports = { POST, OPTIONS };
