'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { Check, Hammer, Plus } from 'lucide-react';
import { asked } from '@/components/asked';
import { browserClient } from '@/lib/supabase/browser';
import { useVillager } from '@/components/useVillager';
import { SignInSheet } from '@/components/SignInPrompt';
import { askKey, askName, canAsk, wantWords, wantedOrder, type Wanted } from '@/lib/asks';

// "My game isn't here" turned into a start or an ask (Build 20, docs/home.md). When the search finds no game: "No app
// for <name> yet", with Start it (the start-a-game form, the name filled in) and Ask for it (one ask per player per
// game, 20261221000000_game_asks.sql). And Most wanted: the games asked for most, each with Start it.

const WANTED_CHANGED = 'village:wanted';
const wantedChanged = () => window.dispatchEvent(new Event(WANTED_CHANGED));
const startHref = (name: string) => `/start?name=${encodeURIComponent(askName(name))}`;

/** Where signing in from "Ask for it" comes back to: the front page, the search filled in, the ask sent. */
export function askReturn(name: string) {
  // The front page asked for by address (/?home=new, Build 37) is the one to come back to.
  const home = new URLSearchParams(window.location.search).get('home');
  return `/?${home ? `home=${encodeURIComponent(home)}&` : ''}q=${encodeURIComponent(askName(name))}&ask=1`;
}

/** The search found no game called `name`. `autoAsk`: back from signing in to ask, so ask now. */
export function NoGameYet({ name, autoAsk = false }: { name: string; autoAsk?: boolean }) {
  const me = useVillager();
  const clean = askName(name);
  const key = askKey(name);
  const ok = canAsk(name);
  const [asked, setAsked] = useState<boolean | null>(null);
  const [count, setCount] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');
  const [signIn, setSignIn] = useState(false);

  // Whether this player asked already, and how many did: once typing pauses, not on every key.
  useEffect(() => {
    const db = browserClient();
    if (!ok || !db || me === undefined) return;
    let gone = false;
    const t = setTimeout(async () => {
      const [c, mine] = await Promise.all([
        db.rpc('wanted_count', { game_name: clean }),
        me ? db.from('game_asks').select('name_key').eq('name_key', key).maybeSingle() : Promise.resolve({ data: null, error: null }),
      ]);
      if (gone) return;
      setCount(c.error ? null : Number(c.data) || 0);
      setAsked(Boolean(mine.data));
    }, 350);
    return () => { gone = true; clearTimeout(t); };
  }, [ok, clean, key, me]);

  const ask = async () => {
    if (!me) { setSignIn(true); return; }
    const db = browserClient();
    if (!db || busy) return;
    setBusy(true);
    setNote('');
    const { error } = await db.from('game_asks').insert({ name: clean });
    // Asked already (from another tab, say): that's fine, it still counts once.
    if (error && error.code !== '23505') {
      setNote(error.message.includes('already in Village') ? 'That game is already here: try its name another way.'
        : error.message.includes('Slow down') ? error.message : 'Couldn’t send that just now. Try again in a moment.');
      setBusy(false);
      return;
    }
    const c = await db.rpc('wanted_count', { game_name: clean });
    setCount(c.error ? null : Number(c.data) || 1);
    setAsked(true);
    setBusy(false);
    wantedChanged();
  };

  const takeBack = async () => {
    const db = browserClient();
    if (!db || !me || busy) return;
    setBusy(true);
    const { error } = await db.from('game_asks').delete().eq('name_key', key).eq('asker_id', me.id);
    if (!error) {
      setAsked(false);
      setCount((n) => (n ? n - 1 : 0));
      wantedChanged();
    }
    setBusy(false);
  };

  // Back from signing in to ask: ask once, as soon as we know who they are and that they haven't yet.
  const sent = useRef(false);
  useEffect(() => {
    if (!autoAsk || sent.current || !me || asked !== false) return;
    sent.current = true;
    void ask();
  }, [autoAsk, me, asked]); // eslint-disable-line react-hooks/exhaustive-deps -- once, when ready

  const said = asked && count ? `Asked. ${wantWords(count, clean)}.`
    : count ? `${wantWords(count, clean)}. Start it, or ask for it too.`
    : 'Start its app and build it with other players, or ask for it so builders know it’s wanted.';

  return (
    <div data-no-game className="surface rounded-2xl p-4 sm:p-5">
      <p className="font-display text-lg leading-tight sm:text-xl">No app for “{clean}” yet</p>
      <p data-ask-note aria-live="polite" className="mt-1 text-sm text-muted">{note || said}</p>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <Link href={startHref(clean)} className="btn-primary inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-sm font-bold">
          <Hammer size={15} aria-hidden="true" /> Start it
        </Link>
        {asked ? (
          <>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-card-2 px-4 py-2 text-sm font-bold text-ink">
              <Check size={15} strokeWidth={3} aria-hidden="true" /> Asked
            </span>
            <button type="button" onClick={takeBack} disabled={busy} className="px-2 py-2 text-sm text-muted underline hover:text-ink">Take it back</button>
          </>
        ) : (
          <button type="button" onClick={ask} disabled={busy || !ok}
            className="btn-quiet inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-sm font-bold disabled:opacity-60">
            <Plus size={15} aria-hidden="true" /> Ask for it
          </button>
        )}
      </div>
      {signIn && <SignInSheet next={askReturn(clean)} forWhat={`ask for ${clean}`} onClose={() => setSignIn(false)} />}
    </div>
  );
}

