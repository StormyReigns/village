'use client';

import { useEffect, useRef } from 'react';

/** Public: it's in the page. Empty where the site has none, and then there's no check to do. */
export const CHECK_KEY = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY?.trim() ?? '';

/** `waiting`: still looking, or waiting for a tap. `broken`: it can't be drawn here. Else what the server needs to see. */
export type Check = 'waiting' | 'broken' | { token: string };

interface Turnstile { render(box: HTMLElement, o: Record<string, unknown>): string | undefined; remove(id: string): void }
const turnstile = () => (window as unknown as { turnstile?: Turnstile }).turnstile;

// From Cloudflare's own address, as they ask, and only once someone who isn't signed in opens the form.
let coming: Promise<void> | null = null;
const load = () => (coming ??= new Promise<void>((done, fail) => {
  if (turnstile()) { done(); return; }
  const s = document.createElement('script');
  s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
  s.async = true;
  s.onload = () => (turnstile() ? done() : fail(new Error('empty')));
  s.onerror = () => { s.remove(); fail(new Error('blocked')); };
  document.head.append(s);
}).catch((e) => { coming = null; throw e; }));

/** Cloudflare's check that a person is here; most people only see its tick. One is good for one form: a new `key` draws a new one. */
export function HumanCheck({ onChange }: { onChange: (c: Check) => void }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const at = box.current;
    if (!at) return;
    let id: string | undefined, gone = false;
    const say = (c: Check) => { if (!gone) onChange(c); };
    load().then(() => {
      if (gone) return;
      id = turnstile()?.render(at, {
        // It's never narrower than 300px, except in its small, square size.
        sitekey: CHECK_KEY, theme: 'light', size: at.clientWidth < 300 ? 'compact' : 'flexible',
        callback: (token: string) => say({ token }),
        'expired-callback': () => say('waiting'), 'timeout-callback': () => say('waiting'),
        'error-callback': () => { say('broken'); }, 'unsupported-callback': () => { say('broken'); },
      });
    }).catch(() => say('broken'));
    return () => { gone = true; if (id) turnstile()?.remove(id); };
  }, [onChange]);
  return <div ref={box} data-human-check className="min-h-[65px]" />;
}
