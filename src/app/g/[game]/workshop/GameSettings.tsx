'use client';

import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { FileText, ImagePlus, Info, Plus, Signpost, Trash2 } from 'lucide-react';
import type { Game } from '@/data/games';
import Link from 'next/link';
import { isArchMod, type Villager } from '@/components/useVillager';
import { Tip } from '@/components/Tip';
import { GameCover } from '@/components/GameCover';
import { BlockIcon, NavSymbol } from '@/components/Icon';
import { browserClient } from '@/lib/supabase/browser';
import { gamesChanged } from '@/app/actions';
import { LOOKS, lookOf } from '@/lib/game-looks';
import { changedSettings, PAGE_NAME_MAX, PAGE_SHORT_MAX, pageNamesProblem, renamedPages, routeKey, settingsContent, settingsOfRow, shortFor, type GameSettings, type NamedPage, type PathsRow } from '@/lib/game-settings';
import { MADE_BY_EXAMPLE, MADE_BY_MAX, tidyMadeBy } from '@/lib/made-by';
import type { Page, Route } from '@/data/pages';
import { RouteLine } from '@/components/app/HomeNext';
import { routeNoun } from '@/lib/kept';
import { EditorShell } from './EditorShell';
import { SymbolSetEditor } from './SymbolSet';
import { uploadPicture, type NewDraft } from './useWorkshop';
import { wordColor } from '@/lib/skins';

// A game's settings (docs/games.md, slice 4): its name, short name, platform, release date, kind, who made it, look, default skin
// (Build 53, docs/skins.md), cover and routes. The game's moderators save them; anyone else signed in sends them as a Draft for votes, checked again by
// ship_game (20261204000000). A route's key never changes and routes the game has can't be removed, since entries
// depend on them; they can be renamed, and new ones added. The wiki has its own editor (WikiCheck).
// The game's Pages are renamed here too (Build 49, 20261231950000_page_names.sql): a moderator's through rename_pages,
// anyone else's in the same Draft. A Page's address is its key, which a rename never touches, so every link still works.

// On its own: it brings the Fantasy skin's stylesheet, which the Workshop has no other use for.
const SkinPicker = lazy(() => import('./SkinPicker').then((m) => ({ default: m.SkinPicker })));

const box = 'w-full rounded-xl bg-card px-3 py-2 text-sm ring-1 ring-line outline-none focus:ring-2 focus:ring-signal';
const COLUMNS: Record<keyof GameSettings, string> = {
  title: 'title', shortTitle: 'short_title', platform: 'platform', releaseDate: 'release_date', genre: 'genre', madeBy: 'made_by', shade: 'shade', defaultSkin: 'default_skin', myMap: 'my_map', cover: 'cover', paths: 'paths', symbols: 'symbols',
};

/** A route as it's being edited: a new one gets its key when it's saved. */
type EditRoute = { key: string; label: string; note: string; isNew?: boolean };

