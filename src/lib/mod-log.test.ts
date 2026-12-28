import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { LOG_WORDS, logHref, logParts } from './mod-log.ts';

const say = (action: string, target_name: string | null = 'Robin', subject: string | null = null) => logParts({ action, target_name, subject }).map((p) => p.text).join('');

test('every action the database logs has its words', () => {
  const sql = ['20270101000000_mod_team', '20270104000000_limit_settings'].map((f) => readFileSync(new URL(`../../supabase/migrations/${f}.sql`, import.meta.url), 'utf8')).join('\n');
  const kinds = /'((?:message|spoiler|poll|entry|draft|batch|report|question|video|community|tier_reason|post|best_answer|topic|game|settings|limits|page|block|discord|creator|staff_message|archmod|mod|mute|ban)_(?:note_)?(?:hidden|restored|marked|cleared|ended|removed|published|declined|reopened|handled|dismissed|merged|approved|pinned|unpinned|added|taken_down|launched|status_changed|changed|renamed|connected|noted|lifted|extended|kept|retracted)|creator_noted|muted|banned)'/g;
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

test('a line opens the message or the update it’s about', () => {
  assert.equal(logHref({ message_id: 7, draft_id: null, game_id: null }), '/forum?msg=7');
  assert.equal(logHref({ message_id: null, draft_id: 'd', game_id: 'oot' }), '/g/oot/workshop?draft=d');
  assert.equal(logHref({ message_id: null, draft_id: null, game_id: 'oot' }), undefined);
});
