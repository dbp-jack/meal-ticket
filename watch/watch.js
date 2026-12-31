/* watch.js: 만든 사람만 보는 모니터링 화면. 링크의 # 뒤에 든 열쇠를 서버에 보내 자료를 받는다. 받은 글은 모두 글자로만 넣는다 */
const $ = s => document.querySelector(s), key = () => location.hash.slice(1);
const el = (tag, more = {}, ...kids) => {
  const x = document.createElement(tag);
  for (const [k, v] of Object.entries(more)) if (k === 'class') x.className = v; else if (k === 'click') x.addEventListener('click', v); else if (v === true) x.setAttribute(k, ''); else if (v !== false && v != null) x.setAttribute(k, v);
  x.append(...kids.flat().filter(v => v || v === 0));
  return x;
};
const parts = at => Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Seoul', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(at)).map(p => [p.type, p.value]));
const time = at => { const p = parts(at); return `${p.month}/${p.day} ${p.hour}:${p.minute}`; }, md = day => day.slice(5).replace('-', '/');
const ago = at => { const m = Math.floor((Date.now() - new Date(at)) / 60000); return m < 1 ? '방금' : m < 60 ? `${m}분 전` : m < 1440 ? `${Math.floor(m / 60)}시간 전` : time(at); };

let data = null, busy = false, loading = null, took = 0, sure = null, more = { days: false, recent: false, stores: false, missed: false };
const typed = new Map(); // 못 읽은 말 옆에 적던 것. 화면을 다시 그려도 남긴다
const typing = () => /^(INPUT|SELECT)$/.test((document.activeElement || {}).tagName);

async function call(body) {
  const from = performance.now();
  let r;
  try { r = await fetch('/api/watch', { method: body ? 'POST' : 'GET', cache: 'no-store', headers: { 'x-watch-key': key(), ...(body && { 'content-type': 'application/json' }) }, ...(body && { body: JSON.stringify(body) }) }); }
  catch (e) { throw new Error('서버에 연결하지 못했어요.'); }
  const out = await r.json().catch(() => ({ error: '서버가 답하지 못했어요.' }));
  if (!r.ok) throw Object.assign(new Error(out.error || '서버가 답하지 못했어요.'), { locked: r.status === 401 });
  if (!body) took = performance.now() - from;
  return out;
}
let calm = 0;
const toast = text => { const t = $('#toast'); t.textContent = text; t.classList.add('on'); clearTimeout(calm); calm = setTimeout(() => t.classList.remove('on'), 3200); };
const locked = () => { data = null; document.title = '식권 지켜보기'; $('#when').textContent = '링크를 아는 사람만 볼 수 있어요'; $('#page').className = 'solo'; $('#page').replaceChildren(el('section', { class: 'lock' }, el('h2', {}, '링크가 맞지 않아요'), el('p', {}, '받은 링크를 처음부터 끝까지 그대로 열어 주세요.'))); };

async function load(quiet) {
  if (busy || loading) return;
  if (!/^[\w-]{20,64}$/.test(key())) return locked();
  $('#again').disabled = true;
  loading = call().then(x => { data = x; if (!quiet || !typing()) draw(); }, e => { if (e.locked) locked(); else { $('#when').textContent = data ? `${e.message} ${time(data.now)}에 받은 내용이에요` : e.message; if (!quiet) toast(e.message); } });
  await loading;
  loading = null; $('#again').disabled = false;
}
/* 검토 결과 보내기. 받은 새 자료로 바로 다시 그린다 */
async function act(body, done, after) {
  if (busy) return;
  busy = true; sure = null;
  await loading; // 새로 받는 중에 눌렀으면 다 받은 뒤에 보낸다
  for (const b of document.querySelectorAll('main button')) b.disabled = true;
  try { data = await call(body); toast(done); if (after) after(); } catch (e) { if (e.locked) { busy = false; return locked(); } toast(e.message); }
  busy = false; draw();
}

