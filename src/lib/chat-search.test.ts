// Run with: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { around, askHref, conversationsIn, markHits, NO_FILTERS, onlyMessages, peopleIn, placeCode, placeFromCode, searchArgs, toFound, wanted, type FoundRow } from './chat-search.ts';

const row = (more: Partial<FoundRow> = {}): FoundRow => ({
  id: '12', scope: 'game', game_id: 'oot', thread_key: 'post:10', about: 'Which boots first?', topic_key: 'help', topic_name: 'Help', body: 'The iron ones.',
  spoiler: false, best: false, answered: false, created_at: '2026-12-25T00:00:00Z', author_id: 'a', username: 'ana_1', display_name: 'Ana', ...more,
});
const shown = (p: { text: string; hit: boolean }[]) => p.map((x) => (x.hit ? `[${x.text}]` : x.text)).join('');
const name = () => 'Ocarina of Time';

test('what to look for: filler goes, and one letter is not enough', () => {
  assert.equal(wanted('How do I get Goliath?'), 'goliath');
  assert.equal(wanted(' x '), '');
  assert.equal(wanted('?!'), '');
  assert.equal(wanted('Pokémon'), 'pokemon');
  assert.equal(wanted('one two three four five six seven eight nine ten').split(' ').length, 8);
});

test('a reply: its path ends in its post, and it opens at that message', () => {
  const m = toFound(row())!;
  assert.deepEqual(m.path(name), ['Ocarina of Time', 'Help', 'Which boots first?']);
  assert.equal(m.href, '/g/oot/forum?chat=post:10&msg=12');
  assert.equal(m.title, null);
});

test('a post is its title and words; a spoiler has no words', () => {
  const m = toFound(row({ id: 10, body: 'Which boots first?\n\nI am stuck.' }))!;
  assert.deepEqual([m.title, m.body, m.path(name)], ['Which boots first?', 'I am stuck.', ['Ocarina of Time', 'Help']]);
  assert.equal(toFound(row({ id: 10, body: 'The ending', spoiler: true }))!.body, '');
});

test('the Workshop chat, the site forum, and somewhere no chat opens', () => {
  const main = toFound(row({ thread_key: null, about: null, topic_key: null }))!;
  assert.deepEqual([main.path(name), main.href], [['Ocarina of Time', 'Workshop chat'], '/g/oot/forum?chat=main&msg=12']);
  assert.deepEqual(toFound(row({ scope: 'site', game_id: null, topic_key: 'general', topic_name: 'General' }))!.path(name), ['Village forum', 'General', 'Which boots first?']);
  assert.equal(toFound(row({ scope: 'site', game_id: null, thread_key: null })), null);
});

test('matches are marked: half a word, another form, any accent; never the middle of a word', () => {
  assert.equal(shown(markHits('Behind the Waterfalls, by a fall', 'waterf')), 'Behind the [Waterfalls], by a fall');
  assert.equal(shown(markHits('One sword', 'swords')), 'One [sword]');
  assert.equal(shown(markHits("The giant's Pokémon", 'giants pokemon')), "The [giant's] [Pokémon]");
  assert.equal(shown(markHits('Nothing here', 'zelda')), 'Nothing here');
  assert.equal(markHits('Nothing here', '').map((p) => p.text).join(''), 'Nothing here');
});

test('a long message shows the part around its match', () => {
  const long = `${'Some words before it. '.repeat(20)}Then the goliath appears${' and more after'.repeat(30)}`;
  const line = shown(around(long, 'goliath'));
  assert.ok(line.startsWith('…') && line.includes('[goliath]') && line.endsWith('…') && line.length < 180, line);
  assert.equal(shown(around('goliath\n\nis big', 'goliath')), '[goliath] is big');
  assert.ok(shown(around('a'.repeat(100) + ' goliath', 'goliath')).includes('[goliath]'));
});

test('places, people, filters and what the database is asked', () => {
  for (const p of [{ scope: 'game', game: 'oot' }, { scope: 'site' }, { scope: 'talk' }] as const) assert.deepEqual(placeFromCode(placeCode(p)), p);
  assert.deepEqual(peopleIn([row(), row({ author_id: 'b', display_name: null }), row({ id: 13 })].map((r) => toFound(r)!)).map((p) => p.name), ['Ana', 'ana_1']);
  assert.equal(onlyMessages({ ...NO_FILTERS, only: 'oot' }), false);
  assert.equal(onlyMessages({ ...NO_FILTERS, from: 'a' }), true);
  assert.deepEqual(searchArgs('goliath', '', NO_FILTERS, ['oot']), { p_words: 'goliath', p_here: null, p_only: null, p_open: ['oot'], p_answered: false, p_things: false, p_from: null });
});

test('asking starts a Help post with the words in its title', () => {
  assert.equal(askHref({ scope: 'game', game: 'oot' }, ' where is  epona? '), '/g/oot/forum?topic=help&new=1&title=where%20is%20epona%3F');
  assert.equal(askHref({ scope: 'site' }, 'x'), '/forum?topic=general&new=1&title=x');
});

test('one row a conversation: the ones named by the words first, each landing where the words are', () => {
  const list = conversationsIn([
    row({ id: 31, body: 'The second cave, I think.' }), row({ id: 30, body: 'That cave? The second.' }),
    row({ id: 21, thread_key: 'post:20', about: 'Is the second cave worth it?', body: 'The second cave is.' }),
    row({ id: 20, thread_key: 'post:20', about: 'Is the second cave worth it?', body: 'Is the second cave worth it?\n\nI have one healer.', display_name: 'Fen' }),
    row({ id: 9, thread_key: null, about: null, topic_key: null, topic_name: null, body: 'second cave is done' }),
  ], 'second cave');
  assert.deepEqual(list.map((c) => [c.key, c.title, c.inTitle, c.hit.id]), [
    ['post:20', 'Is the second cave worth it?', true, 20], ['post:10', 'Which boots first?', false, 31], ['main', 'Workshop chat', false, 9]]);
  assert.equal(list[0].hit.author.name, 'Fen');
  // Half the words in the title isn't all of them.
  assert.equal(conversationsIn([row({ about: 'The second boots' })], 'second cave')[0].inTitle, false);
});
