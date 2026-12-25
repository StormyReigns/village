import { test } from 'node:test';
import assert from 'node:assert/strict';
import { gatherReports, reasonLabel, noticeBoardHref, reportHref, reportedThing, type ReportRow } from './reports.ts';

const row = (id: number, at: string, more: Partial<ReportRow> = {}): ReportRow => ({
  id, at, reason: 'rude', note: null, game_id: 'fw', reporter_id: null, reporter_name: null, can_act: true, message_id: null, draft_id: null, question_id: null,
  video_id: null, tier_placement_id: null, community_id: null, body: null, spoiler: false, hidden: false, attachments: null, author_id: null, author_name: null, ...more,
});

test('reports about one thing are one, newest first', () => {
  const got = gatherReports([row(1, '2026-12-24T10', { message_id: 5 }), row(2, '2026-12-24T12', { draft_id: 'd' }), row(3, '2026-12-24T14', { message_id: 5 })]);
  assert.deepEqual(got.map((g) => g.rows.map((r) => r.id)), [[3, 1], [2]]);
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
