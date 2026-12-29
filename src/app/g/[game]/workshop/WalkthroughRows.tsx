'use client';

import { useEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, ChevronRight, EyeOff, ImagePlus, Plus, Video, X } from 'lucide-react';
import { newStepId, parseWalkthrough, sectionName, walkthroughText, type PicSize, type WalkSection, type WalkStep, type WalkVideo } from '@/lib/guides';
import { MAX_OWN, parseVideoLink, smallThumb, type VideoInfo } from '@/lib/videos';
import { readDetails } from '@/lib/video-details';
import { browserClient } from '@/lib/supabase/browser';
import { lookUp } from '@/components/videos/useVideos';
import { pictureUrl } from '@/components/app/Pictures';
import { Tip } from '@/components/Tip';
import { StartAt } from './GuideVideosInput';
import { RefArea } from './RefArea';

const step = (): WalkStep => ({ id: newStepId(), text: '', spoiler: false });
const section = (): WalkSection => ({ id: newStepId(), heading: '', steps: [step()] });
const boxId = (id: string) => `walk-${id}`;
const small = 'tap grid size-8 shrink-0 place-items-center rounded-full text-muted hover:bg-card-2 hover:text-ink disabled:opacity-30';
const chip = 'tap inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-bold ';

/**
 * A walkthrough's editor (docs/blocks/guides.md, "Walkthroughs"): a box per section, folded unless it's being worked on, with its
 * numbered steps inside. A step has its words, a picture and a video, and moves up and down through the sections. Each keeps the id
 * its links use, whatever happens to it here.
 */
