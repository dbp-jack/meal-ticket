// state.js: 쌓인 제보를 차례로 반영해 가게의 지금 상태를 만든다. 웹, 서버, 런치봇이 함께 쓴다
const State = ((R, N) => {
  const copy = x => JSON.parse(JSON.stringify(x));
  const plain = t => String(t || '').replace(/[^0-9a-z가-힣]/gi, '').toLowerCase();
  const josa = (w, a, b) => { const c = w.charCodeAt(w.length - 1) - 44032; return w + (c >= 0 && c < 11172 && c % 28 ? a : b); };
  const DONE = { ok: '비플페이 결제됨', no: '비플페이 결제 안 됨', check: '결제 여부는 모름' };
  const SAID = { ok: '결제됐어요', no: '결제 안 됐어요', check: '결제 여부는 몰라요' };
  // 문제를 알릴 때 고르는 이유: 누르는 말과 기록에 남는 말
  const WHY = { deny: ['안 받는다고 해요', '안 받는다고 함'], fail: ['결제 오류가 났어요', '결제 오류'], kiosk: ['키오스크에서 안 됐어요', '키오스크에서는 결제 안 됨'], shut: ['문을 닫았어요', '문을 닫음'], etc: ['그 밖의 이유예요', ''] };
  // 이유에 맞춰 결과를 정한다. 키오스크에서만 안 된 것은 가게가 안 된다는 뜻이 아니라서 결제 상태를 바꾸지 않는다
  const judge = x => { const why = x.result !== 'ok' && Object.keys(WHY).includes(x.why) ? x.why : null; return { result: why ? (why === 'kiosk' ? 'check' : 'no') : x.result, why }; };
  // 제보 하나를 한 줄로. 위치만 새로 알린 제보에는 결제 이야기를 적지 않는다
  const moved = x => Boolean(x.spot && x.spot !== 'yes');
  const tell = x => [x.why === 'kiosk' ? WHY.kiosk[0] : x.result === 'check' && moved(x) ? '' : SAID[x.result] + (x.why && WHY[x.why][1] ? ` (${WHY[x.why][1]})` : ''), moved(x) && '위치를 새로 알렸어요', x.menu, x.price && R.won(x.price)].filter(Boolean).join(', ');

  // 목록에 없던 가게. 종류를 모르면 이름으로 짐작한다. 종류가 비면 '카페'로 찾을 때 나오지 않는다
  const newStore = (id, x) => ({
    id, name: x.name, cat: x.cat || N.kind(x.name), status: 'check', last: '',
    addr: x.addr || '', lat: x.lat || null, lon: x.lon || null, check: x.lat ? '추정' : '모름',
    main: '', price: null, ref: null, menus: [], src: '교육생 제보', tags: [], alias: [], note: '',
    no: 0, log: [], fresh: true,
  });

  // 메뉴와 가격은 결제 결과와 따로 반영한다. 같은 메뉴는 새 제보로 바꾸고, 새 메뉴는 맨 앞에 더한다
  function addMenu(s, name, price, day) {
    if (price && (!R.priceOf(s) || (name && plain(s.main) === plain(name)))) s.price = price;
    if (!name) return;
    const core = t => plain(String(t).replace(/\((?:보통|기본)\)|\s*1인분$/, '')), old = s.menus.find(m => plain(m.name) === plain(name)) || s.menus.find(m => core(m.name) === core(name)); // '순대국'으로 알리면 '순대국(보통)'의 가격을 고친다
    if (!s.main) s.main = name;
    if (old && !price) return;
    s.menus = [{ name: old ? old.name : name, price: price || null, day }, ...s.menus.filter(m => m !== old)];
  }

  // '여기 맞나요?'의 답. 확인된 위치는 서로 다른 두 명이 같은 곳(50m 안)을 찍어야 바꾼다
  function addSpot(s, spot, who) {
    if (spot === 'yes') {
      if (s.lat && s.check === '추정') s.check = '확인';
      return;
    }
    if (!spot || !spot.lat) return;
    s.moves = s.moves || [];
    let m = s.moves.find(m => R.meters(m, spot) <= 50);
    if (!m) s.moves.push(m = { lat: spot.lat, lon: spot.lon, by: [] });
    if (!m.by.includes(who)) m.by.push(who);
    if (m.by.length >= (s.lat && s.check === '확인' ? 2 : 1)) Object.assign(s, { lat: m.lat, lon: m.lon, check: m.by.length > 1 ? '확인' : '추정' });
  }

  // 처음 상태에 취소하지 않은 제보를 차례로 넣는다. 그래서 취소하면 저절로 이전 상태로 돌아간다
  function replay(seed, events) {
    const stores = new Map(seed.map(s => [s.id, copy(s)]));
    const off = new Set(events.filter(e => e.type === 'cancel').map(e => e.ref));
    const said = new Map(), note = new Map();
    for (const e of events) {
      if (e.type !== 'report' || off.has(e.id)) continue;
      const x = e.data, fresh = !stores.has(e.store);
      if (fresh) {
        if (!x.shop) continue;
        stores.set(e.store, newStore(e.store, x.shop));
      }
      if (!said.has(e.store)) said.set(e.store, { ok: new Set(), no: new Set(), check: new Set() });
      const s = stores.get(e.store), by = said.get(e.store), before = s.status;
      if (x.review) { // 검토해서 정한 결과. 제보한 사람 수에는 넣지 않고, 이 뒤에 온 제보부터 다시 센다
        Object.assign(s, { status: x.result, mixed: false, okNew: 0, due: [] }, x.result === 'ok' && { no: 0 });
        by.ok.clear();
        if (x.result === 'ok') by.no.clear();
        s.log.push({ date: e.day, text: x.result === 'ok' ? '검토: 결제되는 곳으로 확인' : '검토: 결제 안 되는 곳으로 확인', res: x.result, id: e.id, via: e.via });
        note.set(e.id, { store: s.id, name: s.name, result: x.result, before, after: s.status });
        continue;
      }
      const dup = x.result !== 'check' && by[x.result].has(e.who);
      if (!dup) {
        Object.assign(s, R.reflect(s, x.result, e.day).after);
        s.log.pop();
        by[x.result].add(e.who);
        if (x.result === 'no') by.ok.clear();
        if (s.status === 'ok' && before !== 'ok') by.no.clear();
        // 검토를 기다리는 제보: 되던 곳이 안 됐거나, 안 되던 곳이 된다는 제보와 그 뒤에 온 것. 다시 결제 가능이 되면 비운다
        const turn = (x.result === 'no' && R.usable({ status: before })) || (x.result === 'ok' && before === 'no'), due = s.due || [];
        s.due = s.status === 'ok' ? [] : turn || (due.length && x.result !== 'check') ? [...due, e.id] : due;
      } else if (x.result === 'ok') s.last = e.day; // 같은 사람의 같은 제보는 날짜만 바꾼다
      addMenu(s, x.menu, x.price, e.day);
      addSpot(s, x.spot, e.who);
      const eat = [x.menu, x.price && R.won(x.price)].filter(Boolean).join(' ');
      s.log.push({ date: e.day, text: [x.why === 'kiosk' ? WHY.kiosk[1] : x.result === 'check' && moved(x) ? '' : DONE[x.result], x.why !== 'kiosk' && x.why && WHY[x.why][1], moved(x) && '위치를 새로 알림', eat].filter(Boolean).join(', '), res: x.result, id: e.id, via: e.via });
      note.set(e.id, { store: s.id, name: s.name, result: x.result, why: x.why, before: fresh ? null : before, after: s.status, dup, fresh, moved: moved(x), placed: !!s.lat });
    }
    return { stores: [...stores.values()], note };
  }

  // 밖으로 내보낼 때는 누가 보냈는지와 검토를 기다리는 제보 번호를 뺀다
  const open = stores => stores.map(({ due, moves, ...s }) => moves ? { ...s, moves: moves.map(({ by, ...m }) => ({ ...m, votes: by.length })) } : s);

  // 제보한 사람에게 보여 줄 말
  function say({ name, before, after, result, why, dup, fresh, moved, placed }) {
    const un = josa(name, '은', '는'), ul = josa(name, '을', '를'), i = josa(name, '이', '가');
    if (why === 'kiosk') return `키오스크에서는 원래 이 방법이 안 돼요. 카운터에서 결제해 보세요. ${name}의 결제 상태는 바꾸지 않았어요.`;
    if (dup) return '이미 알려 주신 내용이에요. 같은 사람의 제보는 한 번만 세요.';
    if (fresh) {
      if (after === 'one') return `${ul} 새로 추가하고 '가능 제보 1명'을 붙였어요. ${placed ? '지도와 추천에 바로 나와요.' : '위치를 알려 주면 지도에도 나와요.'}`;
      return `${ul} '${after === 'no' ? '결제 불가' : '확인 필요'}'로 추가했어요.`;
    }
    if (result === 'check' && moved) return `${name}의 위치를 기록했어요. 결제 여부는 바꾸지 않았어요.`;
    if (result === 'check') return `${name}에 메모로 남겼어요. 결제 여부는 바꾸지 않았어요.`;
    if (result === 'no') {
      if (before === 'no') return `${un} 이미 '결제 불가'로 올라 있어요. 안 된다고 알린 사람 수에 더했어요.`;
      if (after === 'no') return `${ul} '결제 불가'로 바꿨어요.`;
      return `${ul} '확인 필요'로 바꿨어요. 제보를 확인할 때까지 추천에서 뺄게요.`;
    }
    if (after === 'one') return `${name}에 '가능 제보 1명'을 붙여 바로 올렸어요. 한 명 더 됐다고 하면 '결제 가능'이 돼요.${placed ? '' : ' 위치를 아직 몰라서 지도에는 없어요. 지도에 찍어 주시면 바로 나와요.'}`;
    if (after === 'check') return `${un} 제보가 엇갈려서 '확인 필요'${before === 'no' ? '로 바꿨어요' : '예요'}. 한 명 더 됐다고 하면 다시 추천해요.`;
    return before === 'ok' ? `${name}의 마지막 결제 확인일을 오늘로 바꿨어요.` : `${i} '결제 가능'으로 바뀌었어요.`;
  }

  // 앞의 제보와 새로 적은 내용 비교. 메뉴와 가격을 안 적었으면 바꾸지 않는다는 뜻이다
  function compare(old, x) {
    const keep = old.result === x.result, now = { result: x.result, ...(keep && old.why && { why: old.why }), menu: x.menu || (keep && old.menu) || '', price: x.price || (keep && old.price) || null };
    return { same: keep && plain(now.menu) === plain(old.menu) && (now.price || null) === (old.price || null), now };
  }

  return { replay, open, say, tell, judge, compare, plain, josa, WHY };
})(typeof Rules === 'undefined' ? require('./rules.js') : Rules, typeof Names === 'undefined' ? require('./names.js') : Names);

if (typeof module !== 'undefined') module.exports = State;