/* 제보 한 줄. 빼기는 되돌릴 수 없어서 두 번 눌러야 한다 */
const line = (x, named) => el('li', { class: x.off ? 'off' : '' },
  el('span', {}, named && el('b', {}, x.name + ' '), x.said),
  el('small', {}, [x.at ? time(x.at) : md(x.day), x.via, `제보자 ${x.who}`, x.fresh && '새 가게', x.off].filter(Boolean).join(', ')),
  !x.off && el('button', { type: 'button', class: sure === x.id ? 'act sure' : 'act', click: () => { if (sure === x.id) act({ act: 'skip', id: x.id }, '제보를 뺐어요. 가게 상태를 다시 계산했어요.'); else { sure = x.id; draw(); } } }, sure === x.id ? '정말 뺄까요?' : '제보 빼기'));

const TAG = { trouble: '안 됐다는 제보', back: '이제 된다는 제보', first: '처음 온 제보' };
const KIND = {
  trouble: x => ['결제되던 곳인데 안 됐다고 해요.', x.status === 'no' ? "두 명 이상이 알려서 '결제 불가'로 바뀌었어요." : '확인할 때까지 추천에서 빠져 있어요.'],
  back: () => ['안 되던 곳인데 이제 된다고 해요.', '아직 추천에는 나오지 않아요.'],
  first: () => ['한 명이 결제된다고 알린 곳이에요.', "'가능 제보 1명'으로 추천에 나오고 있어요."],
};
const review = () => el('section', { class: 'review' }, el('h2', {}, '검토할 제보', el('b', { class: data.review.length ? '' : 'zero' }, data.review.length)),
  data.review.length ? el('p', { class: 'help' }, '누르면 웹과 런치봇에 바로 반영돼요. 잘못 눌렀으면 아래 검토한 기록에서 되돌릴 수 있어요.') : el('p', { class: 'none' }, '지금 검토할 제보가 없어요. 결제가 안 됐다는 제보가 오면 여기에 나와요.'),
  data.review.length > 0 && el('div', { class: 'cards' }, data.review.map(x => el('article', { class: 'card ' + x.kind }, el('h3', {}, x.name, el('span', {}, TAG[x.kind])), KIND[x.kind](x).map(t => el('p', {}, t)), el('ul', { class: 'lines' }, x.list.map(v => line(v))),
    el('div', { class: 'two' }, el('button', { type: 'button', class: 'yes', click: () => act({ act: 'ok', store: x.id }, `${x.name}: 결제되는 곳으로 정했어요.`) }, '결제되는 곳이에요'), el('button', { type: 'button', class: 'no', click: () => act({ act: 'no', store: x.id }, `${x.name}: 결제 안 되는 곳으로 정했어요.`) }, '안 되는 곳이에요'))))));

const done = () => data.done.length > 0 && el('section', { class: 'done' }, el('h2', {}, '검토한 기록'), el('ul', { class: 'lines' }, data.done.map(x => el('li', {}, el('span', {}, el('b', {}, x.name + ' '), x.result === 'ok' ? '결제되는 곳으로 정함' : '결제 안 되는 곳으로 정함'), el('small', {}, x.at ? time(x.at) : md(x.day)), el('button', { type: 'button', class: 'act', click: () => act({ act: 'undo', id: x.id }, '검토를 되돌렸어요.') }, '되돌리기')))));

