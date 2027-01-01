import { test } from 'node:test';
import assert from 'node:assert/strict';
import { claim, hasSignIn, matchParties, shelfKey } from './shelf.ts';
import { calls, note, readUnsent, sent, settle } from './synced.ts';

const storage = (had: Record<string, unknown> = {}) => {
  const m = new Map(Object.entries(had).map(([k, v]) => [k, JSON.stringify(v)]));
  return {
    get length() { return m.size; }, key: (i: number) => [...m.keys()][i] ?? null, getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => { m.set(k, v); }, removeItem: (k: string) => { m.delete(k); },
    all: () => Object.fromEntries([...m].map(([k, v]) => [k, JSON.parse(v)])) as Record<string, unknown>,
  };
};
const T = 'village:g:ticks', U = `${T}-unsent`;

/** One device, as play-store.ts runs it: marks go on the shelf in use, and to the account when there's a signal. */
function device(accounts: Record<string, Set<string>>, had: Record<string, unknown> = {}) {
  const s = storage(had);
  let who: string | null = null;
  const list = (w = who) => JSON.parse(s.getItem(shelfKey(T, w)) ?? '[]') as string[];
  const unsent = (w: string) => readUnsent(JSON.parse(s.getItem(shelfKey(U, w)) ?? 'null'), list(w));
  const keep = (key: string, v: unknown) => s.setItem(key, JSON.stringify(v));
  const sync = (signal: boolean) => {
    if (!who || !signal) return;
    const { now, unsent: u } = settle(unsent(who), accounts[who]);
    keep(shelfKey(T, who), [...now]);
    for (const { add, drop } of calls(u, { add: 2, drop: 2 })) { add.forEach((x) => accounts[who!].add(x)); drop.forEach((x) => accounts[who!].delete(x)); }
    keep(shelfKey(U, who), sent(u, u.add, u.drop));
  };
  claim(s, null);
  return {
    s, screen: () => list().sort(), sync,
    in: (w: string, signal = true) => { claim(s, w); who = w; sync(signal); },
    out: () => { who = null; },
    mark: (id: string, on = true) => { const next = list().filter((x) => x !== id); keep(shelfKey(T, who), on ? [...next, id] : next); if (who) keep(shelfKey(U, who), note(unsent(who), id, on)); },
  };
}

test('someone else signs in: their own marks and the signed-out ones, and nothing of the first one’s', () => {
  const accounts = { a: new Set(['a-old', 'a-gone']), b: new Set(['b-old']) }, d = device(accounts);
  d.in('a');
  // No signal: what A changes waits.
  d.mark('a-new');
  d.mark('a-gone', false);
  d.out();
  assert.deepEqual(d.screen(), [], 'signed out, nothing of theirs is left on screen');
  d.mark('nobody');
  d.in('b');
  assert.deepEqual(d.screen(), ['b-old', 'nobody']);
  assert.deepEqual([...accounts.b].sort(), ['b-old', 'nobody']);
  assert.deepEqual([...accounts.a].sort(), ['a-gone', 'a-old'], 'A has been told nothing yet');
  d.out();
  assert.deepEqual(d.screen(), []);
  // A again: what waited is sent, the removal too, and B's never came along.
  d.in('a');
  assert.deepEqual(d.screen(), ['a-new', 'a-old']);
  assert.deepEqual([...accounts.a].sort(), ['a-new', 'a-old']);
});

test('two accounts, one device, every order of signing in, out, marking and losing the signal', () => {
  const steps = ['a', 'b', 'a, no signal', 'b, no signal', 'out', 'mark', 'unmark'] as const, most = 5;
  let runs = 0;
  const go = (order: (typeof steps)[number][]) => {
    if (order.length < most) { for (const x of steps) go([...order, x]); return; }
    runs++;
    const accounts = { a: new Set(['a0']), b: new Set(['b0']) } as Record<string, Set<string>>, d = device(accounts);
    let who: string | null = null, n = 0, loose: string[] = [], signal = true;
    // What each account should end with: their own, and whatever was marked signed out before they came.
    const want: Record<string, Set<string>> = { a: new Set(['a0']), b: new Set(['b0']) };
    for (const x of order) {
      if (x === 'out') { d.out(); who = null; assert.deepEqual(d.screen(), [...loose].sort(), order.join()); continue; }
      if (x === 'mark') { const id = `${who ?? 'nobody'}${++n}`; d.mark(id); if (who) want[who].add(id); else loose.push(id); continue; }
      if (x === 'unmark') { const id = d.screen()[0]; if (!id) continue; d.mark(id, false); if (who) want[who].delete(id); else loose = loose.filter((y) => y !== id); continue; }
      who = x[0]; signal = x.length === 1;
      for (const id of loose) want[who].add(id);
      loose = [];
      d.in(who, signal);
      if (signal) assert.deepEqual(d.screen(), [...want[who]].sort(), order.join());
      const other = who === 'a' ? 'b' : 'a';
      assert.ok(!d.screen().some((id) => id.startsWith(other)), order.join());
    }
    // Both back with a signal: each has all of theirs, and nothing of the other's.
    const first = loose;
    for (const w of ['a', 'b']) { d.in(w); if (w === 'a') first.forEach((id) => want.a.add(id)); assert.deepEqual([...accounts[w]].sort(), [...want[w]].sort(), order.join()); }
  };
  go([]);
  assert.equal(runs, steps.length ** most);
});

