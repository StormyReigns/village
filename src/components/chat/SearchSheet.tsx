'use client';

import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { EyeOff, MessageCircleQuestion, Search, X } from 'lucide-react';
import { listed } from '@/data/games';
import { ago } from '@/app/g/[game]/workshop/chat/bits';
import { useGames } from '@/components/GamesProvider';
import { refLabel } from '@/components/forum/linked';
import { BestTag } from '@/components/forum/PostVotes';
import { Overlay } from '@/components/Overlay';
import { SITE, TALK } from '@/lib/chat-data';
import { around, askHref, markHits, NO_FILTERS, peopleIn, placeCode, placeFromCode, SEARCH, wanted, type Filters, type FoundMessage, type FoundThing, type KeptSearch, type Piece } from '@/lib/chat-search';
import { ownHosts, withoutOwnLinks } from '@/lib/links';
import { plainRefs } from '@/lib/refs';
import { knownName } from './people';
import { PickIcon } from './Picker';
import { useSearch } from './search';

const chip = 'inline-flex h-9 pointer-coarse:h-11 shrink-0 items-center whitespace-nowrap rounded-full px-3.5 text-sm! font-bold ring-1 ';
const chipOn = 'bg-(--forum-accent,var(--signal)) text-[#15171c] ring-(--forum-accent,var(--signal))', chipOff = 'bg-card text-ink ring-line hover:ring-ink';

/**
 * The one search (Build 41, docs/forums.md, "Search"): every chat's words, entries and Blocks. From a forum's line it starts
 * on that forum (`only`), from the chat home on everything, the place you're in (`here`) first. `onGo` closes it for a result,
 * with how it was left; given that back (`kept`), it opens the same.
 */
