'use client';

import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { MessageCircle, PenLine, X, ZoomIn, ZoomOut } from 'lucide-react';
import { BlockKind } from './BlockKind';
import { SHEET, SheetHandle, useBeside, useSheetSize, useWideBox } from './split';
import { Resizer } from './chat/Resizer';
import { useStored } from '@/components/useStored';
import { Tip } from '@/components/Tip';
import { FocusHold } from '@/components/FocusHold';
import { Overlay, useScrollLock } from '@/components/Overlay';

/** The width a preview is drawn at before it's shrunk to fit its column. On a wide screen the app's Blocks
 *  use their roomier sm: sizes, which need about 430px; a phone shows the narrower ones. */
const PHONE = 440;

/**
 * The Workshop's chat, for editors to hop over to it. On wide screens the chat sits beside the
 * editor already; on smaller ones the editor fills the screen, so its bar gets a Chat button,
 * and the chat has a way back. The editor stays open meanwhile, nothing lost.
 */
export const EditorChat = createContext<{ count: number; open: () => void } | null>(null);

/**
 * Smaller screens: one switch between the edit (a pencil) and the chat (a bubble and its
 * count), in the editor's bar and again in the chat's, so going to the chat reads as
 * flipping over rather than leaving.
 */
export function EditSwap({ on, count, editLabel, onEdit, onChat }: {
  on: 'edit' | 'chat'; count: number; editLabel: string; onEdit?: () => void; onChat?: () => void;
}) {
  const side = (active: boolean) => 'inline-flex h-8 items-center gap-1.5 rounded-full px-2.5 text-sm font-bold ' + (active ? 'bg-ink text-paper' : 'text-muted hover:text-ink');
  return (
    <span role="group" aria-label="Edit or chat" className="inline-flex shrink-0 rounded-full bg-card p-0.5 ring-1 ring-line lg:hidden">
      <button type="button" onClick={onEdit} aria-pressed={on === 'edit'} aria-label={editLabel} className={side(on === 'edit')}>
        <PenLine size={16} aria-hidden="true" />
      </button>
      <button type="button" onClick={onChat} aria-pressed={on === 'chat'} aria-label={`Chat, ${count} messages`} className={side(on === 'chat')}>
        <MessageCircle size={16} aria-hidden="true" /> {count}
      </button>
    </span>
  );
}

/**
 * The frame every Workshop editor shares (Set up, the entry form): the title with its main
 * action and the X pinned at the top, the editor on the Workbench (globals.css), and beside
 * it, or in a sheet below when the frame is narrow, the preview exactly as players see it, on
 * the Page's own tint. On wide screens it opens in the Workshop's work column, next to the
 * chat; on smaller ones it fills the screen. Closing with unsaved changes asks first: save a
 * draft, or discard.
 */
