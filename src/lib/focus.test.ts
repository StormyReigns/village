import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { turn } from './focus.ts';

const first = (part: number) => ({ part, end: 'first' }), last = (part: number) => ({ part, end: 'last' });

test('Tab goes round inside a sheet', () => {
  assert.equal(turn([3], 0, true, false), null, 'more to come: the browser moves it');
  assert.deepEqual(turn([3], 0, false, false), first(0));
  assert.deepEqual(turn([3], 0, false, true), last(0));
});

test('from the page behind, it comes into the sheet', () => {
  assert.deepEqual(turn([3], -1, false, false), first(0));
  assert.deepEqual(turn([3], -1, false, true), last(0));
  assert.deepEqual(turn([3, 2], -1, false, false), first(0));
  assert.deepEqual(turn([3, 2], -1, false, true), last(1));
});

test('a video playing over the sheet is part of the round', () => {
  assert.deepEqual(turn([3, 1], 0, false, false), first(1));
  assert.deepEqual(turn([3, 1], 1, false, false), first(0));
  assert.deepEqual(turn([3, 1], 0, false, true), last(1));
  assert.deepEqual(turn([3, 1], 1, false, true), last(0));
});

test('a sheet with nothing to press keeps the keyboard', () => {
  assert.deepEqual(turn([0], 0, false, false), first(0));
  assert.deepEqual(turn([0, 0], 0, false, true), first(0));
  assert.deepEqual(turn([0, 2], -1, false, false), first(1));
});

test("an Overlay's Escape is its own: a sheet that also listens for the key says so, or stops it first", () => {
  const src = new URL('../', import.meta.url);
  // Theirs is heard first and stopped there, or closing twice is the same as once.
  const own = ['app/g/[game]/workshop/ChoiceList.tsx', 'app/g/[game]/workshop/EditorShell.tsx', 'app/g/[game]/workshop/chat/Lightbox.tsx', 'components/AccountButton.tsx',
    'components/app/CharacterCard.tsx', 'components/app/Walkthrough.tsx', 'components/chat/MessageMenu.tsx', 'components/chat/SearchSheet.tsx', 'components/concern/ConcernDesk.tsx',
    'components/SignInPrompt.tsx', 'components/sheets/SheetButton.tsx', 'components/world/PinPicker.tsx'];
  const both = (readdirSync(src, { recursive: true }) as string[]).map((f) => f.replaceAll('\\', '/')).filter((f) => f.endsWith('.tsx')).filter((f) => {
    const code = readFileSync(new URL(encodeURI(f), src), 'utf8');
    return code.includes('<Overlay') && !code.includes('escape={false}') && /addEventListener\('keydown'/.test(code) && code.includes("'Escape'");
  });
  assert.deepEqual(both.filter((f) => !own.includes(f)), []);
});
