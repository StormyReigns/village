import 'server-only';
import { Suspense } from 'react';
import { connection } from 'next/server';
import type { Metadata } from 'next';
import type { Game } from '@/data/games';
import type { Place } from './chat-data';
import { chatPreview } from './chat-preview';
import { pageCard } from './page-cards';
import { pageMeta } from './page-meta';

type Asked = Promise<Record<string, string | string[] | undefined>>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? null;

/** What a forum's page (its twin, chat-links.ts) says when its address names a chat (?chat=) or a message (?msg=); null when it's the forum itself. */
export async function chatMeta(place: Place, searchParams: Asked, game?: Game): Promise<Metadata | null> {
  const q = await searchParams, chat = one(q.chat), msg = one(q.msg);
  const says = chat || msg ? await chatPreview(place, chat, msg) : null;
  return says && pageMeta({
    title: `${says.title} · ${says.where}`, shared: says.title, line: `${says.where}: ${says.line}`, article: true, at: says.at, game,
    picture: says.message ? pageCard('chat', says.message) : game ? pageCard('g', game.id, 'forum') : pageCard(place.scope === 'talk' ? 'talk' : 'forum'),
  });
}

/** On a page that calls chatMeta: tells Next its title waits for the address, while the page itself is still sent ready-made. */
export const ReadsAddress = () => <Suspense fallback={null}><Waits /></Suspense>;
async function Waits() { await connection(); return null; }
