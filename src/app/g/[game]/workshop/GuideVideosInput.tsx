'use client';

import { useEffect, useState } from 'react';
import { ArrowDown, ArrowUp, Plus, X } from 'lucide-react';
import { lookUp } from '@/components/videos/useVideos';
import { browserClient } from '@/lib/supabase/browser';
import { readDetails } from '@/lib/video-details';
import { MAX_OWN, formatTime, parseTime, parseVideoLink, smallThumb, type VideoDetails, type VideoInfo, type VideoLink } from '@/lib/videos';

/**
 * A guide's own videos, in its editor (docs/blocks/videos.md, "On a guide"): paste a link and it joins the list, which is the
 * order players see. They're sent with the update and voted on like the rest of it. Videos players added under the guide are
 * listed too, one tap from joining.
 */
export function GuideVideosInput({ value, onChange, cardId, inputClass, inSteps = [] }: { /** The ones in a walkthrough's steps, which are set there and count toward the most a guide can have. */ inSteps?: string[]; value: VideoLink[] | undefined; onChange: (v: VideoLink[] | undefined) => void; cardId?: string; inputClass: string }) {
  const list = value ?? [], most = MAX_OWN - inSteps.length;
  const [known, setKnown] = useState<Map<string, VideoInfo>>(new Map());
  const [added, setAdded] = useState<VideoLink[]>([]);
  const [text, setText] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const ids = [...new Set([...list, ...added].map((v) => v.id))].join(',');

  // What players added under the guide.
  useEffect(() => {
    const db = browserClient();
    if (!db || !cardId) return;
    let gone = false;
    db.from('videos').select('youtube_id, start_seconds').eq('card_id', cardId).eq('status', 'live').is('pinned', null).order('score', { ascending: false }).limit(20)
      .then(({ data }) => { if (!gone) setAdded((data ?? []).map((r) => ({ id: r.youtube_id as string, start: (r.start_seconds as number) ?? 0 }))); });
    return () => { gone = true; };
  }, [cardId]);

  // Titles and pictures, from what's saved; one whose details were tidied away is asked about again.
  useEffect(() => {
    const db = browserClient(), want = ids.split(',').filter((id) => id && !known.has(id));
    if (!db || !want.length) return;
    let gone = false;
    readDetails(db, want).then(async ({ by, error }) => {
      if (error) return;
      await Promise.all(want.filter((id) => !by.has(id)).map(async (id) => { const a = await lookUp(id); by.set(id, 'ok' in a ? a : { ok: false, reason: 'gone' }); }));
      if (!gone) setKnown((k) => new Map([...k, ...by]));
    });
    return () => { gone = true; };
  }, [ids, known]);

  const put = (next: VideoLink[]) => { onChange(next.length ? next : undefined); setNote(''); };
  const read = async (typed: string) => {
    setText(typed);
    setNote('');
    const link = parseVideoLink(typed);
    if (!link || busy) return;
    if (list.some((v) => v.id === link.id)) { setNote('That one is already in the list.'); return; }
    if (inSteps.includes(link.id)) { setNote('That one is already in a step.'); return; }
    setBusy(true);
    const a = await lookUp(link.id);
    setBusy(false);
    if ('signIn' in a) setNote('Sign in to add a new video. What you wrote here is kept.');
    else if ('error' in a) setNote(a.error);
    else if (!a.ok) setNote(a.reason === 'blocked' ? 'This video only plays on YouTube itself, so it can’t be added here.' : 'That video is private, deleted, or the link is wrong, so it can’t be added.');
    else { setKnown((k) => new Map(k).set(link.id, a)); setText(''); put([...list, link]); }
  };
  const move = (i: number, by: 1 | -1) => { const next = [...list]; [next[i], next[i + by]] = [next[i + by], next[i]]; put(next); };
  const infoOf = (id: string): VideoDetails | null => { const k = known.get(id); return k?.ok ? k : null; };
  const nameOf = (id: string) => infoOf(id)?.title ?? (known.has(id) ? 'A video players can’t watch any more' : 'Loading…');
  const rest = added.filter((v) => !list.some((x) => x.id === v.id) && !inSteps.includes(v.id) && infoOf(v.id));
  const icon = 'grid size-9 shrink-0 place-items-center rounded-full text-muted hover:bg-card hover:text-ink disabled:opacity-30';
  const face = (id: string) => (
    <span className="relative aspect-video w-20 shrink-0 overflow-hidden rounded-lg bg-ink">
      {/* eslint-disable-next-line @next/next/no-img-element -- YouTube's own thumbnail */}
      {infoOf(id) && <img src={smallThumb(infoOf(id)!.thumb, id)} alt="" loading="lazy" decoding="async" className="size-full object-cover" />}
    </span>
  );

  return (
    <div role="group" aria-label="Videos" className="grid gap-2">
      <span className="text-sm font-bold">Videos <span className="font-normal text-muted">(for this guide, the first one plays first)</span></span>
      {list.length > 0 && (
        <ol aria-label="This guide’s videos" className="grid gap-1.5">
          {list.map((v, i) => (
            <li key={v.id} className="grid gap-1.5 rounded-2xl bg-card-2 p-2 ring-1 ring-line">
              <span className="flex items-center gap-2">
                {face(v.id)}
                <span className="min-w-0 flex-1 leading-tight"><span className="line-clamp-2 text-sm font-bold">{nameOf(v.id)}</span><span className="block truncate text-xs text-muted">{infoOf(v.id)?.channel}</span></span>
              </span>
              <span className="flex items-center gap-0.5">
                <StartAt start={v.start} name={nameOf(v.id)} onChange={(start) => put(list.map((x) => (x.id === v.id ? { ...x, start } : x)))} />
                <span className="flex-1" />
                <button type="button" onClick={() => move(i, -1)} disabled={i === 0} aria-label={`Move up: ${nameOf(v.id)}`} className={icon}><ArrowUp size={16} aria-hidden="true" /></button>
                <button type="button" onClick={() => move(i, 1)} disabled={i === list.length - 1} aria-label={`Move down: ${nameOf(v.id)}`} className={icon}><ArrowDown size={16} aria-hidden="true" /></button>
                <button type="button" onClick={() => put(list.filter((x) => x.id !== v.id))} aria-label={`Take out: ${nameOf(v.id)}`} className={icon}><X size={16} aria-hidden="true" /></button>
              </span>
            </li>
          ))}
        </ol>
      )}
      {list.length < most
        ? <input value={text} onChange={(e) => read(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') e.preventDefault(); }} inputMode="url" placeholder="Paste a YouTube link" aria-label="YouTube link" className={inputClass} />
        : <p className="text-sm text-muted">{MAX_OWN} videos at most{inSteps.length ? ', with the ones in the steps' : ''}.</p>}
      {busy && <p role="status" className="text-sm text-muted">Asking YouTube about it…</p>}
      {text.trim() && !busy && !note && !parseVideoLink(text) && <p className="text-sm text-muted">That doesn’t look like a link to a YouTube video.</p>}
      {note && <p role="alert" className="text-sm font-bold text-berry">{note}</p>}
      {rest.length > 0 && list.length < most && (
        <div className="grid gap-1.5">
          <span className="text-xs font-bold text-muted">Added by players under this guide</span>
          <ul className="grid gap-1.5">
            {rest.map((v) => (
              <li key={v.id} className="flex items-center gap-2">
                {face(v.id)}
                <span className="line-clamp-2 min-w-0 flex-1 text-sm">{nameOf(v.id)}</span>
                <button type="button" onClick={() => put([...list, v])} aria-label={`Make it one of the guide’s own: ${nameOf(v.id)}`}
                  className="inline-flex shrink-0 items-center gap-1 rounded-full px-3 py-1.5 text-xs font-bold ring-1 ring-line hover:ring-ink"><Plus size={13} aria-hidden="true" /> Use it</button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

/** Where a video starts, "4:32". Kept only once it reads as a time. */
export function StartAt({ start, name, onChange }: { start: number; name: string; onChange: (start: number) => void }) {
  const [typed, setTyped] = useState(start ? formatTime(start) : '');
  const time = typed.trim() ? parseTime(typed) : 0;
  return (
    <label className="flex items-center gap-1.5 text-xs text-muted">Start at
      <input value={typed} onKeyDown={(e) => { if (e.key === 'Enter') e.preventDefault(); }}
        onChange={(e) => { setTyped(e.target.value); const t = e.target.value.trim() ? parseTime(e.target.value) : 0; if (t !== null && t !== start) onChange(t); }}
        placeholder="0:00" aria-label={`Start at: ${name}`} aria-invalid={time === null || undefined}
        className={'w-16 rounded-lg bg-card px-2 py-1 text-ink outline-none ring-1 focus:ring-2 focus:ring-signal ' + (time === null ? 'ring-berry' : 'ring-line')} />
    </label>
  );
}