export function WalkthroughRows({ text, onChange, input, upload }: {
  text: string; onChange: (t: string) => void; input: string;
  upload?: (file: File) => Promise<{ path: string; w?: number; h?: number } | string>;
}) {
  const [rows, setRows] = useState<WalkSection[]>(() => { const all = parseWalkthrough(text); return all.length ? all.map((s) => (s.steps.length ? s : { ...s, steps: [step()] })) : [section()]; });
  const [open, setOpen] = useState<Set<string>>(() => new Set(rows.length > 1 && rows.reduce((n, s) => n + s.steps.length, 0) > 8 ? [] : rows.map((s) => s.id)));
  const [busy, setBusy] = useState<string | null>(null);
  const [note, setNote] = useState<{ id: string; says: string } | null>(null);
  const files = useRef<HTMLInputElement>(null), picking = useRef('');

  const write = (next: WalkSection[]) => { setRows(next); onChange(walkthroughText(next)); };
  /** At once when it's there, so the next letter typed lands in it; else as soon as it's drawn. */
  const focus = (id: string) => { const el = document.getElementById(boxId(id)); if (el) el.focus(); else setTimeout(() => document.getElementById(boxId(id))?.focus(), 0); };
  const show = (id: string, on = true) => setOpen((o) => { const n = new Set(o); if (on) n.add(id); else n.delete(id); return n; });
  const inSection = (i: number, change: (s: WalkSection) => WalkSection) => rows.map((s, j) => (j === i ? change(s) : s));
  // By id, since an upload comes back after rows may have moved.
  const edit = (id: string, p: Partial<WalkStep>) => write(rows.map((s) => ({ ...s, steps: s.steps.map((x) => (x.id === id ? { ...x, ...p } : x)) })));
  const latest = useRef(edit);
  useEffect(() => { latest.current = edit; });
  const swap = <T,>(list: T[], i: number, by: 1 | -1) => { const n = [...list]; [n[i], n[i + by]] = [n[i + by], n[i]]; return n; };
  /** Past the end of its section, a step goes on into the next one. */
  const move = (i: number, k: number, by: 1 | -1) => {
    if (rows[i].steps[k + by]) { write(inSection(i, (s) => ({ ...s, steps: swap(s.steps, k, by) }))); return; }
    const x = rows[i].steps[k], to = i + by;
    show(rows[to].id);
    write(rows.map((s, j) => (j === i ? { ...s, steps: s.steps.filter((y) => y !== x) } : j === to ? { ...s, steps: by === 1 ? [x, ...s.steps] : [...s.steps, x] } : s)));
  };
  const addAfter = (i: number, k: number) => {
    const x = step();
    setRows(inSection(i, (s) => ({ ...s, steps: [...s.steps.slice(0, k + 1), x, ...s.steps.slice(k + 1)] })));
    focus(x.id);
  };
  const addSection = () => { const s = section(); setRows([...rows, s]); setOpen(new Set([s.id])); focus(s.id); };
  const removeSection = (i: number) => {
    const s = rows[i], n = s.steps.filter((x) => x.text || x.picture || x.video).length;
    if (n && !window.confirm(`Take out ${sectionName(s, i)} and its ${n} step${n === 1 ? '' : 's'}?`)) return;
    write(rows.length > 1 ? rows.filter((_, j) => j !== i) : [section()]);
  };
  const pick = (id: string) => { picking.current = id; setNote(null); files.current?.click(); };
  const got = async (file: File | undefined) => {
    if (!file || !upload) return;
    const id = picking.current;
    setBusy(id);
    const res = await upload(file);
    setBusy(null);
    if (typeof res === 'string') setNote({ id, says: res });
    else latest.current(id, { picture: res.path, size: res.w && res.h ? { w: Math.round(res.w), h: Math.round(res.h) } as PicSize : undefined });
  };
  const films = new Set(rows.flatMap((s) => s.steps.flatMap((x) => (x.video ? [x.video.id] : []))));

  return (
    <div className="grid gap-2">
      {rows.map((s, i) => {
        const name = sectionName(s, i), shown = open.has(s.id), written = s.steps.filter((x) => x.text || x.picture || x.video).length;
        return (
          <div key={s.id} role="group" aria-label={`Section: ${name}`} className="grid gap-2 rounded-2xl bg-card p-2 ring-1 ring-line">
            <div className="flex items-center gap-1">
              <button type="button" onClick={() => show(s.id, !shown)} aria-expanded={shown} aria-label={`${shown ? 'Fold' : 'Open'} ${name}`} className={small}><ChevronRight size={16} aria-hidden="true" className={shown ? 'rotate-90' : ''} /></button>
              <input id={boxId(s.id)} value={s.heading} onChange={(e) => write(inSection(i, (x) => ({ ...x, heading: e.target.value })))} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); show(s.id); focus(s.steps[0]?.id ?? ''); } }}
                placeholder={i === 0 ? 'A section, like Water Temple' : 'The next section'} aria-label={`Name of section ${i + 1}`} className={input + ' min-w-0 flex-1 py-1.5 font-display font-bold'} />
              <button type="button" onClick={() => write(swap(rows, i, -1))} disabled={i === 0} aria-label={`Move ${name} up`} className={small}><ArrowUp size={15} aria-hidden="true" /></button>
              <button type="button" onClick={() => write(swap(rows, i, 1))} disabled={i === rows.length - 1} aria-label={`Move ${name} down`} className={small}><ArrowDown size={15} aria-hidden="true" /></button>
              <button type="button" onClick={() => removeSection(i)} aria-label={`Take out ${name}`} className={small + ' hover:text-berry'}><X size={15} aria-hidden="true" /></button>
            </div>
            {!shown && <button type="button" onClick={() => show(s.id)} className="justify-self-start rounded-full px-3 py-1 text-xs font-bold text-muted hover:text-ink">{written} step{written === 1 ? '' : 's'} · Open</button>}
            {shown && (
              <>
                <ol className="grid gap-2">
                  {s.steps.map((x, k) => (
                    <li key={x.id} data-step-row={x.id} className="grid gap-1.5 rounded-2xl bg-card-2/60 p-2 ring-1 ring-line">
                      <div className="flex items-start gap-2">
                        <span className="mt-1.5 grid size-6 shrink-0 place-items-center rounded-full bg-ink text-xs font-bold text-paper">{k + 1}</span>
                        <RefArea id={boxId(x.id)} value={x.text} rows={2} oneLine onEnter={() => addAfter(i, k)} onChange={(t) => edit(x.id, { text: t })} aria-label={`${name}: step ${k + 1}`}
                          placeholder={k === 0 ? 'The first thing to do here' : 'Then…'} className={input + ' min-w-0 resize-y py-1.5' + (x.spoiler ? ' spoiler-cover' : '')} />
                      </div>
                      {x.picture && (
                        <div className="ml-8 flex items-start gap-2">
                          {/* eslint-disable-next-line @next/next/no-img-element -- the writer's own upload, any size */}
                          <img src={pictureUrl(x.picture)} alt={`Picture for step ${k + 1}`} loading="lazy" style={{ aspectRatio: x.size ? `${x.size.w} / ${x.size.h}` : undefined }} className={'h-28 w-auto max-w-[70%] rounded-xl object-contain ring-1 ring-line' + (x.spoiler ? ' blur-sm' : '')} />
                          <button type="button" onClick={() => edit(x.id, { picture: undefined, size: undefined })} className={chip + 'text-muted ring-1 ring-line hover:text-berry'}>Remove picture</button>
                        </div>
                      )}
                      <StepFilm video={x.video} onChange={(video) => edit(x.id, { video })} full={films.size >= MAX_OWN} has={(id) => films.has(id)} input={input}>
                        {(film) => (
                          <div className="ml-8 flex flex-wrap items-center gap-0.5">
                            <button type="button" onClick={() => move(i, k, -1)} disabled={i === 0 && k === 0} aria-label={`Move step ${k + 1} up`} className={small}><ArrowUp size={15} aria-hidden="true" /></button>
                            <button type="button" onClick={() => move(i, k, 1)} disabled={i === rows.length - 1 && k === s.steps.length - 1} aria-label={`Move step ${k + 1} down`} className={small}><ArrowDown size={15} aria-hidden="true" /></button>
                            <Tip bare text={upload ? undefined : 'Sign in to add pictures'}><button type="button" onClick={() => pick(x.id)} disabled={!upload || busy !== null} className={chip + 'text-muted hover:bg-card hover:text-ink disabled:opacity-40'}>
                              <ImagePlus size={13} aria-hidden="true" /> {busy === x.id ? 'Adding…' : x.picture ? 'Change picture' : 'Picture'}
                            </button></Tip>
                            {film}
                            <button type="button" onClick={() => edit(x.id, { spoiler: !x.spoiler })} aria-pressed={x.spoiler} className={chip + (x.spoiler ? 'bg-ink text-paper' : 'text-muted hover:bg-card hover:text-ink')}>
                              <EyeOff size={13} aria-hidden="true" /> Spoiler
                            </button>
                            <button type="button" onClick={() => write(inSection(i, (y) => ({ ...y, steps: y.steps.length > 1 ? y.steps.filter((z) => z !== x) : [step()] })))} aria-label={`Remove step ${k + 1}`} className={small + ' ml-auto hover:text-berry'}><X size={15} aria-hidden="true" /></button>
                          </div>
                        )}
                      </StepFilm>
                      {note?.id === x.id && <p role="alert" className="ml-8 text-sm text-berry">{note.says}</p>}
                    </li>
                  ))}
                </ol>
                <button type="button" onClick={() => addAfter(i, s.steps.length - 1)} className={chip + 'justify-self-start text-muted ring-1 ring-line hover:text-ink hover:ring-ink'}><Plus size={13} aria-hidden="true" /> Add a step</button>
              </>
            )}
          </div>
        );
      })}
      <input ref={files} type="file" accept="image/*" hidden aria-label="Upload a picture for a step" onChange={(e) => { void got(e.target.files?.[0]); e.target.value = ''; }} />
      <button type="button" onClick={addSection} className={chip + 'justify-self-start text-muted ring-1 ring-line hover:text-ink hover:ring-ink'}><Plus size={13} aria-hidden="true" /> Add a section</button>
    </div>
  );
}

