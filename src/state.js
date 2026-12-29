// state.js: 쌓인 제보를 차례로 반영해 가게의 지금 상태를 만든다. 웹, 서버, 런치봇이 함께 쓴다
const State = (R => {
  const copy = x => JSON.parse(JSON.stringify(x));
  const plain = t => String(t || '').replace(/[^0-9a-z가-힣]/gi, '').toLowerCase();
  const josa = (w, a, b) => { const c = w.charCodeAt(w.length - 1) - 44032; return w + (c >= 0 && c < 11172 && c % 28 ? a : b); };
  const DONE = { ok: '비플페이 결제됨', no: '비플페이 결제 안 됨', check: '결제 여부는 모름' };

  // 목록에 없던 가게
  const newStore = (id, x) => ({
    id, name: x.name, cat: '', status: 'check', last: '',
    addr: x.addr || '', lat: x.lat || null, lon: x.lon || null, check: x.lat ? '추정' : '모름',
    main: '', price: null, ref: null, menus: [], src: '교육생 제보', tags: [], alias: [], note: '',
    no: 0, log: [], fresh: true,
  });

  // 메뉴와 가격은 결제 결과와 따로 반영한다. 같은 메뉴는 새 제보로 바꾸고, 새 메뉴는 맨 앞에 더한다
  function addMenu(s, name, price, day) {
    if (price && (!R.priceOf(s) || (name && plain(s.main) === plain(name)))) s.price = price;
    if (!name) return;
    const old = s.menus.find(m => plain(m.name) === plain(name));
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
      const dup = x.result !== 'check' && by[x.result].has(e.who);
      if (!dup) {
        Object.assign(s, R.reflect(s, x.result, e.day).after);
        s.log.pop();
        by[x.result].add(e.who);
        if (x.result === 'no') by.ok.clear();
        if (s.status === 'ok' && before !== 'ok') by.no.clear();
      } else if (x.result === 'ok') s.last = e.day; // 같은 사람의 같은 제보는 날짜만 바꾼다
      addMenu(s, x.menu, x.price, e.day);
      addSpot(s, x.spot, e.who);
      const eat = [x.menu, x.price && R.won(x.price)].filter(Boolean).join(' ');
      s.log.push({ date: e.day, text: [DONE[x.result], eat].filter(Boolean).join(', '), res: x.result, id: e.id, via: e.via });
      note.set(e.id, { store: s.id, name: s.name, result: x.result, before: fresh ? null : before, after: s.status, dup, fresh, placed: !!s.lat });
    }
    return { stores: [...stores.values()], note };
  }

  // 밖으로 내보낼 때는 누가 보냈는지를 뺀다
  const open = stores => stores.map(s => s.moves ? { ...s, moves: s.moves.map(({ by, ...m }) => ({ ...m, votes: by.length })) } : s);

  // 제보한 사람에게 보여 줄 말
  function say({ name, before, after, result, dup, fresh, placed }) {
    const un = josa(name, '은', '는'), ul = josa(name, '을', '를'), i = josa(name, '이', '가');
    if (dup) return '이미 알려 주신 내용이에요. 같은 사람의 제보는 한 번만 세요.';
    if (fresh) {
      if (after === 'one') return `${ul} 새로 추가하고 '가능 제보 1명'을 붙였어요. ${placed ? '지도와 추천에 바로 나와요.' : '위치를 알면 지도와 추천에도 나와요.'}`;
      return `${ul} '${after === 'no' ? '결제 불가' : '확인 필요'}'로 추가했어요.`;
    }
    if (result === 'check') return `${name}에 메모로 남겼어요. 결제 여부는 바꾸지 않았어요.`;
    if (result === 'no') {
      if (before === 'no') return `${un} 이미 '결제 불가'로 올라 있어요. 안 된다고 알린 사람 수에 더했어요.`;
      if (after === 'no') return `${ul} '결제 불가'로 바꿨어요.`;
      return `${un} 제보가 엇갈려서 '확인 필요'로 바꾸고 추천에서 뺐어요.`;
    }
    if (after === 'one') return `${name}에 '가능 제보 1명'을 붙였어요. 한 명 더 확인하면 '결제 가능'으로 바뀌어요.`;
    if (after === 'check') return `${un} 제보가 엇갈려서 '확인 필요'${before === 'no' ? '로 바꿨어요' : '예요'}. 한 명 더 됐다고 하면 다시 추천해요.`;
    return before === 'ok' ? `${name}의 마지막 결제 확인일을 오늘로 바꿨어요.` : `${i} '결제 가능'으로 바뀌었어요.`;
  }

  // 앞의 제보와 새로 적은 내용 비교. 메뉴와 가격을 안 적었으면 바꾸지 않는다는 뜻이다
  function compare(old, x) {
    const keep = old.result === x.result, now = { result: x.result, menu: x.menu || (keep && old.menu) || '', price: x.price || (keep && old.price) || null };
    return { same: keep && plain(now.menu) === plain(old.menu) && (now.price || null) === (old.price || null), now };
  }

  return { replay, open, say, compare, plain, josa };
})(typeof Rules === 'undefined' ? require('./rules.js') : Rules);

if (typeof module !== 'undefined') module.exports = State;