const service = () => {
  const { web, bot, solar, mail } = data.service, now = data.days[0], used = at => at ? `마지막으로 쓴 때 ${ago(at)}` : '아직 쓴 기록이 없어요';
  const row = (kind, name, state, ...text) => el('li', { class: kind }, el('i'), el('b', {}, name), el('em', {}, state), el('small', {}, text.filter(Boolean).join('. ')));
  const wait = mail.wait.length ? `오늘 밤 보낼 곳 ${mail.wait.join(', ')}` : '오늘 밤 보낼 곳이 없어요';
  return el('section', { class: 'service' }, el('h2', {}, '서비스 상태'), el('ul', { class: 'state' },
    row(web.fail || took > 5000 ? 'warn' : '', '웹과 저장소', web.fail ? `오늘 오류 ${web.fail}번` : took > 5000 ? '느림' : '정상', `${(took / 1000).toFixed(1)}초 만에 답했어요`, used(web.last), web.failed && `마지막 오류 ${ago(web.failed)}`),
    row(bot.on ? '' : 'bad', '런치봇', bot.on ? '켜짐' : '꺼짐', used(bot.last)),
    row(!solar.on ? 'bad' : solar.slow ? 'warn' : '', '문장 읽기(Solar)', !solar.on ? '꺼짐' : solar.slow ? `오늘 ${solar.slow}번 답 못 함` : '켜짐', `오늘 ${now.solar}번 읽었어요`, solar.slow && '답이 없을 때는 규칙으로 읽었어요'),
    row(!mail.on ? 'bad' : mail.failed ? 'warn' : '', '밤 9시 메일', !mail.on ? '꺼짐' : mail.failed ? '마지막에 보내지 못함' : mail.mode === 'real' ? '비플페이로 보냄' : '내 메일로 보냄', wait, mail.sent && `마지막으로 보낸 때 ${mail.sent.at ? time(mail.sent.at) : md(mail.sent.day)}, ${mail.sent.stores.length}곳`)));
};

const uses = () => {
  const now = data.days[0], all = x => x.web + x.bot, list = more.days ? data.days : data.days.slice(0, 7), top = Math.max(1, ...data.days.map(all)), num = n => el('td', { class: n ? '' : 'z' }, n);
  const bar = n => { const i = el('i'); i.style.width = `${n / top * 100}%`; return el('td', { class: n ? 'bar' : 'bar z' }, el('span', {}, i, el('span', {}, n))); };
  return el('section', { class: 'uses' }, el('h2', {}, '쓴 횟수'), el('p', { class: 'help' }, '누가 썼는지는 남기지 않아요. 못 읽음은 뜻을 다 읽지 못한 추천 질문이에요.'),
    el('div', { class: 'nums' }, [['연 기기', now.visit], ['추천', all(now)], ['제보', now.report], ['문제 제보', now.trouble]].map(([t, n]) => el('div', {}, el('b', {}, n), el('span', {}, `오늘 ${t}`)))),
    el('table', {}, el('thead', {}, el('tr', {}, ['날짜', '추천', '연 기기', '제보', '못 읽음'].map((t, i) => el('th', { scope: 'col', class: i === 1 ? 'bar' : '' }, t)))), el('tbody', {}, list.map(x => el('tr', {}, el('td', {}, md(x.day)), bar(all(x)), num(x.visit), num(x.report), num(x.miss))))),
    el('button', { type: 'button', class: 'more', click: () => { more.days = !more.days; draw(); } }, more.days ? '7일만 보기' : '14일 보기'));
};