test('a device from before there were shelves: all it has goes to the first one to sign in, once', () => {
  const accounts = { a: new Set(['x']), b: new Set<string>() }, d = device(accounts, { [T]: ['x', 'y'] });
  assert.deepEqual(d.screen(), ['x', 'y']);
  d.in('a');
  assert.deepEqual([...accounts.a], ['x', 'y']);
  d.out();
  d.in('b');
  assert.deepEqual(d.screen(), []);
});

test('with a record of whose they were, they go to that one, whoever signs in', () => {
  const link = { a: 'i.x', b: 'u.y', an: 'X', bn: 'Y', run: '' };
  const had = { [T]: ['x', 'y'], [U]: { who: 'a', add: ['y'], drop: ['z'] }, 'village:g:links': [link], 'village:g:links-unsent': { who: 'a', first: true, add: [], drop: [] },
    'village:g:plan:p': { r: { party: ['u'], at: 5 } }, 'village:other:ticks': ['o'] };
  for (const who of ['b', null]) {
    const s = storage(had);
    claim(s, who);
    const now = s.all();
    assert.deepEqual([now[`${T}@a`], now[`${U}@a`]], [['x', 'y'], { add: ['y'], drop: ['z'] }]);
    // Not matched with the account yet: all of them are still to be sent.
    assert.deepEqual([now['village:g:links@a'], now['village:g:links-unsent@a']], [[link], { add: ['i.x|u.y|'], drop: [] }]);
    assert.deepEqual(now['village:g:plan:p@a'], { r: { party: ['u'], at: 5 } });
    assert.deepEqual([now[T], now[U], now['village:g:links'], now[`${T}@b`]], [undefined, undefined, undefined, undefined]);
    // Another game, with no record: the one who signs in, or nobody yet.
    assert.deepEqual(now[who ? 'village:other:ticks@b' : 'village:other:ticks'], ['o']);
  }
});

test('marked again signed out after it was taken away: it is theirs again', () => {
  const s = storage({ [T]: ['x'], [`${T}@a`]: ['k'], [`${U}@a`]: { add: [], drop: ['x'] } });
  claim(s, 'a');
  assert.deepEqual([s.all()[`${T}@a`], s.all()[`${U}@a`]], [['k', 'x'], { add: ['x'], drop: [] }]);
});

test('only marks, links and parties move, and twice is once', () => {
  const s = storage({ [T]: ['x'], 'village:g:prefs': { route: 'r' }, 'village:kept': 1, 'other:g:ticks': ['n'] });
  claim(s, 'a');
  const once = s.all();
  assert.deepEqual(Object.keys(once).sort(), ['other:g:ticks', 'village:g:prefs', 'village:kept', `${U}@a`, `${T}@a`].sort());
  claim(s, 'a');
  assert.deepEqual(s.all(), once);
});

test('parties: a signed-out one fills a run theirs has nothing in, and never takes the place of one', () => {
  const p = (...party: string[]) => ({ party, at: 9, out: true });
  const index = (members: string[]) => ({ members, items: {} });
  const s = storage({
    // A Planner can be called "party" too.
    'village:g:plan:party': { r1: p('new'), r2: p('other'), r3: { party: [], at: 9 } }, 'village:g:party': { href: '/g/g/p', byRoute: { r1: index(['u.new']), r2: index(['u.other']) } },
    'village:g:plan:party@a': { r2: { party: ['mine'], at: 1 } }, 'village:g:party@a': { href: '/g/g/p', byRoute: { r2: index(['u.mine']) } },
  });
  claim(s, 'a');
  const now = s.all();
  assert.deepEqual(now['village:g:plan:party@a'], { r1: p('new'), r2: { party: ['mine'], at: 1 } });
  assert.deepEqual(now['village:g:plan:party'], { r2: p('other') });
  assert.deepEqual((now['village:g:party@a'] as { byRoute: unknown }).byRoute, { r1: index(['u.new']), r2: index(['u.mine']) });
  assert.deepEqual((now['village:g:party'] as { byRoute: unknown }).byRoute, { r2: index(['u.other']) });
});

test('parties against the account: the newer counts, a signed-out one only where there is none', () => {
  const kept = (at: number, ...party: string[]) => ({ party, at }), out = (at: number, ...party: string[]) => ({ party, at, out: true as const });
  const has = (at: number, ...party: string[]) => ({ plan: kept(at, ...party), some: party.length > 0 });
  const r = matchParties({ newer: kept(9, 'h'), older: kept(1, 'h'), only: kept(1, 'h'), empty: kept(9), fills: out(9, 'h'), cleared: out(1, 'h'), extra: out(9, 'h') },
    { newer: has(5, 't'), older: has(5, 't'), there: has(5, 't'), cleared: has(5), extra: has(5, 't') });
  assert.deepEqual(r.now, { there: kept(5, 't'), newer: kept(9, 'h'), older: kept(5, 't'), only: kept(1, 'h'), empty: kept(9), fills: kept(9, 'h'), cleared: kept(1, 'h'), extra: kept(5, 't') });
  assert.deepEqual(r.send, ['newer', 'only', 'fills', 'cleared']);
  assert.deepEqual(r.back, { extra: out(9, 'h') });
});

test('a sign-in still in the browser is one, a half-made one is not', () => {
  for (const c of ['sb-abc-auth-token=base64-x', 'a=1; sb-127-auth-token.0=base64-x; b=2']) assert.equal(hasSignIn(c), true, c);
  for (const c of ['', 'a=1', 'sb-abc-auth-token=', 'sb-abc-auth-token-code-verifier=x', 'not-sb-abc-auth-token=x']) assert.equal(hasSignIn(c), false, c);
});
