import { takeEarly } from '@/lib/early-chat';
import { SUPABASE_ANON_KEY } from './config';
import { asVisitor } from './plain-read';

// How the browser asks the database (browser.ts). The same question asked twice in the same moment is asked once: a chat
// and its thread panel both read its messages, and every part of a page asks who's signed in. And a question the page's
// HTML already asked is answered from that (src/lib/early-chat.ts). A signed-out visitor's reads go without asking the
// browser's permission first (plain-read.ts).

/** Two reads this close together are the same read. Longer, and the second may be asking because something changed. */
const TOGETHER_MS = 100;
const going = new Map<string, { at: number; answer: Promise<Response> }>();

export const sharedFetch: typeof fetch = (input, init) => {
  const url = typeof input === 'string' ? input : input instanceof URL ? input.href : null, method = (init?.method ?? 'GET').toUpperCase();
  // A write: whatever is read after it must be asked afresh.
  if (method !== 'GET' && method !== 'HEAD') going.clear();
  if (!url || method !== 'GET' || init?.signal || !/\/rest\/v1\/|\/auth\/v1\/user$/.test(url)) return fetch(input, init);
  const h = new Headers(init?.headers), name = [url, ...['authorization', 'accept', 'accept-profile', 'range', 'prefer'].map((k) => h.get(k))].join('\n');
  const now = performance.now(), had = going.get(name);
  if (had && now - had.at < TOGETHER_MS) return had.answer.then((r) => r.clone());
  const early = takeEarly(url);
  const ask = () => { const plain = asVisitor(url, h, SUPABASE_ANON_KEY); return plain ? fetch(plain.url, { ...init, headers: plain.headers }) : fetch(input, init); };
  const answer = early
    ? early.then((text) => (text === null ? ask() : new Response(text, { headers: { 'content-type': 'application/json' } })))
    : ask();
  going.set(name, { at: now, answer });
  const forget = () => { if (going.get(name)?.answer === answer) going.delete(name); };
  setTimeout(forget, TOGETHER_MS);
  answer.catch(forget);
  // The first answer is never read itself, so everyone can have a copy.
  return answer.then((r) => r.clone());
};
