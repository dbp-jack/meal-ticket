// GET /api/state: 모든 가게의 지금 상태
const { lunch, guard, reply, OPTIONS } = require('../server/web.js');

const GET = guard('state', async req => reply(req, await lunch().state()));
module.exports = { GET, OPTIONS };
