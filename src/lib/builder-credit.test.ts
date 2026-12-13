import { test } from 'node:test';
import assert from 'node:assert/strict';
import { builtByText, creditText, fitBuiltBy, marksText, rankTable, roleTitle, titleTip } from './builder-credit.ts';

test('a villager with no change in the app has no title, so just their name', () => {
  assert.equal(roleTitle({ changes: 0 }), null);
  assert.equal(roleTitle(undefined), null);
  assert.equal(creditText({ name: 'Kai' }, { changes: 0 }), 'Kai');
  assert.equal(titleTip({ changes: 0 }), '');
});

test('titles follow the role ladder, Keeper with stars', () => {
  assert.equal(roleTitle({ changes: 1 })?.name, 'Builder');
  assert.equal(roleTitle({ changes: 5 })?.name, 'Artisan');
  assert.equal(roleTitle({ changes: 15 })?.name, 'Architect');
  assert.equal(roleTitle({ changes: 40 })?.name, 'Keeper');
  assert.equal(roleTitle({ changes: 40 })?.stars, 0);
  assert.equal(roleTitle({ changes: 65 })?.stars, 1);
});

test('the tooltip says what the title means and what the next one takes', () => {
  assert.match(titleTip({ changes: 3 }), /^Builder: 3 changes in the app, across every game\. Next: Artisan at 5 \(2 to go\)\./);
  assert.match(titleTip({ changes: 10 }), /Next: Architect at 15 \(5 to go\)\. Architects can run Village Projects\./);
  assert.match(titleTip({ changes: 1 }), /^Builder: 1 change in the app/);
  assert.match(titleTip({ changes: 70 }), /Keeper, the top title: 70 changes .* 1 star, .* 20 more for the next star\./);
});

test('credit as words: name, title, Founding number or the Founder', () => {
  assert.equal(creditText({ name: 'Kai' }, { changes: 52, founding: 12 }), 'Kai · Keeper · FB #12');
  assert.equal(creditText({ name: 'Ana' }, { changes: 0, founding: 3 }), 'Ana · FB #3');
  assert.equal(creditText({ name: 'Matt', rank: { changes: 537, founder: true } }), 'Matt · Keeper · Founder');
  assert.equal(marksText({ changes: 2 }), 'Builder');
});

test('built by, as words for pictures', () => {
  const ranks: Record<string, { changes: number; founding?: number }> = { kai: { changes: 52, founding: 12 }, ben: { changes: 2 } };
  const rankOf = (p: { username?: string }) => ranks[p.username ?? ''];
  assert.equal(builtByText([{ name: 'Kai', username: 'kai' }], rankOf), 'Kai · Keeper · FB #12');
  assert.equal(builtByText([{ name: 'Kai', username: 'kai' }, { name: 'Ben', username: 'ben' }], rankOf), 'Kai (Keeper · FB #12) and Ben (Builder)');
  assert.equal(builtByText([{ name: 'Kai', username: 'kai' }, { name: 'Zed' }, { name: 'A' }, { name: 'B' }], rankOf), 'Kai (Keeper · FB #12), Zed and 2 more');
  assert.equal(builtByText([]), '');
});

test('built by words shorten to fit a share picture', () => {
  const ranks: Record<string, { changes: number; founding?: number }> = { kai: { changes: 52, founding: 12 }, ben: { changes: 2 } };
  const rankOf = (p: { username?: string }) => ranks[p.username ?? ''];
  const kai = { name: 'Kai', username: 'kai' }, ben = { name: 'Benedict Long', username: 'ben' };
  assert.equal(fitBuiltBy([kai], rankOf), 'Kai · Keeper · FB #12');
  assert.equal(fitBuiltBy([kai, ben], rankOf, 60), 'Kai (Keeper · FB #12) and Benedict Long (Builder)');
  assert.equal(fitBuiltBy([kai, ben], rankOf, 36), 'Kai (Keeper · FB #12) and 1 more');
  assert.equal(fitBuiltBy([kai, ben, { name: 'C' }, { name: 'D' }], rankOf, 36), 'Kai (Keeper · FB #12) and 3 more');
});

test('the rank table counts changes per author and adds the marks', () => {
  const t = rankTable([{ author_id: 'a', username: 'ana' }, { author_id: 'a', username: 'ana' }, { author_id: 'b' }], [['a', 7], ['c', 9]], ['b']);
  assert.deepEqual(t, { a: { changes: 2, username: 'ana', founding: 7 }, b: { changes: 1, founder: true }, c: { changes: 0, founding: 9 } });
});