export default function SearchSheet({ here, only = '', kept, onClose, onGo }: { here: string; only?: string; kept?: KeptSearch; onClose: () => void; onGo: (href: string, kept: KeptSearch) => void }) {
  const games = useGames();
  const [typed, setTyped] = useState(kept?.typed ?? '');
  const [on, setOn] = useState<Filters>(kept?.on ?? { ...NO_FILTERS, only });
  const { q, chats: said, close: near, things, loading, keep } = useSearch(typed, here, on, Boolean(kept));
  const chats = typeof said === 'string' ? null : said, named = typeof things === 'string' ? null : things;
  const input = useRef<HTMLInputElement>(null), list = useRef<HTMLDivElement>(null);
  const name = (id: string) => games.find((g) => g.id === id)?.shortTitle ?? id;

  // Escape closes this, not the chat home under it.
  const closing = useRef(false);
  const close = () => { if (!closing.current) { closing.current = true; onClose(); } };
  const latest = useRef(close);
  useEffect(() => { latest.current = close; });
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && !e.defaultPrevented) { e.preventDefault(); latest.current(); } };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, []);

  // Who to pick from: whoever was in the results before one was picked.
  const [people, setPeople] = useState<{ id: string; name: string }[]>(kept?.people ?? []);
  const [seen, setSeen] = useState(chats);
  if (chats !== seen) { setSeen(chats); if (chats && !on.from) setPeople(peopleIn(chats)); }

  const shownGames = listed(games);
  const places = [...shownGames, ...games.filter((g) => g.id === here && !shownGames.includes(g))].map((g) => ({ code: g.id, name: g.shortTitle }))
    .concat([{ code: placeCode(SITE), name: 'Village forum' }, { code: placeCode(TALK), name: 'Village talk' }]);
  const offline = !loading && said === 'failed' && things === 'failed';
  const none = !loading && chats?.length === 0 && named && !named.entries.length && !named.blocks.length;
  // Nothing to show yet: no answer at all, or no chats and the rest still coming.
  const waiting = said === 'waiting' || (things === 'waiting' && !chats?.length);
  const filtered = JSON.stringify(on) !== JSON.stringify(NO_FILTERS);
  const askAt = askHref(placeFromCode(on.only || here || placeCode(SITE)), typed);

  // The groups showing all of theirs. A new search starts each short again.
  const [whole, setWhole] = useState<{ q: string; titles: string[] }>(() => ({ q: wanted(kept?.typed ?? ''), titles: kept?.whole ?? [] }));
  const titles = whole.q === q ? whole.titles : [];
  const all = (title: string) => ({ whole: titles.includes(title), onWhole: () => setWhole({ q, titles: [...titles, title] }) });

  // Back from a result: as far down as it was, once everything it was among is there, and the keyboard's focus on that result.
  const back = useRef(kept);
  const ready = chats !== null && things !== 'waiting';
  useLayoutEffect(() => {
    const was = back.current, el = list.current;
    if (!was || !el || !ready) return;
    back.current = undefined;
    el.scrollTop = was.top;
    [...el.querySelectorAll('a')].find((a) => a.getAttribute('href') === was.href)?.focus({ preventScroll: true });
  }, [ready]);

  const go = (href: string) => (e: React.MouseEvent) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    keep();
    onGo(href, { here, typed, on, people, whole: titles, top: e.currentTarget.closest('[data-search-results]')?.scrollTop ?? 0, href });
  };
  const messages = chats?.map((m) => <Message key={m.id} m={m} q={q} game={name} onClick={go(m.href)} />) ?? [];
  const thing = (t: FoundThing) => <Thing key={`${t.game}|${t.key}`} t={t} q={q} game={name(t.game)} onClick={go(t.href)} />;
  return (
    <Overlay plain onClose={close} className="flex items-stretch justify-center bg-ink/30 backdrop-blur-sm sm:items-start sm:p-6 sm:pt-[8dvh]">
      <div role="dialog" aria-modal="true" aria-label="Search" data-search-sheet onClick={(e) => e.stopPropagation()}
        className="rise surface pop flex h-dvh w-full flex-col overflow-hidden text-ink sm:h-[min(44rem,84dvh)] sm:max-w-2xl sm:rounded-2xl">
        <div className="flex items-center gap-1.5 py-2.5 pl-4 pr-2 pt-[max(0.625rem,env(safe-area-inset-top))]">
          <label className="flex h-11 min-w-0 flex-1 items-center gap-2.5 rounded-xl bg-card px-3 ring-1 ring-line focus-within:ring-2 focus-within:ring-signal">
            <Search size={17} aria-hidden="true" className="shrink-0 text-muted" />
            {/* Back from a result, no keyboard comes up over the others. */}
            <input ref={input} autoFocus={!kept} type="text" value={typed} onChange={(e) => setTyped(e.target.value)} maxLength={120} enterKeyHint="search" autoComplete="off"
              onKeyDown={(e) => { if (e.key === 'Enter') input.current?.blur(); }} aria-label="Search chats, entries and Blocks" placeholder="Search chats, entries and Blocks"
              className="min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-muted" />
          </label>
          <button type="button" onClick={close} aria-label="Close search" className="grid size-11 shrink-0 place-items-center rounded-full text-muted hover:bg-card-2 hover:text-ink"><X size={18} aria-hidden="true" /></button>
        </div>
        {/* All in view, on two rows on a phone. */}
        <div role="group" aria-label="Show only" className="flex flex-wrap gap-1.5 px-4 pb-3">
          <Pick label="Which forum or game" value={on.only} onChange={(only) => setOn({ ...on, only })} none="All of Village" options={places.map((p) => ({ value: p.code, label: p.name }))} />
          <button type="button" aria-pressed={on.answered} onClick={() => setOn({ ...on, answered: !on.answered })} className={chip + (on.answered ? chipOn : chipOff)}>Answered</button>
          <button type="button" aria-pressed={on.things} onClick={() => setOn({ ...on, things: !on.things })} className={chip + (on.things ? chipOn : chipOff)}>Has a card</button>
          {(people.length > 0 || on.from) && <Pick label="From" value={on.from} onChange={(from) => setOn({ ...on, from })} none="From someone" said="From " options={people.map((p) => ({ value: p.id, label: p.name }))} />}
        </div>
        {/* A finger on the results puts the phone's keyboard away, which would cover the last of them. */}
        <div ref={list} data-search-results onTouchMove={() => input.current?.blur()} aria-busy={Boolean(q) && (loading || waiting || things === 'waiting')} className="min-h-0 flex-1 overflow-y-auto overscroll-contain border-t border-line pb-[max(1rem,env(safe-area-inset-bottom))]">
          {!q ? <p className="px-6 py-10 text-center text-sm text-muted">Every chat, entry and Block, down to the replies. Someone may have asked already.</p>
            : offline ? <Missed>Couldn&apos;t reach the village just now. Check your connection and type again.</Missed>
            : waiting ? <div role="status" aria-label="Searching" className="grid gap-2 p-4">{[0, 1, 2].map((i) => <div key={i} className="shimmer h-14 rounded-xl" />)}</div>
            : none ? (
              <div role="status" className="grid justify-items-center gap-3 px-6 py-10 text-center">
                <p>Nothing found{filtered ? ' here' : ''}. Yours could be the question everyone finds next.</p>
                <Link href={askAt} onClick={go(askAt)} className="btn-primary inline-flex h-11 items-center gap-1.5 rounded-full px-5 text-sm font-bold"><MessageCircleQuestion size={16} aria-hidden="true" /> Ask in the forum</Link>
                {filtered && <button type="button" onClick={() => setOn(NO_FILTERS)} className="btn-quiet rounded-full px-4 py-2 text-sm font-bold">Search all of Village</button>}
              </div>
            ) : (
              <>
                {said === 'failed' && <Missed>Couldn&apos;t reach the chats just now. Type again to retry.</Missed>}
                <Group title={near ? 'Closest chats' : 'Chats'} rows={messages} {...all('Chats')}
                  note={near && <>No message has every word. These come closest, or <Link href={askAt} onClick={go(askAt)} className="font-bold text-ink underline underline-offset-2">ask in the forum</Link>.</>} />
                <Group title="Entries" rows={named?.entries.map(thing) ?? []} {...all('Entries')} />
                <Group title="Blocks" rows={named?.blocks.map(thing) ?? []} {...all('Blocks')} />
                {things === 'waiting' && <p role="status" className="px-4 py-3 text-sm text-muted">Looking for entries and Blocks…</p>}
                {things === 'failed' && <Missed>Couldn&apos;t reach entries and Blocks just now. Type again to retry.</Missed>}
              </>
            )}
        </div>
      </div>
    </Overlay>
  );
}

