'use client';

import { domToBlob } from 'modern-screenshot';
import { WORD_CLASS, WORD_PARTS } from '@/lib/wordmark';
import { setCapturing } from './capturing';

// "Copy as image" (docs/blocks/discord.md): a literal picture of a Block or entry, the same
// component the page shows, in the current skin. The element is copied into a hidden frame 800px
// wide that loads the site's own styles, so phones and computers make the same picture (the
// layout follows the frame's width, not the screen's). Folded parts open first (useCapturing),
// scrolling parts are let out to their full length, controls are left out (data-capture-hide),
// and a slim footer says where it's from. Very tall ones are cut at 2,400px with "Continued in
// Village". Drawn at twice the size, so it stays sharp in Discord.

export const CAPTURE_WIDTH = 800;
export const CAPTURE_MAX = 2400;
const PAD = 20;

export interface CaptureFooter { game: string; builtBy?: string | null; updated?: string | null }
export interface CaptureResult { blob: Blob; cut: boolean; failed: string[] }

const frames = (n: number) => new Promise<void>((done) => { let i = 0; const tick = () => (++i >= n ? done() : requestAnimationFrame(tick)); requestAnimationFrame(tick); });
const wait = (ms: number) => new Promise<void>((done) => setTimeout(done, ms));

/** The page's backdrop behind an element (its Page tint, a skin's sky): the nearest solid color and the nearest
 *  pattern above it, skipping see-through overlays; with no solid color, the skin's own paper color. */
function backdropOf(el: HTMLElement) {
  const alphaOf = (c: string) => { const m = c.match(/rgba?\(([^)]+)\)/); const parts = m?.[1].split(/[ ,/]+/).filter(Boolean) ?? []; return parts.length > 3 ? Number(parts[3]) : m ? 1 : 0; };
  let color = '';
  let image: CSSStyleDeclaration | null = null;
  // The nearest solid color wins; a pattern on the way there (a skin's sky) comes with the skin's paper color under it.
  for (let p = el.parentElement; p; p = p.parentElement) {
    const cs = getComputedStyle(p);
    if (alphaOf(cs.backgroundColor) >= 0.95) { color = cs.backgroundColor; if (cs.backgroundImage !== 'none') image = cs; break; }
    if (cs.backgroundImage !== 'none') { image = cs; break; }
  }
  const paper = getComputedStyle(el).getPropertyValue('--paper').trim();
  return {
    backgroundColor: color || paper || getComputedStyle(document.body).backgroundColor,
    ...(image ? { backgroundImage: image.backgroundImage, backgroundSize: image.backgroundSize, backgroundPosition: image.backgroundPosition, backgroundRepeat: image.backgroundRepeat } : {}),
  };
}

/** The copy, ready for its picture: controls out, scrolling parts at full length, no animation, pictures loading now. */
function tidy(orig: HTMLElement, clone: HTMLElement) {
  const o = [orig, ...orig.querySelectorAll<HTMLElement>('*')];
  const c = [clone, ...clone.querySelectorAll<HTMLElement>('*')];
  const drop: Element[] = [];
  const letOut = (el: HTMLElement | null) => { for (let p = el; p; p = p === clone ? null : p.parentElement) { p.style.maxHeight = 'none'; if (p !== el) p.style.height = 'auto'; } };
  o.forEach((src, i) => {
    const el = c[i];
    if (!el?.style) return;
    if (src.hasAttribute('data-capture-hide') || src.tagName === 'IFRAME' || src.getAttribute('role') === 'tooltip') { drop.push(el); return; }
    const cs = getComputedStyle(src);
    el.style.animation = 'none';
    el.style.transition = 'none';
    // A part that scrolls (an entry's sheet, a list) shows everything instead, and so do the boxes around it.
    if (/(auto|scroll)/.test(cs.overflowY) && src.scrollHeight > src.clientHeight + 1) {
      el.style.overflowY = 'visible'; el.style.height = 'auto'; el.style.minHeight = '0';
      letOut(el);
    }
    // A sideways row of chips (ScrollRow) wraps onto more lines instead of hiding what's off to the side. A
    // sideways grid (an Items group) keeps the page's look, fade and all: it can't wrap without becoming another layout.
    if (/(auto|scroll)/.test(cs.overflowX) && src.scrollWidth > src.clientWidth + 1 && cs.display.includes('flex')) {
      el.style.overflowX = 'visible'; el.style.flexWrap = 'wrap'; el.style.maskImage = 'none'; el.style.setProperty('-webkit-mask-image', 'none');
    }
    // Pictures held back until the page is first touched (LongList.tsx) are all in the picture.
    el.removeAttribute('data-pictures-wait');
    if (el instanceof HTMLImageElement) { el.loading = 'eager'; el.decoding = 'sync'; }
  });
  drop.forEach((el) => el.remove());
  // Its own height too: an entry's sheet is as tall as the screen on a phone, however little is in it.
  Object.assign(clone.style, { width: '100%', height: 'auto', maxWidth: 'none', margin: '0', transform: 'none', position: 'relative', inset: 'auto', maxHeight: 'none', opacity: '1' });
}

