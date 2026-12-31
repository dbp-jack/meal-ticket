// 가게 정보 화면 — vStore(s, side)
const vStore = (s, side) => {
  const A = Food.of(s);
  const d = dOf(s);
  const k = s.status;
  const good = Rules.usable(s);
  const art = Food.ART[A] || Food.ART.plate;
  const bgGrad = art[0];

  // 1) hero
  const closeLabel = side ? '닫기' : '목록으로';
  const closeIcon = side ? 'close' : 'back';
  const rbClass = side ? 'rb r' : 'rb';

  let html = `<div class="hero" style="background:linear-gradient(165deg,${esc(bgGrad)})">
    <svg viewBox="0 0 96 96" aria-hidden="true"><use href="#f-${esc(A)}"/></svg>
    <button class="${rbClass}" data-act="close" aria-label="${esc(closeLabel)}">${icon(closeIcon)}</button>
  </div>`;

  // 2) dbody
  html += `<div class="dbody">`;

  // ── dh
  const walkSpan = d != null
    ? `<span>${icon('walk')}<b class="num">${esc(Rules.distText(d))}</b>${d === 0 ? '이에요' : ` 걸어서 약 ${Rules.walkMin(d)}분`}</span>`
    : `<span>${icon('pin')}위치 확인 중</span>`;

  html += `<div class="dh">
    ${chip(k)}
    <h2>${esc(s.name)}</h2>
    <p>${esc([s.cat, s.main].filter(Boolean).join(', '))}</p>
    <div class="meta">
      ${walkSpan}
      <span>${icon('clock')}${esc(Rules.when(s))}</span>
    </div>
  </div>`;

  // ── tk
  const tkCls = k;

  if (good) {
    const pSrc = s.price ?? s.ref ?? null; // 실제 숫자 값 (null 가능)
    const pText = Rules.priceText(s); // 표시용 문자열

    let big, small;
    if (pSrc != null) {
      big = pText;
      const pNum = s.price ?? s.ref;
      if (pNum < DATA.ticket) small = '식권 안에서 결제돼요';
      else if (pNum === DATA.ticket) small = '식권과 딱 맞아요';
      else small = `${Rules.won(pNum - DATA.ticket)}은 비플머니로 내요`;
    } else {
      big = '가격 미확인';
      small = '하루 12,000원까지예요';
    }

    html += `<div class="tk ${tkCls}">
      <div><small>오늘 식권 12,000원</small><b class="num">${esc(big)}</b></div>
      <span>${esc(small)}</span>
    </div>`;
  } else {
    // good이 아니면 이유를 먼저 알리고, 가까운 결제되는 곳 두 곳을 보여준다
    const [big, small] = k === 'no' ? ['식권이 안 돼요', `${s.no || 1}명이 안 된다고 알렸어요`] : ['아직 몰라요', Rules.zeroOnly(s) ? '제로페이는 돼요' : '가기 전에 물어보세요'];
    html += `<div class="tk ${tkCls}"><div><small>오늘 식권 12,000원</small><b class="num">${big}</b></div><span>${small}</span></div>`;
    const origin = d != null ? s : S.origin;
    const rec = Rules.recommend(DATA.stores, origin, { dist: 1000, words: [] });
    const topTwo = rec.top.slice(0, 2);
    html += `<section><h3>가까운 결제되는 곳</h3><div class="rows">`;
    for (const item of topTwo) {
      html += row(item.s, item.d);
    }
    html += `</div></section>`;
  }

  // ── 메뉴
  html += `<section><h3>메뉴</h3>`;
  if (s.menus && s.menus.length > 0) {
    html += `<div class="menus">`;
    const every = Rules.menuList(s), all = S.menus === s.id || every.length <= 7; // 많으면 여섯 개만 먼저 보여 준다
    for (const m of all ? every : every.slice(0, 6)) {
      const mKey = Food.pick(m.name, s.cat);
      const mThumb = Food.thumb(mKey, 'xs');
      let priceEl, extra = m.day ? `<small class="by">교육생 제보 ${esc(Rules.md(m.day))}</small>` : '';
      if (m.price != null) {
        const over = m.price - DATA.ticket;
        if (over > 0) {
          priceEl = `<b class="num">${esc(Rules.won(m.price))}</b>`;
          extra += `<small>식권을 넘는 ${esc(Rules.won(over))}은 비플머니로 내요</small>`;
        } else {
          priceEl = `<b class="num">${esc(Rules.won(m.price))}</b>`;
        }
      } else {
        priceEl = `<b class="num none">가격 미확인</b>`;
      }
      html += `<div>${mThumb}<span>${esc(m.name)}${extra}</span>${priceEl}</div>`;
    }
    html += `</div>`;
    if (every.length > 7) html += `<button class="btn s sub all more" data-act="allmenus" data-v="${s.id}" aria-expanded="${all}">${all ? '메뉴 접기' : `메뉴 ${every.length - 6}개 더 보기`}</button>`;
    html += `<p class="hint">${esc(s.src)} 기준이에요. 가게에서 다를 수 있어요.</p>`;
  } else {
    html += `<p class="hint">아직 확인한 메뉴가 없어요. 카카오맵에서 찾아볼 수 있어요.</p>`;
  }
  const mapQuery = encodeURIComponent((s.place ? '' : '독산동 ') + s.name);
  html += `<div class="links"><a href="https://map.kakao.com/link/search/${mapQuery}" target="_blank" rel="noopener">카카오맵에서 메뉴 보기</a></div></section>`;

  // ── 위치
  html += `<section><h3>위치</h3>`;
  if (d != null) {
    if (!side) {
      html += `<div class="mm" id="mini"></div>`;
    }
    const isEst = s.check === '추정';
    const adCls = isEst ? 'w' : '';
    const noteCls = isEst ? 'w' : 'g';
    const noteText = isEst ? (s.fresh || s.moves ? '교육생이 지도에 찍은 위치예요. 아직 확인하는 중이에요' : s.zero ? '공유 목록의 주소로 찾은 위치예요. 확인이 필요해요' : '같은 이름이 여러 곳이라 확인이 필요해요') : '위치를 확인했어요';
    html += `<div class="ad ${adCls}">${icon('pin')}<span>${esc(s.addr)}<small class="${noteCls}">${esc(noteText)}</small></span></div>`;
    if (isEst && k !== 'check') html += `<div class="links"><button data-act="wrongspot">위치가 달라요</button></div>`; // 확인이 필요한 곳은 제보할 때 위치도 묻는다
  } else {
    html += k === 'check' ? '<p class="hint">아직 정확한 위치를 몰라요. 다녀왔다면 제보로 알려 주세요.</p>' : '<p class="hint">아직 정확한 위치를 몰라요.</p><div class="links"><button data-act="wrongspot">지도에 위치 찍기</button></div>';
  }
  html += `</section>`;

  // ── 결제할 때 (good인 경우만)
  if (good) {
    html += `<section class="tipbox"><h3>결제할 때</h3><p>주문하기 전에 "비플페이 식권 되나요?"라고 물어보세요. 12,000원을 넘으면 넘는 금액은 비플머니로 같이 결제돼요. 키오스크에서는 이 방법이 안 돼요.</p></section>`;
  }

  // ── 비플페이 결제 경험: 내가 알린 내용, 그리고 지금 상태에 맞는 것만 묻기
  const my = Mine.of(s);
  if (my) {
    html += `<section class="did"><h3>내가 알린 내용</h3><p>${esc(Rules.md(my.day))}, ${esc(Mine.text(my))}</p><div class="two">
      <button class="btn sub" data-act="myundo" data-v="${my.id}">제보 취소</button>
      <button class="btn sub" data-act="myedit" data-v="${esc(s.id)}">고치기</button>
    </div></section>`;
  }
  if (!Mine.now(s)) html += askBox(s);

  // ── 결제 기록
  html += `<section><h3>결제 기록</h3><ol class="hist">`;
  if (s.log && s.log.length > 0) {
    const rev = [...s.log].reverse();
    for (const e of rev) {
      const t = e.text || '';
      const date = e.date ? Rules.md(e.date) : '';
      let cls = 'memo';
      if (e.res) cls = e.res;
      else if (t.includes('안 됨') || t.includes('안 됐')) cls = 'no';
      else if (t.includes('언급 없음')) cls = 'check';
      else if (t.includes('결제')) cls = 'ok';
      html += `<li class="${cls}"><time>${esc(date)}</time><span>${esc(t)}${e.via === '런치봇' ? '<small>런치봇으로 알림</small>' : ''}</span></li>`;
    }
  }
  html += `</ol>${s.log && s.log.length ? '' : '<p class="hint">아직 결제해 봤다는 기록이 없어요.</p>'}</section>`;

  // ── 참고
  if (s.note) {
    html += `<section><h3>참고</h3><p class="hint">${esc(s.note)}</p></section>`;
  }

  html += `</div>`; // dbody 끝

  // 3) foot (위치를 알면)
  if (d != null) {
    const oName = encodeURIComponent(S.origin.name);
    const sName = encodeURIComponent(s.name);
    const footCls = good ? 'btn' : 'btn sub';
    html += `<div class="foot"><a class="${footCls}" href="https://map.kakao.com/link/by/walk/${oName}/${S.origin.lat}/${S.origin.lon}/${sName}/${s.lat}/${s.lon}" target="_blank" rel="noopener">${icon('way')}카카오맵으로 길찾기</a></div>`;
  }

  return html;
};

