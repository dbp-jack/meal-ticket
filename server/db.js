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
];
const ALL = 'SELECT id, type, store, ref, who, via, day, at, data FROM events ORDER BY id';
const COUNT = 'INSERT INTO counts (day, what, n) VALUES ($1, $2, 1) ON CONFLICT (day, what) DO UPDATE SET n = counts.n + 1, last = now()';
const USED = 'SELECT day, what, n, last FROM counts WHERE day >= $1 ORDER BY day, what';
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
      await setup(SETUP);
      return query(q, v);
    }
  };
  return {
    all: async () => (await run(ALL, [])).map(r => ({ ...r, id: Number(r.id), ref: r.ref === null ? null : Number(r.ref) })),
    add: async list => (await run(ADD, [JSON.stringify(list)])).map(r => Number(r.id)),
    count: async (day, what) => { await run(COUNT, [day, what]); },
    used: async from => (await run(USED, [from])).map(r => ({ ...r, n: Number(r.n) })),
  };
}

function openDb(url) {
  const sql = neon(url);
  return wrap({ query: (q, v) => sql.query(q, v), setup: list => sql.transaction(list.map(q => sql.query(q))) });
}

module.exports = { openDb, wrap };
