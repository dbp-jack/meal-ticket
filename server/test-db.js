// test-db.js: 검사에 쓰는 기억 속 저장소. server/db.js와 함수 이름이 같고, 검사가 끝나면 사라진다
// 진짜 DB처럼 같은 취소와 같은 메일 자리는 두 번 받지 않는다
function memory(clock = () => new Date()) {
  const rows = [], counts = [], missed = [], words = [], picks = [], copy = l => l.map(x => ({ ...x })), at = () => clock().toISOString();
  const twice = () => { throw Object.assign(new Error('이미 있음'), { code: '23505' }); }, take = (l, f) => { const i = l.findIndex(f); if (i >= 0) l.splice(i, 1); };
  return { rows, counts, missed, picked: picks, lessons: words,
    all: async () => copy(rows),
    add: async list => {
      for (const x of list) if (rows.some(r => (x.type === 'cancel' && r.type === 'cancel' && r.ref === x.ref) || (x.type === 'mail' && x.data.claim && r.type === 'mail' && r.data.claim === x.data.claim))) twice();
      return list.map(x => { rows.push({ ref: null, store: null, who: null, via: null, at: at(), ...x, id: rows.length + 1 }); return rows.length; });
    },
    count: async (day, what) => { const c = counts.find(x => x.day === day && x.what === what); if (c) c.n++; else counts.push({ day, what, n: 1, last: at() }); },
    used: async from => counts.filter(c => c.day >= from),
    miss: async (kind, text) => { const x = missed.find(v => v.kind === kind && v.text === text); if (x) { x.n++; x.last = at(); return x.got; } missed.push({ kind, text, got: null, n: 1, last: at() }); return null; },
    got: async (kind, text, got) => { const x = missed.find(v => v.kind === kind && v.text === text); if (x) x.got = got; },
    misses: async () => copy(missed),
    doubt: async (kind, text, result) => { const x = missed.find(v => v.kind === kind && v.text === text); if (x && x.got && x.got.result !== result) x.got = null; },
    pick: async (text, result) => { const x = picks.find(v => v.text === text && v.result === result); if (x) { x.n++; x.last = at(); } else picks.push({ text, result, n: 1, last: at() }); },
    picks: async () => copy(picks).reverse(),
    unpick: async text => { for (let i = picks.length - 1; i >= 0; i--) if (picks[i].text === text) picks.splice(i, 1); },
    drop: async (kind, text) => take(missed, v => v.kind === kind && v.text === text),
    words: async () => copy(words),
    learn: async x => { take(words, v => v.word === x.word); words.push({ ...x }); },
    forget: async word => take(words, v => v.word === word) };
}

module.exports = { memory };
