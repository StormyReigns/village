// Run with: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CHAT_CAP, DECIDED_CAP, PAGE, newestRows, reviewDrafts, type Query, type Result } from './review-load.ts';

type Row = Record<string, unknown> & { id: string };

/** A stand-in for Supabase's query builder over rows in memory, answering at most PAGE rows a request,
 *  as the real database does. */
function fake(rows: Row[], log: string[] = []): () => Query<Row> {
  return () => {
    let out = [...rows];
    const orders: [string, boolean][] = [];
    let from = 0, to = Infinity;
    const q: Query<Row> = {
      in(c, vs) { out = out.filter((r) => vs.includes(String(r[c]))); return q; },
      not(c, op, v) { assert.equal(op, 'in'); const vs = v.slice(1, -1).split(','); out = out.filter((r) => !vs.includes(String(r[c]))); return q; },
      order(c, o) { orders.push([c, o?.ascending ?? true]); return q; },
      range(a, b) { from = a; to = b; return q; },
      limit(n) { to = from + n - 1; return q; },
      then<A, B>(ok?: ((r: Result<Row>) => A | PromiseLike<A>) | null, bad?: ((e: unknown) => B | PromiseLike<B>) | null) {
        out.sort((x, y) => {
          for (const [c, asc] of orders) { const d = String(x[c]).localeCompare(String(y[c])); if (d) return asc ? d : -d; }
          return 0;
        });
        const page = out.slice(from, Math.min(to + 1, from + PAGE));
        log.push(`${from}-${from + page.length}`);
        return Promise.resolve({ data: page, error: null }).then(ok, bad);
      },
    };
    return q;
  };
}

const day = (n: number) => new Date(Date.UTC(2026, 0, 1) + n * 3_600_000).toISOString();

test('an open Draft older than the newest 200 still shows in review (250 seeded)', async () => {
  // 250 Drafts, oldest first; the very oldest is still open, everything else is decided.
  const rows: Row[] = Array.from({ length: 250 }, (_, i) => ({ id: `d${String(i).padStart(3, '0')}`, created_at: day(i), status: i === 0 ? 'open' : 'stable' }));
  rows.push({ id: 'checking-old', created_at: day(1), status: 'checking' });
  const r = await reviewDrafts(fake(rows));
  assert.equal(r.error, null);
  const ids = r.data!.map((x) => x.id);
  assert.ok(ids.includes('d000'), 'the oldest open Draft is there');
  assert.ok(ids.includes('checking-old'), 'so is an old one being checked');
  assert.equal(ids.length, 2 + DECIDED_CAP, 'decided ones keep the cap of 200');
  assert.ok(ids.includes('d249') && !ids.includes('d010'), 'the decided ones are the newest');
  assert.equal(ids[0], 'd249', 'newest first');
});

test('every open Draft, past the 1000 rows one request returns', async () => {
  const rows: Row[] = Array.from({ length: 2300 }, (_, i) => ({ id: `o${String(i).padStart(4, '0')}`, created_at: day(i), status: 'open' }));
  const log: string[] = [];
  const r = await reviewDrafts(fake(rows, log));
  assert.equal(r.data!.length, 2300);
  assert.equal(new Set(r.data!.map((x) => x.id)).size, 2300, 'no row twice');
  assert.ok(log.length >= 3, `read in pages: ${log.join(', ')}`);
});

test('reactions past the cap keep the newest, handed back oldest first', async () => {
  const n = CHAT_CAP + 1500;
  const rows: Row[] = Array.from({ length: n }, (_, i) => ({ id: `r${i}`, created_at: day(i), message_id: String(i % 40), profile_id: `p${i}` }));
  const r = await newestRows(fake(rows), 'created_at', ['message_id', 'profile_id']);
  const ids = r.data!.map((x) => x.id);
  assert.equal(ids.length, CHAT_CAP);
  assert.equal(ids.at(-1), `r${n - 1}`, 'the newest reaction is kept');
  assert.ok(!ids.includes('r0'), 'the oldest are the ones cut');
  assert.equal(ids[0], `r${n - CHAT_CAP}`, 'oldest first, as the chat shows them');
});

test('a failed page is an error, not a short list', async () => {
  const broken = (): Query<Row> => {
    const q: Query<Row> = {
      in: () => q, not: () => q, order: () => q, range: () => q, limit: () => q,
      then: (ok, bad) => Promise.resolve<Result<Row>>({ data: null, error: { message: 'offline' } }).then(ok, bad),
    };
    return q;
  };
  const r = await reviewDrafts(broken);
  assert.deepEqual(r, { data: null, error: { message: 'offline' } });
});
