// mail.js: 새로 결제가 안 됐다는 제보가 있는 날에만 하루에 한 통 보낸다
// 비플페이로 보내려면 Vercel에 MAIL_TO(비플페이 주소)와 MAIL_FROM(Resend에서 확인받은 내 도메인의 주소)이 모두 있어야 한다
const R = require('../src/rules.js');
const REAL = /@bizzeropay\.com$/i, WEB = 'https://meal-ticket-opal.vercel.app/app/';
const esc = x => String(x ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// 담을 매장: 앱이나 런치봇으로 안 됐다는 제보가 들어왔고 지금도 결제가 확인되지 않은 곳. 처음 목록에 있던 내용과 이미 보낸 제보는 뺀다
function queue(stores, events, mode = 'test') {
  const done = new Map();
  for (const e of events) if (e.type === 'mail' && e.data.step === 'sent' && e.data.mode === mode) for (const x of e.data.items) done.set(x.id, Math.max(x.upto, done.get(x.id) ?? -1));
  const said = s => s.log.filter(x => x.id && x.res === 'no' && x.via !== '검토');
  return stores.filter(s => s.no > 0 && !R.usable(s) && said(s).length).map(s => {
    const no = said(s).pop();
    return { id: s.id, name: s.name, addr: s.addr || '확인 필요', day: no.date, upto: no.id, count: s.no, state: s.status === 'no' ? '결제 불가' : '확인 필요' };
  }).filter(x => x.upto > (done.get(x.id) ?? -1));
}

function letter(rows, day, mode = 'test') {
  const subject = `${mode === 'real' ? '' : '[시험] '}[비플식권] 결제가 안 됐다는 제보 ${rows.length}곳 확인 요청 (${R.md(day)})`;
  const hello = '안녕하세요. SeSAC 금천캠퍼스 교육생입니다. 비플식권 결제가 안 됐다는 제보가 있는 매장을 알려드립니다. 가맹 상태와 지도 정보를 확인해 주세요.';
  const cell = 'padding:10px 12px;border-bottom:1px solid #e8ede7;text-align:left;';
  const text = [hello, '', ...rows.map(x => `- ${x.name} | ${x.addr} | ${R.md(x.day)} | ${x.count}명 제보, ${x.state}`), '', `교육생 제보 전체: ${WEB}`].join('\n');
  const html = `<div style="max-width:600px;font-family:'Apple SD Gothic Neo','Malgun Gothic',sans-serif;font-size:15px;line-height:1.6;color:#16201a"><p>${esc(hello)}</p><table style="width:100%;border-collapse:collapse;font-size:14px"><tr style="background:#ebf0ea">${['매장', '주소', '확인한 날', '제보'].map(t => `<th style="${cell}">${t}</th>`).join('')}</tr>${rows.map(x => `<tr><td style="${cell}font-weight:600">${esc(x.name)}</td><td style="${cell}">${esc(x.addr)}</td><td style="${cell}white-space:nowrap">${esc(R.md(x.day))}</td><td style="${cell}white-space:nowrap">${x.count}명, ${x.state}</td></tr>`).join('')}</table><p><a href="${WEB}" style="color:#0a854a">교육생 제보 전체 보기</a></p></div>`;
  return { subject, text, html };
}

// Resend로 보낸다. 키는 Vercel에만 있다. onboarding@resend.dev는 Resend에 가입한 내 주소로만 보낼 수 있다
async function viaResend(mail) {
  const once = require('node:crypto').createHash('sha256').update(mail.subject + mail.text).digest('hex'); // 같은 메일을 다시 보내도 하루 안에는 한 통만 나간다
  const r = await fetch('https://api.resend.com/emails', {
    method: 'POST', signal: AbortSignal.timeout(10000),
    headers: { authorization: 'Bearer ' + process.env.RESEND_API_KEY, 'content-type': 'application/json', 'user-agent': 'meal-ticket/1.0', 'idempotency-key': once },
    body: JSON.stringify({ from: `런치봇 <${process.env.MAIL_FROM || 'onboarding@resend.dev'}>`, to: [process.env.MAIL_TO], ...mail }),
  });
  if (!r.ok) throw Object.assign(new Error('Resend 오류'), { code: 'RESEND_' + r.status });
}

async function sendDaily(lunch, post = viaResend) {
  const to = process.env.MAIL_TO || '', no = why => ({ sent: false, why });
  if (!to || !process.env.RESEND_API_KEY) return no('메일 주소나 Resend 키가 없음');
  const mode = REAL.test(to.trim()) ? 'real' : 'test';
  if (/bizzeropay/i.test(to) && (mode !== 'real' || !process.env.MAIL_FROM)) return no('비플페이로 보낼 발신 주소가 없음');
  const { stores, events } = await lunch.now(), day = lunch.day(), today = events.filter(e => e.type === 'mail' && e.day === day && e.data.mode === mode);
  if (today.some(e => e.data.step === 'sent')) return no('오늘 이미 보냄');
  const rows = queue(stores, events, mode);
  if (!rows.length) return no('새로 알릴 매장이 없음');

  // 보내기 전에 먼저 자리를 맡는다. 두 번 겹쳐 실행돼도 한 통만 나간다
  const items = rows.map(({ id, upto }) => ({ id, upto })), add = data => lunch.db.add([{ type: 'mail', day, data: { mode, items, ...data } }]);
  const tries = today.filter(e => e.data.step === 'failed').length;
  try { await add({ step: 'start', claim: `${day}:${mode}:${tries}` }); }
  catch (e) { if (e.code === '23505') return no('지금 보내는 중'); throw e; }
  try { await post(letter(rows, day, mode)); }
  catch (e) { await add({ step: 'failed', code: String(e.code || e.name) }); return no('보내지 못함: ' + (e.code || e.name)); }
  await add({ step: 'sent' });
  return { sent: true, count: rows.length, stores: rows.map(x => x.name) };
}

module.exports = { queue, letter, sendDaily, viaResend };