/** A hidden frame 800px wide with the site's styles, and empty copies of the element's wrappers (they carry the skin and the game's colors). */
async function makeFrame(target: HTMLElement) {
  const iframe = document.createElement('iframe');
  iframe.setAttribute('aria-hidden', 'true');
  iframe.tabIndex = -1;
  Object.assign(iframe.style, { position: 'fixed', left: '-12000px', top: '0', width: `${CAPTURE_WIDTH}px`, height: `${CAPTURE_MAX + 400}px`, border: '0', pointerEvents: 'none' });
  document.body.appendChild(iframe);
  const doc = iframe.contentDocument!;
  doc.open();
  doc.write('<!DOCTYPE html><html><head><meta charset="utf-8"><base href="' + location.origin + '/"></head><body></body></html>');
  doc.close();
  doc.documentElement.className = document.documentElement.className;
  doc.documentElement.lang = document.documentElement.lang;
  doc.body.className = document.body.className;
  Object.assign(doc.body.style, { margin: '0', background: 'transparent', minHeight: '0' });
  // The site's own styles: stylesheets and style tags (fonts included), waited for.
  const loads: Promise<unknown>[] = [];
  for (const s of document.querySelectorAll<HTMLLinkElement | HTMLStyleElement>('link[rel="stylesheet"], style')) {
    const copy = doc.importNode(s, true) as HTMLLinkElement | HTMLStyleElement;
    if (copy instanceof HTMLLinkElement) loads.push(new Promise((done) => { copy.onload = done; copy.onerror = done; setTimeout(done, 4000); }));
    doc.head.appendChild(copy);
  }
  await Promise.all(loads);
  // Its wrappers, outermost first, as plain boxes: their attributes and variables, not their layout.
  const chain: HTMLElement[] = [];
  for (let p = target.parentElement; p && p !== document.body; p = p.parentElement) chain.unshift(p);
  let into: HTMLElement = doc.body;
  for (const p of chain) {
    const box = doc.createElement('div');
    for (const a of p.attributes) if (a.name === 'class' || a.name === 'style' || a.name.startsWith('data-')) box.setAttribute(a.name, a.value);
    Object.assign(box.style, { display: 'block', position: 'relative', inset: 'auto', width: 'auto', minWidth: '0', maxWidth: 'none', height: 'auto', minHeight: '0', maxHeight: 'none', margin: '0', padding: '0', overflow: 'visible', transform: 'none', background: 'none', backdropFilter: 'none', boxShadow: 'none', border: '0', gap: '0' });
    into.appendChild(box);
    into = box;
  }
  return { iframe, doc, into };
}

/** The footer inside the picture: the Village mark, the game, who built it and when it last changed. */
function footerOf(doc: Document, f: CaptureFooter) {
  const el = doc.createElement('div');
  // The skin's own card and words (no fixed colors), so it reads in a dark skin too.
  el.className = 'flex items-center gap-3 rounded-2xl bg-card px-4 py-2.5 text-sm ring-1 ring-line';
  el.style.color = 'var(--ink)';
  el.style.marginTop = '12px';
  const logo = doc.createElement('img');
  logo.src = `${location.origin}/brand/header-mark.svg`;
  logo.alt = '';
  Object.assign(logo.style, { width: '30px', height: '24px', objectFit: 'contain', flexShrink: '0' });
  const words = (text: string, cls: string) => { const s = doc.createElement('span'); s.className = cls; s.textContent = text; return s; };
  // The wordmark, as `Wordmark` draws it (Logo.tsx).
  const name = words('', `${WORD_CLASS} shrink-0 text-base`);
  name.append(words('village', 'invisible'), ...WORD_PARTS.map(({ box, word }) => {
    const part = words('', ''), text = words('village', '');
    Object.assign(part.style, box);
    Object.assign(text.style, word);
    part.append(text);
    return part;
  }));
  el.append(logo, name, words(f.game, 'font-bold text-muted'));
  const right = doc.createElement('span');
  right.className = 'ml-auto flex items-center gap-3 text-muted';
  if (f.builtBy) right.append(words(`Built by ${f.builtBy}`, 'font-bold'));
  if (f.updated) right.append(words(`Updated ${f.updated}`, ''));
  el.append(right);
  return el;
}