/* 못 읽은 말: 규칙이 못 읽어 Solar에 물은 문장과 목록에서 못 찾은 가게 이름. 까닭을 보고 뜻을 골라 주면 웹과 런치봇이 바로 함께 배운다 */
const CATS = ['한식', '분식', '중식', '일식', '양식', '패스트푸드', '베이커리', '편의점', '카페'], WORDS = { 국물: '국물 있는 것', 매콤: '매콤한 것', 빨리: '빨리 나오는 곳' };
const obj = w => { const c = w.charCodeAt(w.length - 1) - 44032; return `‘${w}’${c >= 0 && c < 11172 && c % 28 ? '을' : '를'}`; };
const meanText = m => { const [k, v] = String(m || '').split(':'); return { cat: v, word: WORDS[v], menu: `음식 이름 ‘${v}’`, pay: v === 'ok' ? '결제됐어요' : '결제 안 됐어요', skip: '뜻 없는 말' }[k] || ''; };
const missRow = x => {
  const id = x.kind + '|' + x.text, now = typed.get(id) || { word: x.word, means: x.means }, keep = more => typed.set(id, { ...(typed.get(id) || now), ...more });
  const opt = (v, t) => el('option', { value: v, selected: v === now.means }, t), group = (label, L) => L.length > 0 && el('optgroup', { label }, L);
  const near = x.like.map(s => opt('store:' + s.id, s.name)), all = data.stores.filter(s => !x.like.some(v => v.id === s.id)).map(s => opt('store:' + s.id, s.name)), menu = /^menu:/.test(x.means) && x.means;
  const kinds = x.shop ? [group('이름이 비슷한 곳', near), group('결제 기록이 있는 곳', all)] : x.kind === '제보' ? [group('결제 결과', ['pay:ok', 'pay:no'].map(v => opt(v, meanText(v)))), group('그 밖', [opt('skip', meanText('skip'))])]
    : [group('음식 종류', CATS.map(c => opt('cat:' + c, c))), group('찾는 것', Object.keys(WORDS).map(w => opt('word:' + w, WORDS[w]))), group('음식 이름', [menu && opt(menu, meanText(menu)), opt('menu', '이 말 그대로 음식 이름')].filter(Boolean)), group('그 밖', [opt('skip', meanText('skip'))])];
  const word = el('input', { type: 'text', value: now.word, placeholder: x.shop ? '부르는 이름' : '배울 말', 'aria-label': '배울 말', maxlength: 20, autocomplete: 'off' }), means = el('select', { 'aria-label': x.shop ? '어느 가게인지' : '뜻' }, opt('', x.shop ? '어느 가게인가요?' : '무슨 뜻인가요?'), kinds);
  word.addEventListener('input', () => keep({ word: word.value })); means.addEventListener('change', () => keep({ means: means.value }));
  const go = () => { const w = word.value.trim(), m = means.value === 'menu' ? 'menu:' + w : means.value; if (!w || !m) { toast(x.shop ? '부르는 이름과 가게를 골라 주세요.' : '배울 말과 뜻을 골라 주세요.'); return; } act({ act: 'learn', word: w, means: m }, `${obj(w)} 배웠어요. 웹과 런치봇이 바로 써요.`, () => typed.delete(id)); };
  return el('li', {}, el('span', {}, el('b', {}, x.text)), el('small', {}, [x.why, x.solar && x.means && `Solar는 ${meanText(x.means)}(으)로 읽음`, x.solar && !x.means && !x.shop && 'Solar도 뜻을 하나로 정하지 못함', `${x.n}번`, ago(x.last)].filter(Boolean).join(', ')),
    el('button', { type: 'button', class: 'act', click: () => act({ act: 'drop', kind: x.kind, text: x.text }, '목록에서 지웠어요.') }, '지우기'), el('div', { class: 'teach' }, word, means, el('button', { type: 'button', class: 'act go', click: go }, '배우기')));
};
const PICKED = { ok: '결제됐어요', no: '결제 안 됐어요', check: '몰라요' };
const missed = () => {
  const { rows, read, words, failed, picks = [] } = data.learned, list = more.missed ? rows : rows.slice(0, 5);
  if (failed) return el('section', { class: 'missed' }, el('h2', {}, '못 읽은 말'), el('p', {}, '못 읽은 말을 불러오지 못했어요. 잠시 뒤 새로고침해 주세요.'));
  return el('section', { class: 'missed' }, el('h2', {}, '못 읽은 말', el('b', { class: 'zero' }, rows.length)),
    el('p', { class: 'help' }, '규칙이 못 읽어 Solar에 물은 문장과 목록에서 못 찾은 가게 이름이에요. 이름과 연락처는 지우고 30일 동안만 둬요.'),
    el('p', { class: 'help' }, `추천에서 같은 말을 Solar가 세 번 같은 뜻으로 읽으면 스스로 배워요. 결제 말과 가게 이름은 여기서 골라야 배워요.${read ? ` 그동안 배워서 이제 읽는 문장은 ${read}개예요.` : ''}`),
    rows.length ? el('ul', { class: 'lines' }, list.map(missRow)) : el('p', { class: 'none' }, '지금은 못 읽은 말이 없어요.'),
    rows.length > 5 && el('button', { type: 'button', class: 'more', click: () => { more.missed = !more.missed; draw(); } }, more.missed ? '접기' : `${rows.length}개 모두 보기`),
    words.length > 0 && el('div', { class: 'taught' }, el('h3', {}, `배운 말 ${words.length}개`), el('ul', { class: 'lines' }, words.map(w => el('li', {}, el('span', {}, el('b', {}, w.word + ' '), /^store:/.test(w.means) ? w.say : meanText(w.means)), el('small', {}, `${md(w.day)}, ${w.via === '스스로' ? '스스로 배움' : '확인하고 배움'}`), el('button', { type: 'button', class: 'act', click: () => act({ act: 'forget', word: w.word }, `${obj(w.word)} 잊었어요.`) }, '잊기'))))),
    picks.length > 0 && el('div', { class: 'taught' }, el('h3', {}, `Solar에 보여 줄 예문 ${picks.length}개`), el('p', { class: 'help' }, '사용자가 한 줄로 적고 결과를 직접 고른 말이에요. 30일 동안만 두고, 사람마다 다르게 고른 말은 쓰지 않아요.'), el('ul', { class: 'lines' }, picks.slice(0, 20).map(x => el('li', {}, el('span', {}, el('b', {}, x.text + ' '), PICKED[x.result]), el('small', {}, `${x.n}번`), el('button', { type: 'button', class: 'act', click: () => act({ act: 'unpick', text: x.text }, '예문에서 뺐어요.') }, '지우기'))))));
};

