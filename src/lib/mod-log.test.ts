import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { LOG_WORDS, logActor, logHref, logParts, upFirst } from './mod-log.ts';

const say = (action: string, target_name: string | null = 'Robin', subject: string | null = null) => logParts({ action, target_name, subject }).map((p) => p.text).join('');

test('every action the database logs has its words', () => {
  const sql = ['20270101000000_mod_team', '20270104000000_limit_settings', '20270105000000_concerns', '20270110000000_video_ranking', '20270112000000_sheets', '20270120000000_video_back', '20270122000000_take_a_game_down', '20270123000000_put_back', '20270127000000_votes_that_count', '20270128000000_serious_reports'].map((f) => readFileSync(new URL(`../../supabase/migrations/${f}.sql`, import.meta.url), 'utf8')).join('\n');
  const kinds = /'((?:message|spoiler|poll|entry|draft|batch|report|question|video|community|tier_reason|post|best_answer|topic|game|settings|limits|page|block|discord|creator|staff_message|archmod|mod|mute|ban|concern|sheet|level|name)_(?:note_)?(?:given|taken|raised|reason|form|withdrawn|blurred|swapped|closed|hidden|restored|marked|cleared|ended|removed|published|declined|reopened|handled|dismissed|merged|approved|pinned|unpinned|added|taken_down|launched|status_changed|changed|renamed|connected|noted|lifted|extended|kept|retracted|put_back|undone|reset)|creator_noted|muted|banned)'/g;
  const logged = new Set([...sql.matchAll(kinds)].map((m) => m[1]));
  // The notice's type, not an action, happens to be named like one.
  assert.ok(logged.size >= 50, `${logged.size} found`);
  assert.deepEqual([...logged].filter((a) => !LOG_WORDS[a]), []);
  assert.deepEqual(Object.keys(LOG_WORDS).filter((a) => !logged.has(a)), []);
});

test('a line reads as a sentence, also without a name or for an action this copy doesn’t know', () => {
  assert.equal(say('banned'), 'banned Robin for 1 hour');
  assert.equal(say('ban_extended', 'Robin', '7 days'), 'extended the ban on Robin: 7 days');
  assert.equal(say('report_handled', 'Robin', 'rude'), 'handled a report about Robin: Rude or hurtful');
  assert.equal(say('message_hidden', null), 'hid a message by someone');
  assert.equal(say('something_new'), 'something new');
});

test('a concern nobody on staff raised or blurred never looks like somebody’s doing', () => {
  assert.equal(logActor({ action: 'concern_raised', actor: null, actor_name: null }), null);
  assert.equal(logActor({ action: 'concern_removed', actor: 'a', actor_name: 'Ana' }), 'Ana');
  assert.equal(logActor({ action: 'banned', actor: null, actor_name: null }), 'Someone who left');
  assert.equal(upFirst(say('concern_blurred', 'Robin', '3 people raised a concern')), 'Blurred a picture by Robin: 3 people raised a concern');
  assert.equal(say('concern_reason', null, 'mine'), 'a concern got its reason: This is my work');
});

test('a line opens the message or the update it’s about', () => {
  assert.equal(logHref({ message_id: 7, draft_id: null, game_id: null }), '/forum?msg=7');
  assert.equal(logHref({ message_id: null, draft_id: 'd', game_id: 'oot' }), '/g/oot/workshop?draft=d');
  assert.equal(logHref({ message_id: null, draft_id: null, game_id: 'oot' }), undefined);
});
