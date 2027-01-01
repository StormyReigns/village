'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { Camera, Check, Download, Link2, MessageCircle, Share2, X } from 'lucide-react';
import { Tip } from './Tip';
import { SkinPortal } from './SkinPortal';
import { cardImagePath } from '@/lib/share-version';
import type { CaptureFooter } from '@/components/capture/capture';
import { FocusHold } from './FocusHold';
import { useScrollLock } from './Overlay';

/** Where a share path's picture footer comes from: /g/a/b/c?v=x → /api/share-footer/a/b/c. */
const footerPath = (path: string) => cardImagePath(path)?.replace(/^\/og\//, '/api/share-footer/').replace(/\?.*$/, '') ?? null;

/** Saves a picture as a file: the choice beside copying on phones, and the fallback where pictures can't be copied. */
export function saveFile(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/** A phone or tablet: worked mainly by touch. */
const touch = () => window.matchMedia('(pointer: coarse)').matches;

/** Whether this browser can copy a picture at all. Never decided by the kind of device: phones can too. */
const canCopyImage = () => typeof ClipboardItem !== 'undefined' && Boolean(navigator.clipboard?.write);

/**
 * Shares a link to a place on the site: the phone's own share menu on phones, a copied link on
 * computers. Says which happened, so the caller can show "Link copied".
 */
export async function shareLink(path: string, title: string): Promise<'shared' | 'copied' | 'shown'> {
  const url = window.location.origin + path;
  if (touch() && navigator.share) {
    try { await navigator.share({ title, url }); } catch { /* closed the share menu */ }
    return 'shared';
  }
  try {
    await navigator.clipboard.writeText(url);
    return 'copied';
  } catch {
    window.prompt('Copy this link:', url);
    return 'shown';
  }
}

/**
 * A small share button. Blocks and entries get a menu: their link (the phone's own share menu, or
 * copied on a computer) or a picture of them (Copy as image; phones can also download it). Other links share straight away. The link opens
 * straight to the Block or entry, and shows a preview card where it's pasted.
 */
export function ShareButton({ path, title, what, className = '', quiet = false, feedback }: {
  path: string; title: string; what: string; className?: string;
  /** A Block: where "Feedback on this Block" starts its post in Village talk (docs/forums.md). */
  feedback?: string;
  /** No longer used: tooltips have one style (components/Tip.tsx). Kept so older calls still compile. */
  tint?: string;
  /** For lists of cards: small and borderless, and on computers it shows when you point at the card. */
  quiet?: boolean;
}) {
  // Blocks and entries (/g/<game>/<page>/<item>) get the menu; other links share straight away.
  const menu = cardImagePath(path) !== null;
  const [open, setOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // Near the bottom of the screen (a map place's sheet), the menu opens upward instead.
  const [up, setUp] = useState(false);
  // On a phone the menu is a sheet over the whole page, drawn outside the card: a card that slides (a map
  // place's sheet) would otherwise carry it along, out of view.
  const [sheet, setSheet] = useState(false);
  useScrollLock(open && sheet);
  const menuBox = useRef<HTMLDivElement>(null);
  const footer = useRef<Promise<CaptureFooter> | null>(null);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), toast.startsWith('!') ? 6000 : 2600);
    return () => clearTimeout(t);
  }, [toast]);

  // Escape or a click outside closes the menu.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    const onDown = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node) && !menuBox.current?.contains(e.target as Node)) setOpen(false); };
    window.addEventListener('keydown', onKey);
    window.addEventListener('pointerdown', onDown);
    return () => { window.removeEventListener('keydown', onKey); window.removeEventListener('pointerdown', onDown); };
  }, [open]);

  const toggle = async () => {
    if (!menu) {
      if ((await shareLink(path, title)) === 'copied') setToast('Link copied. Paste it in Discord or anywhere');
      return;
    }
    if (!open) {
      setUp((box.current?.getBoundingClientRect().bottom ?? 0) > window.innerHeight - (feedback ? 290 : 220) - (canCopyImage() && touch() ? 64 : 0));
      setSheet(!window.matchMedia('(min-width: 640px)').matches);
      // The picture's footer (who built it, when it changed) and the capture code, ready for Copy as image.
      const fp = footerPath(path);
      footer.current = (fp ? fetch(fp).then((r) => (r.ok ? r.json() : null)) : Promise.resolve(null))
        .then((f) => ({ game: f?.game ?? '', builtBy: f?.builtBy ?? null, updated: f?.updated ?? null }))
        .catch(() => ({ game: '' }));
      import('@/components/capture/capture').catch(() => undefined);
    }
    setOpen(!open);
  };

  const link = async () => {
    setOpen(false);
    if ((await shareLink(path, title)) === 'copied') setToast('Link copied. Paste it in Discord or anywhere');
  };

  // Copy as image: a literal picture of the Block or entry around this button, as the page shows it.
  // Offered wherever the browser can copy a picture, phones included; anywhere else it's a download.
  const asImage = async (how: 'copy' | 'save') => {
    setOpen(false);
    const target = box.current?.closest<HTMLElement>('[data-capture]');
    if (!target) { setToast('!Couldn’t find what to picture here'); return; }
    setBusy(true);
    setToast('Making the picture…');
    const name = `${(title.replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '').toLowerCase() || 'village')}-village.png`;
    const made = (async () => {
      const { captureElement } = await import('@/components/capture/capture');
      return captureElement(target, await (footer.current ?? Promise.resolve({ game: '' })));
    })();
    try {
      let copied = false;
      if (how === 'copy') {
        try {
          // Started inside the tap, with the picture to follow (Safari needs it this way): no await before it.
          await navigator.clipboard.write([new ClipboardItem({ 'image/png': made.then((r) => r.blob) })]);
          copied = true;
        } catch (err) {
          console.warn('[copy as image] not copied, saving it instead:', err);
        }
      }
      // If the picture itself failed, this is where it says so.
      const r = await made;
      if (!copied) saveFile(r.blob, name);
      const missing = r.failed.length ? ` Pictures from ${r.failed.join(', ')} couldn’t be included.` : '';
      setToast((copied ? 'Copied, paste it in Discord' : how === 'copy' ? 'This browser didn’t allow copying, so the image was saved. Attach it in Discord' : 'Image saved. Attach it in Discord') + (r.cut ? ' (cut short, it’s very long)' : '') + missing);
      if (r.failed.length) console.warn('[copy as image] pictures left out:', r.failed);
    } catch (err) {
      const why = err instanceof Error ? err.message : 'something went wrong';
      console.warn('[copy as image]', err);
      setToast(`!Couldn’t make the picture: ${why}`);
    } finally {
      setBusy(false);
    }
  };

  const phone = typeof window !== 'undefined' && touch();
  const copied = Boolean(toast) && !busy && !toast?.startsWith('!');
  const choice = 'flex w-full items-start gap-3 rounded-xl px-3 py-2.5 text-left hover:bg-card-2 focus-visible:bg-card-2';
  const trigger = (
    <button type="button" onClick={toggle} data-tool="share" aria-label={`Share ${title}`} aria-expanded={menu ? open : undefined} aria-haspopup={menu ? 'dialog' : undefined}
      className={(quiet ? 'tap grid size-7 place-items-center rounded-full transition [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover:opacity-100 focus-visible:opacity-100 ' : 'tap grid size-8 place-items-center rounded-full ring-1 transition ') + (copied ? 'bg-leaf text-white ring-leaf opacity-100' : open ? 'text-ink ring-ink opacity-100' : quiet ? 'text-muted/70 hover:text-ink' : 'text-muted ring-line hover:text-ink hover:ring-ink')}>
      {copied ? <Check size={15} aria-hidden="true" /> : <Share2 size={15} aria-hidden="true" />}
    </button>
  );

  return (
    <div ref={box} data-capture-hide className={'relative shrink-0 ' + className}>
      {open ? trigger : <Tip text={`Share this ${what}. It shows a preview card where you paste it`}>{trigger}</Tip>}
      {open && menu && (() => {
        const list = (
          <div ref={menuBox} role="dialog" aria-label={`Share ${title}`}
            className={'pop rise bg-card text-ink ' + (sheet ? 'fixed inset-x-0 bottom-0 z-(--z-sheet) rounded-t-[2rem] p-4 pb-[max(1rem,env(safe-area-inset-bottom))]' : 'absolute right-0 z-50 w-72 rounded-2xl p-2 ' + (up ? 'bottom-10' : 'top-10'))}>
            {sheet && <FocusHold />}
            <div className={'flex items-start gap-2 px-3 pb-1 ' + (sheet ? 'pt-1' : 'pt-2')}>
              <p className="min-w-0 flex-1 truncate font-display text-lg leading-tight">Share {title}</p>
              <button type="button" onClick={() => setOpen(false)} className={'grid size-8 shrink-0 place-items-center rounded-full bg-card-2' + (sheet ? '' : ' hidden')} aria-label="Close"><X size={16} aria-hidden="true" /></button>
            </div>
            <button type="button" onClick={link} className={choice}>
              <Link2 size={20} className="mt-0.5 shrink-0 text-sky" aria-hidden="true" />
              <span><span className="block font-bold">{phone ? 'Share link' : 'Copy link'}</span><span className="block text-xs text-muted">Shows a preview card where you paste it</span></span>
            </button>
            {canCopyImage() && (
              <button type="button" onClick={() => asImage('copy')} disabled={busy} className={choice}>
                <Camera size={20} className="mt-0.5 shrink-0 text-leaf" aria-hidden="true" />
                <span><span className="block font-bold">Copy as image</span><span className="block text-xs text-muted">A picture of it exactly as it looks here</span></span>
              </button>
            )}
            {(phone || !canCopyImage()) && (
              <button type="button" onClick={() => asImage('save')} disabled={busy} className={choice}>
                <Download size={20} className="mt-0.5 shrink-0 text-leaf" aria-hidden="true" />
                <span><span className="block font-bold">Download image</span><span className="block text-xs text-muted">{canCopyImage() ? 'The same picture, saved as a file' : 'A picture of it exactly as it looks here'}</span></span>
              </button>
            )}
            {feedback && (
              <Link href={feedback} onClick={() => setOpen(false)} className={choice + ' border-t border-line'}>
                <MessageCircle size={20} className="mt-0.5 shrink-0 text-plum" aria-hidden="true" />
                <span><span className="block font-bold">Feedback on this section</span><span className="block text-xs text-muted">Tell Village how it works for you</span></span>
              </Link>
            )}
          </div>
        );
        return sheet ? <SkinPortal><div className="fixed inset-0 z-(--z-sheet) bg-ink/30" aria-hidden="true" onClick={() => setOpen(false)} />{list}</SkinPortal> : list;
      })()}
      {/* Drawn over the whole page, so a card or sheet around the button can't clip or move it. */}
      {toast && <SkinPortal><span role="status" className={'pop fixed bottom-24 left-1/2 z-(--z-toast) w-max max-w-[min(90vw,32rem)] -translate-x-1/2 rounded-2xl px-4 py-2 text-center text-sm font-bold text-white shadow-lg sm:bottom-8 ' + (toast.startsWith('!') ? 'bg-berry' : 'bg-ink')}>{toast.replace(/^!/, '')}</span></SkinPortal>}
    </div>
  );
}
