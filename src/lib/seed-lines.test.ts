import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { buildSeed, type Entry } from '../../scripts/seed/build.ts';
import { isSeed, SEED_CAST, seedId, seedLine } from './seed-lines.ts';

test('each made-up villager has a line and a name the site accepts; a real account has none', () => {
  assert.equal(SEED_CAST.length, 15);
  for (const [i, c] of SEED_CAST.entries()) {
    assert.match(c.name.toLowerCase(), /^[a-z0-9_]{3,24}$/);
    assert.equal(seedLine(seedId(i + 1)), c.line);
  }
  assert.equal(seedLine('603c0306-20d6-4c79-a320-e395466bdb38'), null);
  assert.equal(isSeed('5eed0001-0000-4000-8000-000000000001'), false);
});

test('the conversations read: in order, in the past, replies to what came before, nobody reacting to themselves', () => {
  const files = readdirSync('scripts/seed').filter((f) => f.endsWith('.txt')).map((f) => readFileSync(`scripts/seed/${f}`, 'utf8'));
  // Every entry and Block they name, stood in.
  const entries: Entry[] = [], blocks: { game: string; key: string }[] = [], now = Date.parse('2026-12-24T20:00:00Z');
  for (const file of files) {
    for (const [, name] of file.matchAll(/#\[([^\]]+)\]/g)) for (const game of ['ocarina-of-time', 'fortunes-weave']) {
      const what = name.replace(/^(oot|fw):/, '');
      if (what.startsWith('block:')) blocks.push({ game, key: what.slice(6) });
      else if (!entries.some((e) => e.game === game && e.name === what.split('/').at(-1))) entries.push({ id: `e${entries.length}`, game, block: what.includes('/') ? what.split('/')[0] : 'x', name: what.split('/').at(-1)!, spoiler: false });
    }
    for (const [, game, spot] of file.matchAll(/\| (oot|fw)\/((?:card|block):[^|]+?) \|/g)) {
      const g = game === 'oot' ? 'ocarina-of-time' : 'fortunes-weave', [block, name] = spot.replace(/^\w+:/, '').split('/');
      if (!name) blocks.push({ game: g, key: block });
      else { const had = entries.find((e) => e.game === g && e.name === name); if (had) had.block = block; else entries.push({ id: `e${entries.length}`, game: g, block, name, spoiler: false }); }
    }
  }
  // The same name can be in two Blocks (Ganon and people): keep the Block a line asks for.
  const seed = buildSeed(files, { matt: 'matt', entries, blocks, card: 'card:1', now });
  // The chat about a real message of Matt's goes when that message does, and nothing else with it.
  const without = buildSeed(files, { matt: 'matt', entries, blocks, card: null, now });
  assert.deepEqual(without.messages, seed.messages.filter((m) => !m.key.startsWith('matt-card#')));
  assert.ok(without.messages.length < seed.messages.length && without.messages.every((m) => m.reply_id === null));
  assert.ok(seed.messages.length > 300);
  const place = new Map(seed.messages.map((m, i) => [m.key, i]));
  seed.messages.forEach((m, i) => {
    assert.ok(Date.parse(m.at) < now, `${m.key} is in the past`);
    if (i) assert.ok(m.at >= seed.messages[i - 1].at);
    for (const before of [m.reply, m.thread?.startsWith('@') ? m.thread.slice(1) : null]) if (before) assert.ok(place.get(before)! < i, `${m.key} comes after ${before}`);
    assert.ok(m.body.length > 0 && m.body.length < 4000);
  });
  for (const r of seed.reactions) assert.notEqual(seed.messages[place.get(r.key)!].author, r.profile);
  // Votes only where the site has them: taps on answers in a game's Help, agree or disagree on an opinion's post; one each.
  const opinions = ['game/story', 'game/builds', 'site/ideas', 'talk/blocks', 'talk/ideas'], said = (k: string) => seed.messages[place.get(k)!];
  for (const v of seed.votes) {
    const m = said(v.key), on = m.topic ? m : said(m.thread!.slice(1)), spot = `${on.scope}/${on.topic}`;
    assert.ok(m.topic ? opinions.includes(spot) : spot === 'game/help' && v.value === 1, `${v.key} can't be voted on`);
    assert.notEqual(m.author, v.profile);
  }
  assert.equal(new Set(seed.votes.map((v) => v.key + v.profile)).size, seed.votes.length);
  const answered = seed.answers.map((a) => said(a.key).thread!);
  assert.ok(answered.length >= 3 && new Set(answered).size === answered.length);
  for (const t of answered) assert.equal(said(t.slice(1)).topic, 'help');
  const counts = seed.messages.map((m) => seed.reactions.filter((r) => r.key === m.key).length);
  assert.ok(counts.filter((n) => n <= 2).length > counts.length * 0.75, 'most messages have two reactions at most');
});