/** A chip that opens the device's own list. */
function Pick({ label, value, onChange, none, said = '', options }: { label: string; value: string; onChange: (v: string) => void; none: string; said?: string; options: { value: string; label: string }[] }) {
  return (
    <select aria-label={label} value={value} onChange={(e) => onChange(e.target.value)} className={chip + 'max-w-52 ' + (value ? chipOn : chipOff)}>
      <option value="">{none}</option>
      {options.map((o) => <option key={o.value} value={o.value}>{value === o.value ? said : ''}{o.label}</option>)}
    </select>
  );
}

const Missed = ({ children }: { children: ReactNode }) => <p role="status" className="m-4 rounded-2xl bg-berry-soft px-4 py-3 text-sm text-berry">{children}</p>;

function Group({ title, note, rows, whole, onWhole }: { title: string; note?: ReactNode; rows: ReactNode[]; whole: boolean; onWhole: () => void }) {
  if (!rows.length) return null;
  return (
    <section aria-label={title} className="border-b border-line last:border-b-0">
      <h3 className="px-4 pb-1 pt-3 font-display text-lg">{title}</h3>
      {note && <p className="px-4 pb-2 text-sm text-muted">{note}</p>}
      <ul aria-label={title}>{whole ? rows : rows.slice(0, SEARCH.show)}</ul>
      {!whole && rows.length > SEARCH.show && <button type="button" onClick={onWhole} className="block w-full px-4 py-3 text-left text-sm font-bold hover:bg-card-2 focus-visible:-outline-offset-2">Show all {rows.length}</button>}
    </section>
  );
}

const Marked = ({ pieces }: { pieces: Piece[] }) => pieces.map((p, i) => (p.hit ? <mark key={i} className="rounded-sm bg-signal/45 text-inherit">{p.text}</mark> : p.text));
const row = 'flex items-start gap-3 px-4 py-2.5 hover:bg-card-2 focus-visible:-outline-offset-2';

function Message({ m, q, game, onClick }: { m: FoundMessage; q: string; game: (id: string) => string; onClick: (e: React.MouseEvent) => void }) {
  const words = withoutOwnLinks(plainRefs(m.body, refLabel, (id) => knownName(id) ?? 'someone'), ownHosts());
  const tag = m.best ? 'Best answer' : m.title && m.answered ? 'Answered' : null;
  return (
    <li className="border-t border-line first:border-t-0">
      <Link href={m.href} onClick={onClick} data-found-message={m.id} className={row}>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-xs text-muted">{m.path(game).join(' › ')}</span>
          {m.title && <span className="block break-words font-bold"><Marked pieces={markHits(m.title, q)} /></span>}
          {m.spoiler ? <span className="inline-flex items-center gap-1 text-sm text-muted"><EyeOff size={13} aria-hidden="true" /> Spoilers inside</span>
            : <span className="line-clamp-2 break-words text-sm"><span className="text-muted">{m.author.name}{words ? ': ' : ''}</span><Marked pieces={around(words, q)} /></span>}
        </span>
        <span className="grid shrink-0 justify-items-end gap-1 pt-0.5 text-xs text-muted">
          <time dateTime={m.at}>{ago(m.at)}</time>
          {tag && <BestTag>{tag}</BestTag>}
        </span>
      </Link>
    </li>
  );
}

function Thing({ t, q, game, onClick }: { t: FoundThing; q: string; game: string; onClick: (e: React.MouseEvent) => void }) {
  return (
    <li className="border-t border-line first:border-t-0">
      <Link href={t.href} onClick={onClick} data-found-thing={t.key} className={row + ' items-center'}>
        <PickIcon thing={t} size={34} />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-xs text-muted">{[game, ...t.on].join(' › ')}</span>
          <span className="block truncate font-bold"><Marked pieces={markHits(t.name, q)} /></span>
        </span>
        <span className="shrink-0 rounded bg-card-2 px-1 text-xs font-bold text-muted ring-1 ring-line">{t.tag}</span>
      </Link>
    </li>
  );
}
