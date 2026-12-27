import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cardFor, namesByWord } from './text-names.ts';

const names = namesByWord([
  { name: 'Red tall grass', href: '/h/red', in: ['Habitats'] },
  { name: 'Red Tall Grass', href: '/i/red', in: ['Items'] },
  { name: 'Machoke', href: '/p/machoke' },
]);
const red = names.get('red tall grass');

test('the word after a shared name picks its card', () => {
  assert.equal(cardFor(red, ' habitat to bring Scorbunny.'), '/h/red');
  assert.equal(cardFor(red, ' habitats'), '/h/red');
  assert.equal(cardFor(red, ' (habitat)'), '/h/red');
  assert.equal(cardFor(red, ' item, from the shop'), '/i/red');
});

test('without that word a shared name opens the last card, as before', () => {
  assert.equal(cardFor(red, ' to bring Scorbunny.'), '/i/red');
  assert.equal(cardFor(red, ''), '/i/red');
  assert.equal(cardFor(red, '. Habitat'), '/i/red');
  assert.equal(cardFor(red, ' habitational'), '/i/red');
});

test('a name only one card has ignores what follows', () => {
  assert.equal(cardFor(names.get('machoke'), ' habitat'), '/p/machoke');
  assert.equal(cardFor(undefined, ' habitat'), undefined);
});

test('two cards in the same Block stay with the last', () => {
  const two = namesByWord([{ name: 'Rose', href: '/1', in: ['Items'] }, { name: 'Rose', href: '/2', in: ['Items'] }]).get('rose');
  assert.equal(cardFor(two, ' item'), '/2');
});

test('titles in the plural are read in the singular', () => {
  const n = namesByWord([{ name: 'Scout', href: '/c', in: ['Classes'] }, { name: 'Scout', href: '/a', in: ['Abilities'] }]).get('scout');
  assert.equal(cardFor(n, ' class'), '/c');
  assert.equal(cardFor(n, ' ability'), '/a');
});
