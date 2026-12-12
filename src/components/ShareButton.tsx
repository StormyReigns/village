'use client';

import { useEffect, useRef, useState } from 'react';
import { Camera, Check, Download, ImageIcon, Link2, Share2, X } from 'lucide-react';
import { Tip } from './Tip';
import { SkinPortal } from './SkinPortal';
import { cardImagePath } from '@/lib/share-version';
import type { CaptureFooter } from '@/components/capture/capture';

/** Where a share path's picture footer comes from: /g/a/b/c?v=x → /api/share-footer/a/b/c. */
const footerPath = (path: string) => cardImagePath(path)?.replace(/^\/og\//, '/api/share-footer/').replace(/\?.*$/, '') ?? null;

/** Saves a picture as a file: the fallback where pictures can't be copied (phones, some browsers). */
function saveFile(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/**
 * Shares a link to a place on the site: the phone's own share menu on phones, a copied link on
 * computers. Says which happened, so the caller can show "Link copied".
 */
export async function shareLink(path: string, title: string): Promise<'shared' | 'copied' | 'shown'> {
  const url = window.location.origin + path;
  const phone = window.matchMedia('(pointer: coarse)').matches;
  if (phone && navigator.share) {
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
 * Shares a Block's or entry's card picture (docs/blocks/discord.md): on phones, the phone's share
 * menu with the picture as a file and the link as text; on computers, the picture copied, to paste
 * into Discord. Where neither works, the picture opens in a new tab. `png` is the picture, fetched
 * when the menu opened, so the phone's share call stays inside the tap.
 */
async function shareImage(image: string, link: string, title: string, png: Blob | null, loading: Promise<Blob> | null): Promise<'shared' | 'copied' | 'opened'> {
  const phone = window.matchMedia('(pointer: coarse)').matches;
  if (phone && png && navigator.canShare) {
    const file = new File([png], `${title.replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '').toLowerCase() || 'village'}.png`, { type: 'image/png' });
    if (navigator.canShare({ files: [file] })) {
      try { await navigator.share({ files: [file], text: `${title} ${window.location.origin + link}` }); } catch { /* closed the share menu */ }
      return 'shared';
    }
  }
  if (typeof ClipboardItem !== 'undefined' && navigator.clipboard?.write) {
    try {
      // The promise form works in Safari, which wants the write started inside the tap.
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': png ?? loading ?? fetch(image).then((r) => r.blob()) })]);
      return 'copied';
    } catch { /* not allowed here: open it instead */ }
  }
  window.open(image, '_blank', 'noopener');
  return 'opened';
}

/**
 * A small share button. Blocks and entries get a menu: their link (the phone's own share menu, or
 * copied on a computer) or their card picture. Other links share straight away. The link opens
 * straight to the Block or entry, and shows a preview card where it's pasted.
 */
export function ShareButton({ path, title, what, tint = 'ink', className = '', quiet = false }: {
  path: string; title: string; what: string; tint?: string; className?: string;
  /** For lists of cards: small and borderless, and on computers it shows when you point at the card. */
  quiet?: boolean;
}) {
  const image = cardImagePath(path);
  const [open, setOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const footer = useRef<Promise<CaptureFooter> | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const png = useRef<Blob | null>(null);
  const loading = useRef<Promise<Blob> | null>(null);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), toast.startsWith('!') ? 6000 : 2600);
    return () => clearTimeout(t);
  }, [toast]);

  // Escape or a click outside closes the menu.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    const onDown = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    window.addEventListener('keydown', onKey);
    window.addEventListener('pointerdown', onDown);
    return () => { window.removeEventListener('keydown', onKey); window.removeEventListener('pointerdown', onDown); };
  }, [open]);

  const toggle = async () => {
    if (!image) {
      if ((await shareLink(path, title)) === 'copied') setToast('Link copied. Paste it in Discord or anywhere');
      return;
    }
    if (!open) {
      // Fetch the picture now, so sharing it later happens right inside the tap.
      png.current = null;
      loading.current = fetch(image).then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.blob(); });
      loading.current.then((b) => { png.current = b; }).catch(() => { loading.current = null; });
      // And the picture's footer (who built it, when it changed), and the capture code, ready for Copy as image.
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
  const picture = async () => {
    setOpen(false);
    const done = await shareImage(image!, path, title, png.current, loading.current);
    if (done === 'copied') setToast('Image copied. Paste it in Discord');
  };

  // Copy as image: a literal picture of the Block or entry around this button, as the page shows it.
  const canCopyImage = () => typeof ClipboardItem !== 'undefined' && Boolean(navigator.clipboard?.write) && !window.matchMedia('(pointer: coarse)').matches;
  const asImage = async () => {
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
      if (canCopyImage()) {
        // Started inside the tap, with the picture to follow (Safari needs it this way).
        await navigator.clipboard.write([new ClipboardItem({ 'image/png': made.then((r) => r.blob) })]);
      } else {
        saveFile((await made).blob, name);
      }
      const r = await made;
      const copied = canCopyImage();
      const missing = r.failed.length ? ` Pictures from ${r.failed.join(', ')} couldn’t be included.` : '';
      setToast((copied ? 'Copied, paste it in Discord' : 'Image saved. Attach it in Discord') + (r.cut ? ' (cut short, it’s very long)' : '') + missing);
      if (r.failed.length) console.warn('[copy as image] pictures left out:', r.failed);
    } catch (err) {
      const why = err instanceof DOMException && err.name === 'NotAllowedError' ? 'this browser didn’t allow copying a picture. Try Download image on your phone, or another browser'
        : err instanceof Error ? err.message : 'something went wrong';
      console.warn('[copy as image]', err);
      setToast(`!Couldn’t make the picture: ${why}`);
    } finally {
      setBusy(false);
    }
  };

  const phone = typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches;
  const copied = Boolean(toast) && !busy && !toast?.startsWith('!');
  const choice = 'flex w-full items-start gap-3 rounded-xl px-3 py-2.5 text-left hover:bg-card-2 focus-visible:bg-card-2';
  const trigger = (
    <button type="button" onClick={toggle} aria-label={`Share ${title}`} aria-expanded={image ? open : undefined} aria-haspopup={image ? 'dialog' : undefined}
      className={(quiet ? 'grid size-7 place-items-center rounded-full transition [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover:opacity-100 focus-visible:opacity-100 ' : 'grid size-8 place-items-center rounded-full ring-1 transition ') + (copied ? 'bg-leaf text-white ring-leaf opacity-100' : open ? 'text-ink ring-ink opacity-100' : quiet ? 'text-muted/70 hover:text-ink' : 'text-muted ring-line hover:text-ink hover:ring-ink')}>
      {copied ? <Check size={15} aria-hidden="true" /> : <Share2 size={15} aria-hidden="true" />}
    </button>
  );

  return (
    <div ref={box} data-capture-hide className={'relative shrink-0 ' + className}>
      {open ? trigger : <Tip text={`Share this ${what}. It shows a preview card where you paste it`} tint={tint}>{trigger}</Tip>}
      {open && image && (
        <>
          {/* On a phone the menu is a sheet from the bottom over a dimmed page. */}
          <div className="fixed inset-0 z-40 bg-ink/30 sm:hidden" aria-hidden="true" onClick={() => setOpen(false)} />
          <div role="dialog" aria-label={`Share ${title}`}
            className="pop rise fixed inset-x-0 bottom-0 z-50 rounded-t-[2rem] bg-card p-4 pb-[max(1rem,env(safe-area-inset-bottom))] text-ink sm:absolute sm:inset-x-auto sm:bottom-auto sm:right-0 sm:top-10 sm:w-72 sm:rounded-2xl sm:p-2">
            <div className="flex items-start gap-2 px-3 pb-1 pt-1 sm:pt-2">
              <p className="min-w-0 flex-1 truncate font-display text-lg leading-tight">Share {title}</p>
              <button type="button" onClick={() => setOpen(false)} className="grid size-8 shrink-0 place-items-center rounded-full bg-card-2 sm:hidden" aria-label="Close"><X size={16} aria-hidden="true" /></button>
            </div>
            <button type="button" onClick={link} className={choice}>
              <Link2 size={20} className="mt-0.5 shrink-0 text-sky" aria-hidden="true" />
              <span><span className="block font-bold">{phone ? 'Share link' : 'Copy link'}</span><span className="block text-xs text-muted">Shows a preview card where you paste it</span></span>
            </button>
            <button type="button" onClick={asImage} disabled={busy} className={choice}>
              {canCopyImage() ? <Camera size={20} className="mt-0.5 shrink-0 text-leaf" aria-hidden="true" /> : <Download size={20} className="mt-0.5 shrink-0 text-leaf" aria-hidden="true" />}
              <span><span className="block font-bold">{canCopyImage() ? 'Copy as image' : 'Download image'}</span><span className="block text-xs text-muted">A picture of it exactly as it looks here</span></span>
            </button>
            <button type="button" onClick={picture} className={choice}>
              <ImageIcon size={20} className="mt-0.5 shrink-0 text-plum" aria-hidden="true" />
              <span><span className="block font-bold">Share card</span><span className="block text-xs text-muted">{phone ? 'Send the summary card to an app' : 'Copies the summary card, to paste in Discord'}</span></span>
            </button>
          </div>
        </>
      )}
      {/* Drawn over the whole page, so a card or sheet around the button can't clip or move it. */}
      {toast && <SkinPortal><span role="status" className={'pop fixed bottom-24 left-1/2 z-[95] w-max max-w-[min(90vw,32rem)] -translate-x-1/2 rounded-2xl px-4 py-2 text-center text-sm font-bold text-white shadow-lg sm:bottom-8 ' + (toast.startsWith('!') ? 'bg-berry' : 'bg-ink')}>{toast.replace(/^!/, '')}</span></SkinPortal>}
    </div>
  );
}
