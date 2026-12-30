// GET /api/mail: 밤 9시 메일. 비밀값을 아는 곳(Vercel 예약 실행)만 부를 수 있다
const crypto = require('node:crypto');
const { lunch, failed } = require('../server/web.js'), { sendDaily } = require('../server/mail.js');

function allowed(req) {
  const want = Buffer.from('Bearer ' + (process.env.CRON_SECRET || '')), got = Buffer.from(req.headers.get('authorization') || '');
  return Boolean(process.env.CRON_SECRET) && want.length === got.length && crypto.timingSafeEqual(want, got);
}
const GET = async req => {
  if (!allowed(req)) return Response.json({ error: '부를 수 없는 주소예요.' }, { status: 401 });
  try { return Response.json(await sendDaily(lunch())); }
  catch (e) { console.error('메일 오류', e.code || e.name); await failed(); return Response.json({ error: '처리하지 못했어요.' }, { status: 500 }); }
};
module.exports = { GET };
