// web.js: 웹에서 온 요청을 확인하고 답을 돌려주는 공통 부분
const { openDb } = require('./db.js'), { makeLunch, whoOf } = require('./lunch.js');

const PAGES = ['https://dbp-jack.github.io']; // 이 서버를 불러도 되는 다른 주소
let one = null;
const lunch = () => one || (one = makeLunch(openDb(process.env.DATABASE_URL)));
const use = x => { one = x; }; // 시험할 때 다른 저장소를 끼운다

const from = req => req.headers.get('origin') || '';
const known = req => {
  const o = from(req);
  if (!o || PAGES.includes(o)) return true;
  try { return new URL(o).host === req.headers.get('host'); } catch (e) { return false; }
};
const head = req => ({
  'cache-control': 'no-store', 'x-content-type-options': 'nosniff', vary: 'Origin',
  ...(from(req) && known(req) && { 'access-control-allow-origin': from(req), 'access-control-allow-headers': 'content-type, x-lunch-key', 'access-control-allow-methods': 'GET, POST', 'access-control-max-age': '86400' }),
});
const reply = (req, body, status = 200) => Response.json(body, { status, headers: head(req) });
const OPTIONS = req => new Response(null, { status: 204, headers: head(req) });

// 오류 횟수를 센다. 저장소를 열지 못한 때에도 답은 돌려준다
const failed = async () => { try { await lunch().count('fail'); } catch (e) { /* 저장소를 열지 못함 */ } };
// 오류가 나면 받은 내용은 남기지 않고 어느 줄인지만 적는다
const guard = (name, work) => async req => {
  if (!known(req)) return reply(req, { error: '다른 사이트에서는 부를 수 없어요.' }, 403);
  try { return await work(req); }
  catch (e) {
    console.error('오류', name, e.code || e.name, (String(e.stack).split('\n').find(l => /^\s+at /.test(l)) || '').trim());
    await failed();
    return reply(req, { error: '처리하지 못했어요. 잠시 뒤 다시 눌러 주세요.' }, 500);
  }
};
async function read(req) {
  const t = await req.text();
  if (t.length > 4000) return null;
  try { const b = JSON.parse(t); return b && typeof b === 'object' && !Array.isArray(b) ? b : null; } catch (e) { return null; }
}
// 브라우저마다 만든 임의 값으로 같은 사람인지 안다. 바꾼 값만 저장한다
const who = req => { const k = req.headers.get('x-lunch-key') || ''; return /^[\w-]{16,64}$/.test(k) ? whoOf('web', k) : null; };

module.exports = { lunch, use, guard, failed, reply, read, who, OPTIONS };
