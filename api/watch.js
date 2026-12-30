// /api/watch: 만든 사람만 보는 모니터링 자료(GET)와 검토 결과 남기기(POST). 링크에 든 열쇠가 맞아야 답한다
const { lunch, guard, reply, read } = require('../server/web.js'), { opens, watch } = require('../server/watch.js');

const mine = work => guard('watch', async req => opens(req.headers.get('x-watch-key')) ? work(req) : reply(req, { error: '링크가 맞지 않아요. 받은 링크 전체로 열어 주세요.' }, 401));
const GET = mine(async req => reply(req, await watch(lunch())));
const POST = mine(async req => {
  const body = await read(req), teach = body && ['learn', 'forget', 'drop'].includes(body.act), r = !body ? { error: '처리하지 못했어요.' } : teach ? await lunch().learn.act(body) : await lunch().review(body);
  return r.error ? reply(req, r, 400) : reply(req, await watch(lunch()));
});
module.exports = { GET, POST };