export function EditorShell({ floating = false, label, title, block, titleExtra, actions, note, onClose, dirty, onSaveDraft, onDiscard, draftHint, tint, sheetExtra, editor, preview, previewLead, previewShows, aside }: {
  /** What a screen reader calls the dialog. */
  label: string;
  /** What's being edited. In words of its own on a phone, where the bar is narrow, when it isn't a plain string (Set up leaves those two words out). */
  title: ReactNode;
  /** A builder's editor for one Block: its kind stands under the title. Left out where players write (the entry form). */
  block?: Parameters<typeof BlockKind>[0]['block'];
  /** Beside the title, like an "i" with how it works. */
  titleExtra?: ReactNode;
  /** The main action (Submit, Save setup), pinned beside the X. */
  actions?: ReactNode;
  /** A line under the title: a problem with submitting, or "Saved". */
  note?: ReactNode;
  onClose: () => void;
  /** Something has changed that would be lost by just closing. */
  dirty: boolean;
  onSaveDraft: () => void;
  onDiscard: () => void;
  /** What saving a draft does here, in a sentence. */
  draftHint: string;
  /** The Page's color name, for the preview's tint. */
  tint: string;
  /** Beside "Players see" on the preview's bar, like a Profile / List row switch. */
  sheetExtra?: ReactNode;
  editor: ReactNode;
  preview: ReactNode;
  /** Above the preview: the one thing being worked on right now. */
  previewLead?: ReactNode;
  /** Names it. When it becomes something else, the preview goes back to its top, and a sheet tucked away comes up, so it's in view. */
  previewShows?: string;
  /** Wide frames only: more help under the preview. */
  aside?: ReactNode;
  /** Opened over the app rather than in the Workshop (the fix sheet): always a sheet on its own layer, never a column. */
  floating?: boolean;
}) {
  const dialog = useRef<HTMLDivElement>(null);
  const [kept, setSheet] = useSheetSize();
  // A tucked-away sheet comes up for what `previewShows` names, till it's moved by hand or there's nothing to show; the size kept on this device stays.
  const [shows, setShows] = useState(previewShows);
  const [up, setUp] = useState(false);
  if (shows !== previewShows) { setShows(previewShows); setUp(previewShows !== undefined && kept < 30); }
  const sheet = up ? SHEET.start : kept;
  const [asking, setAsking] = useState(false);
  const wide = useWideBox(dialog);
  const beside = useBeside();
  // On phones and tablets it's a modal over the Workshop: hold the page behind still (CLAUDE.md, "Layers"). It stays
  // in the page rather than a portal, so a resize past the wide layout (where it's a column) never loses unsaved work.
  // Floating, the Overlay holds the page still itself.
  const modal = floating || !beside;
  useScrollLock(!beside && !floating);
  const chat = useContext(EditorChat);
  useEffect(() => { dialog.current?.focus({ preventScroll: true }); }, []);
  const close = () => (dirty ? setAsking(true) : onClose());

  // The preview column's width, dragged by the handle on its left edge (0 is the usual 23.5rem), and
  // remembered on this device for every editor.
  const split = useRef<HTMLDivElement>(null);
  const sheetBox = useRef<HTMLDivElement>(null);
  const [previewWidth, setPreviewWidth] = useStored('village:editor:preview-w', 0);
  // Fit: the preview is drawn at a phone's width and shrunk to the column, so nothing is cut off.
  // Actual size shows it 1:1, scrolling sideways where it doesn't fit.
  const [fit, setFit] = useStored('village:editor:preview-fit', true);
  const previewBox = useRef<HTMLDivElement>(null);
  const [boxWidth, setBoxWidth] = useState(0);
  // The column scrolls when it's beside the form, the box inside it when it's a sheet.
  useEffect(() => { if (previewShows) for (const el of [sheetBox.current, previewBox.current]) el?.scrollTo({ top: 0 }); }, [previewShows]);
  useEffect(() => {
    const el = previewBox.current;
    if (!el) return;
    const look = new ResizeObserver(([e]) => setBoxWidth(Math.floor(e.contentRect.width)));
    look.observe(el);
    return () => look.disconnect();
  }, []);
  const narrow = wide && boxWidth > 0 && boxWidth < PHONE;
  const scaled = narrow && fit;

  const box = (
      <div ref={dialog} tabIndex={-1} role="dialog" aria-modal={modal} aria-label={label} onClick={(e) => e.stopPropagation()}
        // Only its own: React also passes up the keys of a sheet opened from it, which close that sheet.
        onKeyDown={(e) => { if (e.key === 'Escape' && e.currentTarget.contains(e.target as Node)) { e.stopPropagation(); if (asking) setAsking(false); else close(); } }}
        className={'@container workbench rise relative flex h-[100dvh] w-full max-w-5xl flex-col overflow-hidden shadow-soft outline-none md:h-[92vh] md:rounded-[2rem] ' + (floating ? '' : 'lg:h-full lg:max-w-none lg:rounded-2xl lg:shadow-none lg:ring-1 lg:ring-line')}>
        <div className="flex shrink-0 items-center gap-3 px-4 py-2.5 max-sm:gap-2 max-sm:px-3 @3xl:px-6 @3xl:pb-3 @3xl:pt-4">
          {/* First in the bar, where the chat has it too. */}
          {chat && <EditSwap on="edit" count={chat.count} editLabel={`Editing ${typeof title === 'string' ? title : label}`} onChat={chat.open} />}
          <div className="flex min-w-0 flex-1 items-center gap-2 max-sm:gap-1">
            <div className="min-w-0">
              {/* A Block's name shows whole on a phone: on two lines when it needs them, beside all the bar holds. */}
              <h2 className={'font-display @3xl:text-2xl ' + (block ? 'line-clamp-2 text-base leading-tight sm:text-xl' : 'truncate text-xl')}>{title}</h2>
              {block && <BlockKind block={block} color={`var(--${tint})`} plain />}
            </div>
            {titleExtra}
          </div>
          {actions && <div id="entry-actions" className="shrink-0">{actions}</div>}
          <button type="button" onClick={close} className="tap grid size-9 shrink-0 place-items-center rounded-full bg-card ring-1 ring-line" aria-label="Close"><X size={18} aria-hidden="true" /></button>
        </div>
        {note && <div className="shrink-0 px-4 pb-1 text-sm @3xl:px-6">{note}</div>}

        {/* The editor and the preview each scroll on their own: in a narrow frame the preview is
            a sheet below, in a wide one a column on the right past a thin line. */}
        <div ref={split} data-split className="flex min-h-0 flex-1 flex-col @3xl:relative @3xl:grid @3xl:grid-cols-[minmax(0,1fr)_var(--preview-w,23.5rem)] @3xl:border-t @3xl:border-line"
          style={previewWidth ? { ['--preview-w' as string]: `${previewWidth}px` } : undefined}>
          {/* One column that never grows past the frame: a wide row inside (the Page chips)
              scrolls on its own instead of pushing every field under the preview. */}
          {/* The editing area carries the editable look (globals.css); the text boxes in it stay plain. */}
          <div className="editable grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)] content-start gap-3 overflow-y-auto overscroll-contain px-4 pb-4 @3xl:px-6 @3xl:pb-6 @3xl:pt-4">
            {editor}
          </div>
          {/* Wide frames: drag the line between the form and the preview to make the preview wider. */}
          {wide && (
            <Resizer value={previewWidth} label="Preview width" grow={-1} onReset={() => setPreviewWidth(0)} onWidth={setPreviewWidth}
              measure={() => sheetBox.current?.offsetWidth ?? 376}
              limits={() => ({ min: 300, max: Math.max(300, Math.min(900, (split.current?.offsetWidth ?? 1000) - 360)) })}
              className="absolute inset-y-0 z-20 w-3 translate-x-1/2" style={{ right: 'var(--preview-w, 23.5rem)' }} />
          )}
          <div ref={sheetBox} data-sheet className="relative z-10 flex shrink-0 flex-col rounded-t-[1.5rem] shadow-[0_-1px_0_var(--line),0_-14px_28px_-8px_rgba(21,23,28,0.38)] @3xl:block @3xl:h-auto @3xl:min-h-0 @3xl:overflow-y-auto @3xl:overscroll-contain @3xl:rounded-none @3xl:border-l @3xl:border-line @3xl:px-6 @3xl:pb-6 @3xl:pt-4 @3xl:shadow-none"
            style={wide ? undefined : { height: `${sheet}%`, background: `var(--${tint}-soft)` }}>
            <SheetHandle pct={sheet} onChange={(n) => { setUp(false); setSheet(n); }}>
              <div className="flex items-center gap-2">
                <p className="flex-1 text-xs font-bold uppercase tracking-wide text-muted">Players see</p>
                {narrow && (
                  <Tip bare text={fit ? 'Shrunk to fit. Show it at actual size' : 'At actual size. Shrink it to fit'}><button type="button" onClick={() => setFit(!fit)} aria-pressed={!fit}
                    className="inline-flex items-center gap-1 rounded-full bg-card px-2.5 py-0.5 text-[11px] font-bold text-muted ring-1 ring-line hover:text-ink hover:ring-ink">
                    {fit ? <ZoomIn size={13} aria-hidden="true" /> : <ZoomOut size={13} aria-hidden="true" />}
                    {fit ? 'Actual size' : 'Fit'}
                  </button></Tip>
                )}
                {sheetExtra}
              </div>
            </SheetHandle>
            <div ref={previewBox} className={'min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-4 @3xl:mt-2 @3xl:rounded-[1.5rem] @3xl:p-3 ' + (narrow && !fit ? '@3xl:overflow-x-auto' : '@3xl:overflow-visible')}
              style={wide ? { background: `var(--${tint}-soft)` } : undefined}>
              {/* Drawn at a phone's width and shrunk to fit, so nothing is cut off. */}
              <div style={scaled ? { width: PHONE, zoom: boxWidth / PHONE } : narrow ? { width: PHONE } : undefined}>
                {previewLead}
                {preview}
              </div>
            </div>
            {aside && <div className="hidden gap-3 @3xl:mt-3 @3xl:grid">{aside}</div>}
          </div>
        </div>

        {asking && (
          <div className="absolute inset-0 z-30 flex items-center justify-center bg-ink/30 p-4" onClick={() => setAsking(false)}>
            <div role="alertdialog" aria-modal="true" aria-labelledby="close-ask" aria-describedby="close-ask-hint" onClick={(e) => e.stopPropagation()}
              className="rise grid w-full max-w-sm gap-3 rounded-[1.5rem] bg-card p-5 shadow-soft">
              <FocusHold />
              <h3 id="close-ask" className="font-display text-xl">You haven&apos;t sent this yet</h3>
              <p id="close-ask-hint" className="text-sm text-muted">{draftHint}</p>
              <div className="flex flex-wrap items-center gap-2">
                <button type="button" autoFocus onClick={() => { setAsking(false); onSaveDraft(); }} className="btn-primary rounded-full px-5 py-2 font-bold">Keep for later</button>
                <button type="button" onClick={() => { setAsking(false); onDiscard(); }} className="rounded-full px-4 py-2 font-bold text-berry ring-1 ring-line hover:ring-berry">Discard</button>
                <button type="button" onClick={() => setAsking(false)} className="ml-auto rounded-full px-3 py-2 text-sm font-bold text-muted hover:text-ink">Keep editing</button>
              </div>
            </div>
          </div>
        )}
      </div>
  );
  if (floating) return <Overlay onClose={close} className="flex items-end justify-center bg-ink/30 backdrop-blur-sm md:items-center md:p-6">{box}</Overlay>;
  return (
    <div className="fixed inset-0 z-(--z-sheet) flex items-end justify-center bg-ink/30 backdrop-blur-sm md:items-center md:p-6 lg:static lg:z-auto lg:min-h-0 lg:flex-1 lg:bg-transparent lg:p-0 lg:backdrop-blur-none"
      onClick={beside ? undefined : close}>
      {box}
      {modal && <FocusHold />}
    </div>
  );
}