/* 이미 결제되는 곳에는 됐는지 다시 묻지 않는다. 가 보니 안 됐을 때 알리는 단추만 둔다 */
const askBox = s => {
  const box = (title, text, buttons) => `<section class="did"><h3>${title}</h3><p>${text}</p>${buttons}</section>`;
  const say = (v, t) => `<button class="btn sub ${v}" data-act="quick" data-v="${v}">${icon(v)}${t}</button>`;
  if (Rules.usable(s)) return box('가 보니 결제가 안 됐나요?', '이미 결제되는 곳으로 올라 있어요. 안 됐을 때만 알려 주세요. 확인할 때까지 추천에서 뺄게요.', say('no', '결제가 안 됐어요'));
  if (s.status === 'no') return box('이제 결제되나요?', '안 된다고 알려진 곳이에요. 결제해 보고 됐을 때만 알려 주세요.', say('ok', '이제 결제돼요'));
  return box(s.mixed ? '제보를 확인하는 중이에요' : '비플페이로 결제해 봤나요?', s.mixed ? '됐다는 제보와 안 됐다는 제보가 모두 있어 추천에서 뺐어요. 결제해 봤다면 알려 주세요.' : Rules.zeroOnly(s) ? '제로페이는 되지만 비플페이도 되는지는 아직 몰라요. 결제해 봤다면 알려 주세요.' : '아직 결제되는지 몰라요. 결제해 봤다면 알려 주세요.', `<div class="two">${say('no', '안 됐어요')}${say('ok', '됐어요')}</div>`);
};
ACT.allmenus = v => { S.menus = S.menus === v ? '' : v; render(); };
ACT.quick = (v) => {
  if (typeof startReport === 'function') startReport(S.sel, v, true);
};
