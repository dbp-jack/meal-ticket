// db.js: 제보 기록을 외부 DB(Neon)에 쌓는다. 한 번 쌓은 기록은 고치거나 지우지 못하게 DB에서 막는다
const { neon } = require('@neondatabase/serverless');

const SETUP = [
  `CREATE TABLE IF NOT EXISTS events (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    type TEXT NOT NULL CHECK (type IN ('report', 'cancel', 'mail')),
    store TEXT, ref BIGINT, who TEXT, via TEXT, day TEXT NOT NULL,
    at TIMESTAMPTZ NOT NULL DEFAULT now(), data JSONB NOT NULL)`,
  `CREATE UNIQUE INDEX IF NOT EXISTS events_cancel_once ON events (ref) WHERE type = 'cancel'`,
  `CREATE UNIQUE INDEX IF NOT EXISTS events_mail_once ON events ((data->>'claim')) WHERE type = 'mail'`,
  `CREATE OR REPLACE FUNCTION events_keep() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION '제보 기록은 고치거나 지울 수 없음'; END $$`,
  `CREATE OR REPLACE TRIGGER events_keep BEFORE UPDATE OR DELETE ON events FOR EACH ROW EXECUTE FUNCTION events_keep()`,
  `CREATE OR REPLACE TRIGGER events_stay BEFORE TRUNCATE ON events FOR EACH STATEMENT EXECUTE FUNCTION events_keep()`,
  // 날짜와 종류마다 쓴 횟수만 센다
  `CREATE TABLE IF NOT EXISTS counts (day TEXT NOT NULL, what TEXT NOT NULL, n INTEGER NOT NULL, last TIMESTAMPTZ NOT NULL DEFAULT now(), PRIMARY KEY (day, what))`,
  // 규칙이 못 읽은 말과 Solar가 읽은 뜻(got). 이름과 연락처를 지운 글만 담고 누가 적었는지는 담지 않는다
  `CREATE TABLE IF NOT EXISTS missed (kind TEXT NOT NULL, text TEXT NOT NULL, got JSONB, n INTEGER NOT NULL DEFAULT 1, last TIMESTAMPTZ NOT NULL DEFAULT now(), PRIMARY KEY (kind, text))`,
  // 사용자가 결제 결과를 직접 골라 보낸 말. 가게 이름, 사람 이름, 연락처를 지우고 담아 Solar에 예문으로 보여 준다
  `CREATE TABLE IF NOT EXISTS picks (text TEXT NOT NULL, result TEXT NOT NULL, n INTEGER NOT NULL DEFAULT 1, last TIMESTAMPTZ NOT NULL DEFAULT now(), PRIMARY KEY (text, result))`,
  // 배운 말과 그 뜻
  `CREATE TABLE IF NOT EXISTS lessons (word TEXT PRIMARY KEY, means TEXT NOT NULL, via TEXT NOT NULL, day TEXT NOT NULL)`,
];
const ALL = 'SELECT id, type, store, ref, who, via, day, at, data FROM events ORDER BY id';
const COUNT = 'INSERT INTO counts (day, what, n) VALUES ($1, $2, 1) ON CONFLICT (day, what) DO UPDATE SET n = counts.n + 1, last = now()';
const USED = 'SELECT day, what, n, last FROM counts WHERE day >= $1 ORDER BY day, what';
// 30일이 지났거나 500건이 넘는 오래된 말은 새 말을 담을 때 지운다
const MISS = `WITH old AS (DELETE FROM missed WHERE (kind, text) <> ($1, $2) AND (last < now() - interval '30 days' OR (kind, text) IN (SELECT kind, text FROM missed ORDER BY last DESC OFFSET 500)))
  INSERT INTO missed (kind, text) VALUES ($1, $2) ON CONFLICT (kind, text) DO UPDATE SET n = missed.n + 1, last = now() RETURNING got`;