const recent = () => {
  const list = more.recent ? data.recent : data.recent.slice(0, 8);
  return el('section', { class: 'recent' }, el('h2', {}, '최근 제보'), data.recent.length ? el('ul', { class: 'lines' }, list.map(x => line(x, true))) : el('p', { class: 'none' }, '아직 들어온 제보가 없어요.'),
    data.recent.length > 8 && el('button', { type: 'button', class: 'more', click: () => { more.recent = !more.recent; draw(); } }, more.recent ? '접기' : `${data.recent.length}개 모두 보기`));
};

const stores = () => {
  const kinds = [['check', '확인 필요', 'check', true], ['no', '결제 불가', 'nope', true], ['one', '가능 제보 1명', 'ok'], ['ok', '결제 가능', 'ok'], ['zero', '제로페이만 확인', 'zero']].map(([k, t, c, show]) => [t, c, data.stores.filter(s => (s.zero ? 'zero' : s.status) === k), show]); // 할 일이 있는 곳만 먼저 펼친다
  return el('section', { class: 'stores' }, el('h2', {}, `가게 ${data.stores.length}곳`), el('div', { class: 'kinds' }, kinds.filter(x => x[2].length).map(([t, c, list, show]) => el('div', {}, el('h3', { class: c }, `${t} ${list.length}곳`), (more.stores || show) && el('ul', {}, list.map(s => el('li', {}, el('span', {}, s.name), el('small', {}, [s.when, s.n && `제보 ${s.n}건`].filter(Boolean).join(', '))))))),
    ), el('button', { type: 'button', class: 'more', click: () => { more.stores = !more.stores; draw(); } }, more.stores ? '접기' : '모든 가게 보기'));
};

function draw() {
  if (!data) return;
  $('#when').textContent = `${time(data.now)} 기준, 1분마다 새로 받아요`;
  document.title = data.review.length ? `(${data.review.length}) 식권 지켜보기` : '식권 지켜보기';
  const page = $('#page'); page.className = '';
  page.replaceChildren(el('div', { class: 'col' }, review(), missed(), recent(), done()), el('div', { class: 'col' }, service(), uses(), stores()));
}

$('#again').addEventListener('click', () => { sure = null; load(); });
addEventListener('hashchange', () => load());
document.addEventListener('visibilitychange', () => { if (!document.hidden) load(true); });
setInterval(() => { if (!document.hidden && sure === null && !typing()) load(true); }, 60000); // 적는 동안에는 다시 그리지 않는다
load();