/** A step's video: paste a YouTube link and say where it starts. Its button sits with the step's others (`children`). */
function StepFilm({ video, onChange, full, has, input, children }: { video?: WalkVideo; onChange: (v: WalkVideo | undefined) => void; /** The guide has all the videos it can. */ full: boolean; has: (id: string) => boolean; input: string; children: (button: React.ReactNode) => React.ReactNode }) {
  const [asking, setAsking] = useState(false), [text, setText] = useState(''), [note, setNote] = useState(''), [busy, setBusy] = useState(false);
  const [info, setInfo] = useState<VideoInfo | null>(null);
  const id = video?.id;
  useEffect(() => {
    const db = browserClient();
    if (!db || !id) return;
    let gone = false;
    readDetails(db, [id]).then(({ by }) => { if (!gone && by.has(id)) setInfo(by.get(id)!); }, () => {});
    return () => { gone = true; };
  }, [id]);
  const read = async (typed: string) => {
    setText(typed);
    setNote('');
    const link = parseVideoLink(typed);
    if (!link || busy) return;
    if (full && !has(link.id)) { setNote(`${MAX_OWN} different videos at most in one guide.`); return; }
    setBusy(true);
    const a = await lookUp(link.id);
    setBusy(false);
    if ('signIn' in a) setNote('Sign in to add a new video. What you wrote here is kept.');
    else if ('error' in a) setNote(a.error);
    else if (!a.ok) setNote(a.reason === 'blocked' ? 'This video only plays on YouTube itself, so it can’t be added here.' : 'That video is private, deleted, or the link is wrong, so it can’t be added.');
    else { setInfo(a); setText(''); setAsking(false); onChange(link); }
  };
  const title = info?.ok ? info.title : 'A YouTube video';
  return (
    <>
      {video && (
        <div className="ml-8 flex flex-wrap items-center gap-2">
          <span className="relative aspect-video w-20 shrink-0 overflow-hidden rounded-lg bg-ink">
            {/* eslint-disable-next-line @next/next/no-img-element -- YouTube's own thumbnail */}
            {info?.ok && <img src={smallThumb(info.thumb, video.id)} alt="" loading="lazy" decoding="async" className="size-full object-cover" />}
          </span>
          <span className="min-w-0 flex-1 basis-32 leading-tight"><span className="line-clamp-2 text-sm font-bold">{title}</span>{info?.ok && <span className="block truncate text-xs text-muted">{info.channel}</span>}</span>
          <StartAt key={video.id} start={video.start} name={title} onChange={(start) => onChange({ ...video, start })} />
          <button type="button" onClick={() => onChange(undefined)} className={chip + 'text-muted ring-1 ring-line hover:text-berry'}>Remove video</button>
        </div>
      )}
      {asking && !video && (
        <div className="ml-8 grid gap-1">
          <input autoFocus value={text} onChange={(e) => void read(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') e.preventDefault(); }} inputMode="url" placeholder="Paste a YouTube link" aria-label="YouTube link for this step" className={input + ' py-1.5'} />
          {busy && <p role="status" className="text-sm text-muted">Asking YouTube about it…</p>}
          {text.trim() && !busy && !note && !parseVideoLink(text) && <p className="text-sm text-muted">That doesn’t look like a link to a YouTube video.</p>}
          {note && <p role="alert" className="text-sm font-bold text-berry">{note}</p>}
        </div>
      )}
      {children(!video && <button type="button" onClick={() => setAsking(!asking)} aria-expanded={asking} className={chip + 'text-muted hover:bg-card hover:text-ink'}><Video size={13} aria-hidden="true" /> Video</button>)}
    </>
  );
}
