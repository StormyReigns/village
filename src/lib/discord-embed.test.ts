// Run with: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EMBED_MAX_BYTES, discordEmbed, embedProblems, statGrid, updatedLine } from './discord-embed.ts';

const size = (o: unknown) => new TextEncoder().encode(JSON.stringify(o)).length;
const site = 'https://village-tawny-beta.vercel.app';

const base = {
  color: '#b81f4a',
  heading: 'Unit tiers · Fortune’s Weave',
  lines: ['**S** · Eshmel, Cai, Dietrich', '**A** · Tialla, Esmeralda', '1 list so far'],
  updatedAt: '2026-12-09T10:00:00Z',
  images: [{ url: `${site}/og/fortunes-weave/units/unit-tiers?v=abc1234`, description: 'The community tier list' }, { url: `${site}/p/eshmel.webp` }],
  buttons: [{ label: 'See latest in Village', url: `${site}/g/fortunes-weave/units/unit-tiers?v=abc1234` }, { label: 'Add your list', url: `${site}/g/fortunes-weave/units/unit-tiers?mine=unit-tiers` }],
};

test('an embed is one Container with text, pictures and link buttons, and passes the checks', () => {
  const e = discordEmbed(base) as { component: { type: number; accent_color: number; components: { type: number; content?: string }[] } };
  assert.deepEqual(embedProblems(e), []);
  assert.equal(e.component.type, 17);
  assert.equal(e.component.accent_color, 0xb81f4a);
  assert.deepEqual(e.component.components.map((c) => c.type), [10, 10, 10, 12, 1]);
  assert.match(e.component.components[0].content!, /^## Unit tiers/);
  assert.match(e.component.components[2].content!, /^-# Updated <t:\d+:R>$/);
});

test('a long embed is cut to fit under 3,000 bytes, keeping the card picture', () => {
  const long = { ...base, lines: Array.from({ length: 80 }, (_, i) => `**Tier ${i}** · ${'Théodora, '.repeat(8)}`), images: Array.from({ length: 12 }, (_, i) => ({ url: `${site}/p/${'x'.repeat(200)}${i}.png`, description: 'd'.repeat(300) })) };
  const e = discordEmbed(long);
  assert.ok(size(e) <= EMBED_MAX_BYTES, `${size(e)} bytes`);
  assert.deepEqual(embedProblems(e), []);
  const gallery = (e.component as { components: { type: number; items?: { media: { url: string } }[] }[] }).components.find((c) => c.type === 12)!;
  assert.ok(gallery.items!.length >= 1 && gallery.items!.length <= 4);
  assert.match(gallery.items![0].media.url, /x{200}0\.png$/);
});

test('the checks catch what Discord would reject', () => {
  const bad = { component: { type: 17, components: [
    { type: 10, content: 'hi', extra: 1 },
    { type: 1, components: [{ type: 2, style: 1, label: 'Go', custom_id: 'x' }] },
    { type: 3, options: [] },
    { type: 17, components: [] },
  ] } };
  const p = embedProblems(bad);
  assert.ok(p.some((x) => x.includes('"extra"')));
  assert.ok(p.some((x) => x.includes('style 5')));
  assert.ok(p.some((x) => x.includes('"custom_id"')));
  assert.ok(p.some((x) => x.includes("type 3 isn't allowed")));
  assert.ok(p.some((x) => x.includes('only be at the top')));
  assert.deepEqual(embedProblems({ components: [] }).slice(0, 1), ['the top level must be { component }']);
});

test('the date becomes a Discord timestamp that keeps ageing', () => {
  assert.equal(updatedLine('2026-12-12T00:00:00Z'), `-# Updated <t:${Date.parse('2026-12-12T00:00:00Z') / 1000}:R>`);
  assert.equal(updatedLine(null), '');
});

test('an entry: its portrait beside the heading, one block per answer, numbers in a grid, no card picture', () => {
  const e = discordEmbed({
    color: '#b81f4a', heading: 'Alexandra · Fortune’s Weave', line: 'Clan leader', lines: [], updatedAt: '2026-11-10T00:00:00Z', images: [],
    thumbnail: { url: `${site}/p/alexandra.webp`, description: 'Alexandra' },
    fields: [{ label: 'Recruit', lines: ['Cai: Support 2, Renown 7', 'Leda: Support 3, Renown 10'] }, { label: 'Joins', lines: ['Appears around 5/29.'] }],
    stats: { label: 'Stat Growths', items: [{ short: 'HP', value: 30 }, { short: 'STR', value: 35 }, { short: 'MAG', value: 5 }, { short: 'SPD', value: 55 }] },
    buttons: base.buttons,
  }) as { component: { components: { type: number; content?: string; accessory?: { type: number } }[] } };
  assert.deepEqual(embedProblems(e), []);
  const c = e.component.components;
  assert.deepEqual(c.map((x) => x.type), [9, 10, 10, 10, 10, 1]);
  assert.equal(c[0].accessory?.type, 11);
  assert.equal(c[1].content, '**Recruit**\n**Cai**: Support 2, Renown 7\n**Leda**: Support 3, Renown 10');
  assert.match(c[3].content!, /^\*\*Stat Growths\*\*\n```/);
});

test('numbers line up in the grid', () => {
  assert.equal(statGrid([{ short: 'HP', value: 30 }, { short: 'STR', value: 5 }, { short: 'MAG', value: 35 }, { short: 'SPD', value: 55 }]), '```\nHP  30   STR  5   MAG 35\nSPD 55\n```');
});

test('a long answer loses its last lines first, and says how many', () => {
  const e = discordEmbed({ ...base, images: [base.images[0]], fields: [{ label: 'Recruit', lines: Array.from({ length: 60 }, (_, i) => `Route ${i}: ${'Support 3, Renown 10 '.repeat(3)}`) }] });
  assert.ok(size(e) <= EMBED_MAX_BYTES);
  assert.deepEqual(embedProblems(e), []);
  assert.match(JSON.stringify(e), /\+\d+ more/);
});