/** Every picture in the frame, loaded (or given up on after a few seconds). */
async function picturesLoaded(doc: Document) {
  const imgs = [...doc.images];
  await Promise.all(imgs.map((img) => Promise.race([img.decode().catch(() => undefined), wait(5000)])));
  await Promise.race([doc.fonts.ready, wait(4000)]);
}

/** Pictures from other sites through our own address when they don't allow being drawn (src/app/api/picture). */
function picturesFetcher(failed: string[]) {
  return async (url: string): Promise<string | false> => {
    if (url.startsWith('data:') || url.startsWith(location.origin)) return false;
    const asData = (b: Blob) => new Promise<string>((done, fail) => { const r = new FileReader(); r.onload = () => done(String(r.result)); r.onerror = fail; r.readAsDataURL(b); });
    try {
      const res = await fetch(url, { mode: 'cors', cache: 'force-cache' });
      if (res.ok) return asData(await res.blob());
    } catch { /* not allowed straight: try our own address */ }
    try {
      const res = await fetch(`/api/picture?u=${encodeURIComponent(url)}`);
      if (res.ok) return asData(await res.blob());
    } catch { /* below */ }
    failed.push(new URL(url).host);
    return false;
  };
}

/** A PNG of this Block or entry, as the page shows it, 800px wide (or `width`: a builder card is small) at twice the size. No
 *  footer (null) for something that already carries the Village mark, like a builder card. */
export async function captureElement(target: HTMLElement, footer: CaptureFooter | null, { width = CAPTURE_WIDTH }: { width?: number } = {}): Promise<CaptureResult> {
  setCapturing(true);
  let made: Awaited<ReturnType<typeof makeFrame>> | null = null;
  try {
    // Let folded parts open (React draws them on the next frames).
    await frames(3);
    const clone = target.cloneNode(true) as HTMLElement;
    tidy(target, clone);
    made = await makeFrame(target);
    const { doc, into } = made;
    const frame = doc.createElement('div');
    Object.assign(frame.style, { width: `${width}px`, boxSizing: 'border-box', padding: `${PAD}px`, ...backdropOf(target) });
    const body = doc.createElement('div');
    body.style.position = 'relative';
    body.appendChild(doc.adoptNode(clone));
    frame.append(body, ...(footer ? [footerOf(doc, footer)] : []));
    into.appendChild(frame);
    await picturesLoaded(doc);
    await frames(2);
    // Very tall: cut at 2,400px with a fade and "Continued in Village".
    let cut = false;
    if (frame.offsetHeight > CAPTURE_MAX) {
      cut = true;
      const more = doc.createElement('div');
      more.className = 'mt-2 rounded-2xl bg-card px-4 py-2 text-center text-sm font-bold ring-1 ring-line';
      more.style.color = 'var(--ink)';
      more.textContent = 'Continued in Village';
      frame.insertBefore(more, body.nextSibling);
      const keep = CAPTURE_MAX - (frame.offsetHeight - body.offsetHeight);
      Object.assign(body.style, { height: `${Math.max(200, keep)}px`, overflow: 'hidden' });
      const fade = doc.createElement('div');
      Object.assign(fade.style, { position: 'absolute', left: '0', right: '0', bottom: '0', height: '90px', background: `linear-gradient(to bottom, transparent, ${frame.style.backgroundColor || 'white'})` });
      body.appendChild(fade);
      await frames(1);
    }
    const failed: string[] = [];
    const blob = await domToBlob(frame, { scale: 2, width, type: 'image/png', timeout: 8000, fetchFn: picturesFetcher(failed) });
    if (!blob || blob.size < 1000) throw new Error('the picture came out empty');
    return { blob, cut, failed: [...new Set(failed)] };
  } finally {
    made?.iframe.remove();
    setCapturing(false);
  }
}
