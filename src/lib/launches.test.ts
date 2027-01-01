import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { launchedSince } from './launches.ts';

test('only a game still listed as being built, and launched since, is news', () => {
  const kept = [{ id: 'a', status: 'building' }, { id: 'b', status: 'building' }, { id: 'c', status: 'building' }, { id: 'd', status: 'building' }, { id: 'e', status: 'live' }];
  assert.deepEqual(launchedSince(kept, [{ id: 'a', status: 'live' }, { id: 'b', status: 'prelaunch' }, { id: 'c', status: 'draft' }, { id: 'd', status: 'archived' }, { id: 'e', status: 'live' }, { id: 'new', status: 'live' }]), ['a', 'b']);
  assert.deepEqual(launchedSince(kept, []), []);
});

// The database launches a game by itself when a voter's first change counts, or when a voter is chosen as a moderator
// (20270127000000_votes_that_count.sql, launch_waiting). Whoever did that is the one whose screen asks for the list again.
test('publishing and choosing a moderator both look for a launch', () => {
  const read = (f: string) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
  assert.match(/export async function appChanged[\s\S]*?\n}/.exec(read('app/actions.ts'))![0], /refreshLaunched\(/);
  assert.match(read('components/staff/ModTeam.tsx'), /'appoint_moderator'\) await launchesCheck\(/);
  for (const [f, call] of [['app/g/[game]/workshop/useWorkshop.ts', 'ship_draft'], ['app/g/[game]/workshop/useBatches.ts', 'ship_batch']]) assert.match(read(f).split(`rpc('${call}'`)[1].slice(0, 400), /await appChanged\(/, f);
});
