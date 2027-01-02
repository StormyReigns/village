import { test } from 'node:test';
import assert from 'node:assert/strict';
import { gatherReports, HELP_LINE, isSerious, reasonLabel, reportThanks, SERIOUS, seriousNote, noticeBoardHref, reportHref, reportedThing, type ReportRow } from './reports.ts';

const row = (id: number, at: string, more: Partial<ReportRow> = {}): ReportRow => ({
  id, at, reason: 'rude', note: null, game_id: 'fw', reporter_id: null, reporter_name: null, can_act: true, message_id: null, draft_id: null, question_id: null,
  video_id: null, tier_placement_id: null, community_id: null, body: null, spoiler: false, hidden: false, attachments: null, author_id: null, author_name: null, ...more,
});

test('reports about one thing are one, newest first', () => {
  const got = gatherReports([row(1, '2026-12-24T10', { message_id: 5 }), row(2, '2026-12-24T12', { draft_id: 'd' }), row(3, '2026-12-24T14', { message_id: 5 })]);
  assert.deepEqual(got.map((g) => g.rows.map((r) => r.id)), [[3, 1], [2]]);
});

test('reports sent without an account come after villagers’, so many of them bury nothing', () => {
  const got = gatherReports([row(1, '2026-12-24T14', { message_id: 5, visitor: true }), row(2, '2026-12-24T10', { message_id: 6, visitor: false }), row(3, '2026-12-24T12', { message_id: 7, visitor: true, urgent: true })]);
  assert.deepEqual(got.map((g) => g.rows[0].id), [3, 2, 1]);
});

test('Open goes to the message itself, in a game or outside one', () => {
  assert.equal(reportHref(row(1, '', { message_id: 5 })), '/g/fw/forum?msg=5');
  assert.equal(reportHref(row(1, '', { message_id: 5, game_id: null })), '/forum?msg=5');
  assert.equal(reportHref(row(1, '', { draft_id: 'd' })), '/g/fw/workshop?draft=d');
  assert.equal(noticeBoardHref('fw'), '/g/fw/workshop?tab=notices');
  assert.equal(reportHref(row(1, '', { video_id: 'v' })), '/g/fw/workshop');
});

test('a reason and a thing in words', () => {
  assert.equal(reasonLabel('rude'), 'Rude or hurtful');
  assert.equal(reasonLabel('new-one'), 'Something else');
  assert.equal(reportedThing(row(1, '', { draft_id: 'd' })), 'update');
});

test('serious reasons come first, in their own words, and say who reads them', () => {
  const got = gatherReports([row(1, '2026-12-24T10', { message_id: 5, reason: 'child', urgent: true }), row(2, '2026-12-24T12', { message_id: 6 }), row(3, '2026-12-24T14', { message_id: 5, reason: 'spam', urgent: false })]);
  assert.deepEqual(got.map((g) => g.rows.map((r) => r.id)), [[1, 3], [2]]);
  assert.equal(reasonLabel('child'), 'A child’s safety');
  assert.deepEqual(SERIOUS.map((r) => isSerious(r.key)), [true, true, true, true]);
  assert.equal(seriousNote('spam', true), null);
  assert.match(seriousNote('private', true)!, /may be hidden until/);
  assert.doesNotMatch(seriousNote('private')!, /hidden/);
  assert.doesNotMatch(seriousNote('threat', true)!, /hidden/);
  assert.ok(reportThanks('self_harm').endsWith(HELP_LINE));
});

test('a reported villager opens their page', () => {
  const r = row(1, '', { profile_id: 'p', author_username: 'robin', game_id: null, reason: 'wrong' });
  assert.equal(reportHref(r), '/u/robin');
  assert.equal(reportedThing(r), 'villager');
  assert.equal(reasonLabel('wrong', true), 'Pretends to be someone else');
  assert.equal(gatherReports([r, row(2, '', { profile_id: 'q' })]).length, 2);
});