export function GameSettingsEditor({ gameId, mod, me, postDraft, onSubmitted, onClose }: {
  gameId: string; mod: boolean; me: Villager | null | undefined;
  postDraft: (d: NewDraft) => Promise<{ error?: string; id?: string }>;
  onSubmitted: (draftId: string) => void;
  onClose: () => void;
}) {
  const router = useRouter();
  const [was, setWas] = useState<GameSettings | null>(null);
  const [s, setS] = useState<GameSettings | null>(null);
  const [routes, setRoutes] = useState<EditRoute[]>([]);
  const [question, setQuestion] = useState('');
  const [when, setWhen] = useState('');
  const [hasRoutes, setHasRoutes] = useState(false);
  const [wasPages, setWasPages] = useState<NamedPage[]>([]);
  const [pages, setPages] = useState<NamedPage[]>([]);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState<'save' | 'upload' | null>(null);
  const file = useRef<HTMLInputElement>(null);

  // The settings exactly as the database has them: what a Draft says it started from.
  useEffect(() => {
    const db = browserClient();
    if (!db) return;
    Promise.all([
      db.from('games').select('title, short_title, platform, release_date, genre, made_by, shade, default_skin, my_map, cover, paths, symbols').eq('id', gameId).maybeSingle(),
      db.from('app_pages').select('page_key, title, short, icon, tint').eq('game_id', gameId).order('position'),
    ]).then(([{ data }, named]) => {
      if (!data || named.error) { setNote("Couldn't load this game's settings."); return; }
      const row = settingsOfRow(data);
      const list = named.data.map((p) => ({ key: p.page_key as string, title: p.title as string, short: p.short as string, icon: p.icon as string, tint: p.tint as Page['tint'] }));
      setWasPages(list);
      setPages(list);
      setWas(row);
      setS(row);
      setHasRoutes(Boolean(row.paths));
      setQuestion(row.paths?.question ?? '');
      setWhen(row.paths?.when ?? '');
      setRoutes((row.paths?.options ?? []).map((o) => ({ ...o, note: o.note ?? '' })));
    });
  }, [gameId]);

  const paths = (): PathsRow | null => {
    if (!hasRoutes) return null;
    const taken = routes.filter((r) => !r.isNew).map((r) => r.key);
    return {
      question: question.trim(),
      ...(when.trim() ? { when: when.trim() } : {}),
      options: routes.map((r) => {
        const key = r.isNew ? routeKey(r.label, taken) : r.key;
        if (r.isNew) taken.push(key);
        return { key, label: r.label.trim(), note: r.note.trim() };
      }),
    };
  };
  const now: GameSettings | null = s && { ...s, title: s.title.trim(), shortTitle: s.shortTitle?.trim() || null, platform: s.platform?.trim() || null,
    genre: s.genre?.trim() || null, madeBy: tidyMadeBy(s.madeBy), paths: paths(), symbols: s.symbols?.map((x) => ({ ...x, name: x.name.trim() })) ?? null };
  const changes = was && now ? changedSettings(was, now) : {};
  const renamed = renamedPages(wasPages, pages);
  const dirty = Object.keys(changes).length > 0 || renamed.pages.length > 0;
  const set = (p: Partial<GameSettings>) => { if (s) setS({ ...s, ...p }); setNote(''); };
  const setPage = (i: number, p: Partial<NamedPage>) => { setPages(pages.map((x, j) => (j === i ? { ...x, ...p } : x))); setNote(''); };
  /** Its word in the bottom bar follows the name as it's typed; typed back to what it was, the word is too. */
  const namePage = (i: number, title: string) => {
    const w = wasPages[i];
    setPage(i, { title, short: title.trim() === w.title ? w.short : shortFor(title) });
  };

  const problem = () => {
    if (!now) return 'Still loading.';
    if (now.title.length < 2) return 'The game needs its name.';
    if ('shortTitle' in changes && !now.shortTitle) return 'Say what players call it.';
    if (now.madeBy?.length === 1) return 'Say who made it in full, or leave it empty.';
    if (now.symbols?.some((x) => !x.name)) return 'Every symbol needs a name.';
    if (now.paths) {
      if (!now.paths.question) return 'Routes need their question, like "Which house are you playing?".';
      if (now.paths.options.length < 2 || now.paths.options.some((o) => !o.label)) return 'Routes need two or more, each with a name.';
    }
    const names = pageNamesProblem(pages);
    if (names) return names;
    return dirty ? null : 'Change something first: these are the settings the game has now.';
  };

  const upload = async (f: File) => {
    if (!me) { setNote('Sign in first.'); return; }
    setBusy('upload');
    const res = await uploadPicture('guide-pictures', gameId, me.id, f, 1600);
    setBusy(null);
    if (typeof res === 'string') { setNote(res); return; }
    set({ cover: res.path });
  };

  const save = async () => {
    const p = problem();
    if (p) { setNote(p); return; }
    const db = browserClient();
    if (!db) return;
    setBusy('save');
    // The Pages first: a name someone else just took is refused, and nothing else is saved yet.
    if (renamed.pages.length) {
      const { error } = await db.rpc('rename_pages', { p_game: gameId, p_pages: renamed.pages, p_before: renamed.before });
      if (error) { setBusy(null); setNote(`Couldn't save: ${error.message}`); return; }
      const saved = pages.map((p) => ({ ...p, ...renamed.pages.find((x) => x.key === p.key) }));
      setWasPages(saved);
      setPages(saved);
    }
    const patch = Object.fromEntries(Object.entries(changes).map(([k, v]) => [COLUMNS[k as keyof GameSettings], v]));
    const { error } = Object.keys(patch).length ? await db.from('games').update(patch).eq('id', gameId) : { error: null };
    if (!error || renamed.pages.length) { await gamesChanged(gameId); router.refresh(); }
    setBusy(null);
    if (error) { setNote(`${renamed.pages.length ? 'The Page names are saved, the rest isn\'t' : "Couldn't save"}: ${error.message}`); return; }
    onClose();
  };

  const submit = async () => {
    const p = problem();
    if (p) { setNote(p); return; }
    setBusy('save');
    const content = settingsContent(was!, now!, renamed);
    const res = await postDraft({ blockKey: '@game', kind: 'opinion', title: content.name, content: content as never, source: '', theory: false, action: 'game' });
    setBusy(null);
    if (res.error || !res.id) { setNote(/action_check/.test(res.error ?? '') ? 'Suggesting game settings is almost ready: the database needs one more update.' : res.error ?? "Couldn't send it. Try again in a moment."); return; }
    onSubmitted(res.id);
  };

  const look = lookOf(now?.shade ?? null);
  const preview: Game | null = now && {
    id: gameId, title: now.title || 'Your game', shortTitle: now.shortTitle || now.title || 'Your game', platform: now.platform ?? '', releaseDate: now.releaseDate ?? '',
    status: 'live', hue: look.hue, genre: now.genre ?? '', shade: now.shade ?? undefined, cover: now.cover ?? undefined, popularity: 0,
  };

  return (
    <EditorShell
      label="Game settings"
      title="Game settings"
      titleExtra={
        <Tip explain text="The game's name, its Pages' names, date, kind, who made it, look, default skin, cover and routes. Moderators save them; anyone else sends them for votes.">
          <button type="button" aria-label="About game settings" className="grid size-7 place-items-center rounded-full text-muted hover:bg-card hover:text-ink"><Info size={17} aria-hidden="true" /></button>
        </Tip>
      }
      actions={!s ? undefined : mod ? (
        <button type="button" onClick={save} disabled={busy !== null} className="btn-primary rounded-full px-4 py-2 text-sm font-bold disabled:opacity-60">{busy === 'save' ? 'Saving…' : 'Save settings'}</button>
      ) : me ? (
        <button type="button" onClick={submit} disabled={busy !== null} className="btn-primary rounded-full px-4 py-2 text-sm font-bold disabled:opacity-60">
          {busy === 'save' ? 'Sending…' : 'Send'}
        </button>
      ) : undefined}
      note={note ? <p role="status" className="text-berry">{note}</p> : me === null ? <p className="text-muted">Sign in to suggest new settings for votes.</p> : undefined}
      onClose={onClose}
      dirty={dirty}
      onSaveDraft={onClose}
      onDiscard={onClose}
      draftHint="Game settings aren't kept as a draft. Close again to leave without saving."
      tint="slate"
      editor={!s ? <div className="h-64 animate-pulse rounded-2xl bg-card ring-1 ring-line" /> : (
        <div className="grid gap-4">
          {isArchMod(me) && <p className="text-sm text-muted">How much people can post here: <Link href={`/staff/settings?game=${gameId}`} className="font-bold text-ink underline underline-offset-2">this game’s limits</Link>.</p>}
          <label className="grid gap-1">
            <span className="text-sm font-bold">The game&apos;s full name</span>
            <input value={s.title} onChange={(e) => set({ title: e.target.value })} maxLength={120} className={box} />
          </label>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="grid gap-1">
              <span className="text-sm font-bold">What players call it</span>
              <input value={s.shortTitle ?? ''} onChange={(e) => set({ shortTitle: e.target.value })} maxLength={40} className={box} />
            </label>
            <label className="grid gap-1">
              <span className="text-sm font-bold">Played on</span>
              <input value={s.platform ?? ''} onChange={(e) => set({ platform: e.target.value })} maxLength={80} className={box} />
            </label>
            <label className="grid gap-1">
              <span className="text-sm font-bold">Comes out</span>
              <input type="date" value={s.releaseDate ?? ''} onChange={(e) => set({ releaseDate: e.target.value || null })} className={box} />
            </label>
            <label className="grid gap-1">
              <span className="text-sm font-bold">What kind of game it is</span>
              <input value={s.genre ?? ''} onChange={(e) => set({ genre: e.target.value })} maxLength={40} className={box} />
            </label>
          </div>
          <label className="grid gap-1">
            <span className="text-sm font-bold">Who made it <span className="font-normal text-muted">(optional)</span></span>
            <input value={s.madeBy ?? ''} onChange={(e) => set({ madeBy: e.target.value })} maxLength={MADE_BY_MAX} placeholder={MADE_BY_EXAMPLE} className={box} />
          </label>
          {pages.length > 0 && (
            <section aria-labelledby="page-names-title" className="grid grid-cols-[minmax(0,1fr)] gap-2 rounded-2xl bg-card p-3 ring-1 ring-line">
              <h3 id="page-names-title" className="flex items-center gap-1.5 font-bold"><FileText size={15} aria-hidden="true" /> Pages</h3>
              <p className="text-sm text-muted">Rename a Page here. Links to it keep working.</p>
              <div aria-hidden="true" className="flex gap-2 pl-7 text-xs font-bold text-muted"><span className="flex-1">Name</span><span className="w-28 shrink-0">Phone bar</span></div>
              <ul className="grid gap-2">
                {pages.map((p, i) => (
                  <li key={p.key} className="flex items-center gap-2">
                    <BlockIcon name={p.icon} size={20} className="shrink-0" style={{ color: wordColor(`var(--${p.tint})`) }} />
                    <input value={p.title} onChange={(e) => namePage(i, e.target.value)} maxLength={PAGE_NAME_MAX} aria-label={`Name of the ${wasPages[i].title} Page`} className={box + ' min-w-0 flex-1'} />
                    <input value={p.short} onChange={(e) => setPage(i, { short: e.target.value })} maxLength={PAGE_SHORT_MAX} placeholder={shortFor(p.title)}
                      aria-label={`${wasPages[i].title} in the phone bar`} className={box + ' max-w-28 shrink-0'} />
                  </li>
                ))}
              </ul>
            </section>
          )}
          <fieldset className="grid gap-2">
            <legend className="mb-1 text-sm font-bold">Closest look <span className="font-normal text-muted">(it shades the app&apos;s colors)</span></legend>
            <div className="flex flex-wrap gap-1.5">
              {LOOKS.map((l) => (
                <Tip key={l.shade} bare text={l.hint}><button type="button" onClick={() => set({ shade: l.shade })} aria-pressed={look.shade === l.shade}
                  className={'rounded-full px-3 py-1.5 text-sm font-bold ring-1 ' + (look.shade === l.shade ? 'bg-signal ring-signal' : 'bg-card ring-line hover:ring-ink')}>{l.label}</button></Tip>
              ))}
            </div>
          </fieldset>

          <Suspense fallback={<div className="shimmer h-44 rounded-2xl" />}>
            <SkinPicker value={s.defaultSkin ?? 'clean'} color={look.hue} onPick={(id) => set({ defaultSkin: id === 'clean' ? null : id })} />
          </Suspense>

          <label className="flex cursor-pointer items-start gap-3 rounded-2xl bg-card p-3 ring-1 ring-line">
            <input type="checkbox" checked={s.myMap} onChange={(e) => set({ myMap: e.target.checked })} className="mt-1 size-4 accent-[var(--ink)]" />
            <span>
              <span className="block font-bold">My map</span>
              <span className="block text-sm text-muted">For a game where everyone&apos;s world is different. Each player can lay out their own map, beside the community one.</span>
            </span>
          </label>

          <section className="grid gap-2 rounded-2xl bg-card p-3 ring-1 ring-line">
            <h3 className="font-bold">Cover picture</h3>
            <p className="text-sm text-muted">Wide, like a banner (16:9). The game&apos;s own key art is fine; say where it&apos;s from in the chat.</p>
            <input ref={file} type="file" accept="image/png,image/jpeg,image/webp" className="hidden"
              onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void upload(f); }} />
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={() => file.current?.click()} disabled={busy !== null || !me}
                className="inline-flex items-center gap-1.5 rounded-full bg-card px-3 py-1.5 text-sm font-bold ring-1 ring-line hover:ring-ink disabled:opacity-60">
                <ImagePlus size={15} aria-hidden="true" /> {busy === 'upload' ? 'Uploading…' : s.cover ? 'Replace the cover' : 'Upload a cover'}
              </button>
              {s.cover && <button type="button" onClick={() => set({ cover: null })} className="rounded-full px-3 py-1.5 text-sm font-bold text-muted hover:text-berry">No cover</button>}
            </div>
          </section>

          <section className="grid gap-2 rounded-2xl bg-card p-3 ring-1 ring-line">
            <h3 className="flex items-center gap-1.5 font-bold"><Signpost size={15} aria-hidden="true" /> Routes</h3>
            {!hasRoutes ? (
              <>
                <p className="text-sm text-muted">For a game where players pick a path that changes what happens (a house, a lord, a faction). Players choose theirs, and the app shows what fits it.</p>
                <button type="button" onClick={() => { setHasRoutes(true); setRoutes([{ key: '', label: '', note: '', isNew: true }, { key: '', label: '', note: '', isNew: true }]); }}
                  className="inline-flex w-fit items-center gap-1.5 rounded-full bg-card px-3 py-1.5 text-sm font-bold ring-1 ring-line hover:ring-ink">
                  <Plus size={15} aria-hidden="true" /> This game has routes
                </button>
              </>
            ) : (
              <>
                <label className="grid gap-1">
                  <span className="text-sm font-bold">The question players answer</span>
                  <input value={question} onChange={(e) => { setQuestion(e.target.value); setNote(''); }} maxLength={120} placeholder="Which house are you playing?" className={box} />
                </label>
                <label className="grid gap-1">
                  <span className="text-sm font-bold">When players choose <span className="font-normal text-muted">(optional)</span></span>
                  <input value={when} onChange={(e) => { setWhen(e.target.value); setNote(''); }} maxLength={120} placeholder="You choose in Chapter 3" className={box} />
                  <span className="text-xs text-muted">Shown under the question on the app&apos;s home, so a new player knows they can wait.</span>
                </label>
                <ul className="grid gap-2">
                  {routes.map((r, i) => (
                    <li key={i} className="flex flex-wrap items-center gap-2">
                      <input value={r.label} onChange={(e) => setRoutes(routes.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)))} maxLength={40}
                        placeholder="Name" aria-label="Route name" className={box + ' w-auto min-w-0 flex-1'} />
                      <input value={r.note} onChange={(e) => setRoutes(routes.map((x, j) => (j === i ? { ...x, note: e.target.value } : x)))} maxLength={80}
                        placeholder="A short note (optional)" aria-label="Route note" className={box + ' w-auto min-w-0 flex-[2]'} />
                      {r.isNew ? (
                        <button type="button" onClick={() => setRoutes(routes.filter((_, j) => j !== i))} aria-label={`Remove ${r.label || 'this route'}`}
                          className="grid size-8 place-items-center rounded-full text-muted hover:bg-card-2 hover:text-berry"><Trash2 size={15} aria-hidden="true" /></button>
                      ) : <Tip bare text="Entries depend on this route, so it stays. Rename it instead."><span className="size-8" /></Tip>}
                    </li>
                  ))}
                </ul>
                <div className="flex flex-wrap items-center gap-2">
                  {routes.length < 8 && (
                    <button type="button" onClick={() => setRoutes([...routes, { key: '', label: '', note: '', isNew: true }])}
                      className="inline-flex items-center gap-1.5 rounded-full bg-card px-3 py-1.5 text-sm font-bold ring-1 ring-line hover:ring-ink">
                      <Plus size={15} aria-hidden="true" /> Add a route
                    </button>
                  )}
                  {!was?.paths && (
                    <button type="button" onClick={() => { setHasRoutes(false); setRoutes([]); setQuestion(''); setWhen(''); }} className="rounded-full px-3 py-1.5 text-sm font-bold text-muted hover:text-ink">No routes after all</button>
                  )}
                </div>
                {was?.paths && <p className="text-xs text-muted">Routes the game has stay: entries depend on them. Rename one instead, or add more.</p>}
              </>
            )}
          </section>
          {/* The game's symbols (docs/blocks/items.md): Items are tagged from these. */}
          <SymbolSetEditor set={s.symbols ?? []} onChange={(next) => set({ symbols: next })} />
        </div>
      )}
      preview={preview && (
        <div className="grid gap-3">
          <div className="surface overflow-hidden rounded-2xl">
            <GameCover game={preview} />
            <div className="p-3">
              <p className="font-display text-lg leading-tight">{preview.shortTitle}</p>
              <p className="text-sm text-muted">{[preview.genre, preview.platform].filter(Boolean).join(' · ')}</p>
            </div>
          </div>
          {/* The renamed Pages, as the app's list of Pages shows them. */}
          {renamed.pages.length > 0 && (
            <ul aria-label="Renamed Pages" className="surface grid gap-1 rounded-2xl p-2">
              {renamed.pages.map((p) => {
                const at = pages.find((x) => x.key === p.key)!;
                return (
                  <li key={p.key} className="flex items-center gap-3 rounded-2xl px-2 py-1.5 font-bold">
                    <NavSymbol name={at.icon} color={`var(--${at.tint})`} on={false} />
                    <span className="min-w-0 flex-1 truncate">{p.title}</span>
                  </li>
                );
              })}
            </ul>
          )}
          {/* Exactly the line on the app's home, before a player picks (previews look like the app). */}
          {now?.paths && (
            <RouteLine noun={routeNoun(now.paths.question)} question={now.paths.question || 'The route question'} when={now.paths.when}
              routes={now.paths.options.map((o) => ({ key: o.key as Route, label: o.label || 'Route' }))} route="all" onPick={() => {}} />
          )}
        </div>
      )}
    />
  );
}