/**
 * Most wanted, under the gems: the games players asked for most, each with how many and Start it. About five, then
 * "See all". Read in the browser after the page shows (counts change with every ask); hidden while there are none.
 * `small`: below the new home's feed (Build 37).
 */
export function MostWanted({ small = false }: { small?: boolean }) {
  const [list, setList] = useState<Wanted[] | null>(null);
  const [all, setAll] = useState(false);
  useEffect(() => {
    const db = browserClient();
    if (!db) return;
    let gone = false;
    const load = async (changed?: Event) => {
      // Signed out, the first few are in the answer everyone gets (src/lib/asked.ts).
      const data = await (all ? db.rpc('wanted_games', { max_rows: 50 }).then((r) => r.data) : asked('wanted', {}, Boolean(changed)).catch(() => null));
      if (!gone) setList(((data ?? []) as Wanted[]).map((w) => ({ ...w, asks: Number(w.asks) || 0 })));
    };
    void load();
    window.addEventListener(WANTED_CHANGED, load);
    return () => { gone = true; window.removeEventListener(WANTED_CHANGED, load); };
  }, [all]);

  const shown = wantedOrder(list ?? [], all ? 50 : 5);
  if (!shown.length) return null;
  const more = !all && wantedOrder(list ?? [], 50).length > 5;
  return (
    <section className={small ? 'mt-8' : 'mt-14'} aria-labelledby="most-wanted">
      <h2 id="most-wanted" className={small ? 'font-display text-lg leading-tight' : 'font-display text-2xl leading-tight sm:text-3xl'}>Most wanted</h2>
      {!small && <p className="mt-1.5 max-w-2xl text-muted">Games players have asked for. Know one well? Start its app.</p>}
      <ol className={small ? 'mt-2 grid gap-1.5 sm:grid-cols-2' : 'mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-3'}>
        {shown.map((w) => (
          <li key={w.name_key} data-wanted className={'surface flex items-center gap-3 rounded-2xl ' + (small ? 'px-3 py-1.5 text-sm' : 'p-3')}>
            <span className="min-w-0 flex-1">
              <span className="block truncate font-bold leading-tight">{w.name}</span>
              <span data-asks={w.asks} className={'block text-muted ' + (small ? 'text-xs' : 'text-sm')}>{w.asks.toLocaleString('en-US')} {w.asks === 1 ? 'player wants it' : 'players want it'}</span>
            </span>
            <Link href={startHref(w.name)} aria-label={`Start ${w.name}`} className="btn-primary inline-flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-1.5 text-sm font-bold">
              <Hammer size={14} aria-hidden="true" /> Start it
            </Link>
          </li>
        ))}
      </ol>
      {more && <button type="button" onClick={() => setAll(true)} className="btn-quiet mt-3 rounded-full px-4 py-2 text-sm font-bold">See all</button>}
    </section>
  );
}
