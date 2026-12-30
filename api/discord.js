// POST /api/discord: 디스코드가 런치봇의 명령과 단추를 보내는 곳
const crypto = require('node:crypto');
const { waitUntil } = require('@vercel/functions');
const { lunch, failed } = require('../server/web.js'), { handle } = require('../server/bot.js');

// 디스코드가 보낸 요청이 맞는지 서명을 확인한다. 5분이 지난 요청도 받지 않는다
function real(raw, sign, time) {
  try {
    if (Math.abs(Date.now() / 1000 - Number(time)) > 300) return false;
    const key = crypto.createPublicKey({ key: Buffer.concat([Buffer.from('302a300506032b6570032100', 'hex'), Buffer.from(process.env.DISCORD_PUBLIC_KEY, 'hex')]), format: 'der', type: 'spki' });
    return crypto.verify(null, Buffer.from(time + raw), key, Buffer.from(sign, 'hex'));
  } catch (e) { return false; }
}

// '생각 중'으로 보낸 답을 진짜 내용으로 바꾼다
async function fill(body, message) {
  const r = await fetch(`https://discord.com/api/v10/webhooks/${body.application_id}/${body.token}/messages/@original`, { method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ content: '', components: [], allowed_mentions: { parse: [] }, ...message }) });
  if (!r.ok) { console.error('디스코드 답 실패', r.status); await failed(); }
}
const sorry = async e => { console.error('런치봇 오류', e.code || e.name, (String(e.stack).split('\n').find(l => /^\s+at /.test(l)) || '').trim()); await failed(); return { embeds: [{ color: 0xe09a17, title: '처리하지 못했어요', description: '잠시 뒤 다시 해 주세요.' }] }; };

const POST = async req => {
  const raw = await req.text();
  if (!real(raw, req.headers.get('x-signature-ed25519'), req.headers.get('x-signature-timestamp'))) return new Response('서명이 맞지 않음', { status: 401 });
  const body = JSON.parse(raw), { now, later } = await handle(body, body.type === 1 ? null : lunch());
  if (later) waitUntil(later().catch(sorry).then(m => fill(body, m)));
  return Response.json(now);
};
module.exports = { POST };