const GOT = 'UPDATE missed SET got = $3::jsonb WHERE kind = $1 AND text = $2';
const MISSES = "SELECT kind, text, got, n, last FROM missed WHERE last >= now() - interval '30 days' ORDER BY last DESC LIMIT 500";
const PICK = `WITH old AS (DELETE FROM picks WHERE (text, result) <> ($1, $2) AND (last < now() - interval '30 days' OR (text, result) IN (SELECT text, result FROM picks ORDER BY last DESC OFFSET 500)))
  INSERT INTO picks (text, result) VALUES ($1, $2) ON CONFLICT (text, result) DO UPDATE SET n = picks.n + 1, last = now()`;
const PICKS = "SELECT text, result, n, last FROM picks WHERE last >= now() - interval '30 days' ORDER BY last DESC LIMIT 500";
const LEARN = 'INSERT INTO lessons (word, means, via, day) VALUES ($1, $2, $3, $4) ON CONFLICT (word) DO UPDATE SET means = EXCLUDED.means, via = EXCLUDED.via, day = EXCLUDED.day';
// 여러 줄을 한 문장으로 넣어서, 중간에 멈추면 하나도 저장되지 않는다
const ADD = `INSERT INTO events (type, store, ref, who, via, day, data)
  SELECT type, store, ref, who, via, day, coalesce(data, '{}')
  FROM jsonb_to_recordset($1::jsonb) AS t(type text, store text, ref bigint, who text, via text, day text, data jsonb)
  RETURNING id`;

// query(문장, 값)은 줄 목록을 돌려주고, setup(문장 목록)은 표를 만든다
function wrap({ query, setup }) {
  const run = async (q, v) => {
    try { return await query(q, v); }
    catch (e) {
      if (e.code !== '42P01') throw e; // 표가 아직 없으면 만들고 다시 한다
      try { await setup(SETUP); } catch (x) { if (!['23505', '42P07', '42710', 'XX000'].includes(x.code)) throw x; } // 거의 동시에 온 다른 요청이 먼저 만든 경우
      return query(q, v);
    }
  };
  return {
    all: async () => (await run(ALL, [])).map(r => ({ ...r, id: Number(r.id), ref: r.ref === null ? null : Number(r.ref) })),
    add: async list => (await run(ADD, [JSON.stringify(list)])).map(r => Number(r.id)),
    count: async (day, what) => { await run(COUNT, [day, what]); },
    used: async from => (await run(USED, [from])).map(r => ({ ...r, n: Number(r.n) })),
    miss: async (kind, text) => (await run(MISS, [kind, text]))[0].got || null, // 전에 Solar가 읽은 뜻이 있으면 돌려준다
    got: async (kind, text, x) => { await run(GOT, [kind, text, JSON.stringify(x)]); },
    misses: async () => (await run(MISSES, [])).map(r => ({ ...r, n: Number(r.n) })),
    doubt: async (kind, text, result) => { await run("UPDATE missed SET got = NULL WHERE kind = $1 AND text = $2 AND got->>'result' <> $3", [kind, text, result]); }, // 사용자가 다르게 골랐으면 전에 읽은 뜻을 버리고 다시 묻는다
    pick: async (text, result) => { await run(PICK, [text, result]); },
    picks: async () => (await run(PICKS, [])).map(r => ({ ...r, n: Number(r.n) })),
    unpick: async text => { await run('DELETE FROM picks WHERE text = $1', [text]); },
    drop: async (kind, text) => { await run('DELETE FROM missed WHERE kind = $1 AND text = $2', [kind, text]); },
    words: async () => run('SELECT word, means, via, day FROM lessons ORDER BY day DESC, word', []),
    learn: async x => { await run(LEARN, [x.word, x.means, x.via, x.day]); },
    forget: async word => { await run('DELETE FROM lessons WHERE word = $1', [word]); },
  };
}

function openDb(url) {
  const sql = neon(url);
  return wrap({ query: (q, v) => sql.query(q, v), setup: list => sql.transaction(list.map(q => sql.query(q))) });
}

module.exports = { openDb, wrap };
