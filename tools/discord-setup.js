// discord-setup.js: 런치봇을 디스코드에 연결한다. 토큰은 화면에 보이지 않는다
// 1) 확인과 초대 주소:  node --env-file=<keys.env> tools/discord-setup.js
// 2) 채널과 명령 등록:  node --env-file=<keys.env> tools/discord-setup.js <서버 번호> <채널 이름>
// 3) 여러 서버에 나눠 주기: node --env-file=<keys.env> tools/discord-setup.js share
const { COMMANDS } = require('../server/bot.js');
const HOOK = 'https://meal-ticket-opal.vercel.app/api/discord', token = process.env.DISCORD_BOT_TOKEN, [guild, channel] = process.argv.slice(2);

async function api(path, method = 'GET', body) {
  const r = await fetch('https://discord.com/api/v10' + path, { method, headers: { authorization: 'Bot ' + token, 'content-type': 'application/json' }, ...(body && { body: JSON.stringify(body) }) });
  const out = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`${method} ${path.replace(/\d{15,}/g, '번호')}: ${r.status} ${out.message || ''}`);
  return out;
}

(async () => {
  if (!token) throw new Error('DISCORD_BOT_TOKEN이 비어 있음');
  const app = await api('/applications/@me');
  console.log('봇 이름:', app.name);
  console.log('DISCORD_PUBLIC_KEY:', app.verify_key); // 서명 확인용 공개 값이라 비밀이 아니다
  if (!guild) {
    // 권한은 채널 만들기(16) 하나만 요청한다. 명령에 답하는 데는 다른 권한이 필요 없다
    console.log('초대 주소:', `https://discord.com/oauth2/authorize?client_id=${app.id}&scope=bot%20applications.commands&permissions=16`);
    for (const g of await api('/users/@me/guilds')) console.log('들어간 서버:', g.id, g.name);
    return;
  }
  if (guild === 'share') {
    if (!app.bot_public) throw new Error('디스코드 개발자 화면의 Bot에서 Public Bot을 먼저 켜 주세요');
    const made = await api(`/applications/${app.id}/commands`, 'PUT', COMMANDS); // 봇을 넣은 모든 서버에 쓰는 명령
    // 시험 서버에만 등록했던 명령을 지운다. 남겨 두면 같은 명령이 두 번 보인다
    for (const g of await api('/users/@me/guilds')) await api(`/applications/${app.id}/guilds/${g.id}/commands`, 'PUT', []);
    await api('/applications/@me', 'PATCH', { interactions_endpoint_url: HOOK });
    console.log('모든 서버 명령:', made.map(c => '/' + c.name).join(' '));
    console.log('나눠 줄 초대 주소:', `https://discord.com/oauth2/authorize?client_id=${app.id}&scope=bot%20applications.commands&permissions=0`);
    return;
  }
  const all = await api(`/guilds/${guild}/channels`), name = channel || '런치봇-시험';
  const room = all.find(c => c.type === 0 && c.name === name) || await api(`/guilds/${guild}/channels`, 'POST', { name, type: 0, topic: '런치봇을 시험하는 채널입니다. /추천, /제보, /확인' });
  console.log('채널:', room.name, 'DISCORD_CHANNEL_ID:', room.id);
  const made = await api(`/applications/${app.id}/guilds/${guild}/commands`, 'PUT', COMMANDS);
  console.log('명령:', made.map(c => '/' + c.name).join(' '));
  await api('/applications/@me', 'PATCH', { interactions_endpoint_url: HOOK }); // 디스코드가 이 주소를 바로 불러 서명 확인을 시험한다
  console.log('연결한 주소:', HOOK);
})().catch(e => { console.error('멈춤:', e.message); process.exit(1); });
