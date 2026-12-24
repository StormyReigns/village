'use client';

import { useState } from 'react';
import { imageUrl, shrunk, type Attachment } from '../useWorkshop';

/** One picture in a chat: a copy shrunk to its size on screen (`px`, the widest it's drawn), marked `data-there` once it's
 *  in. If the shrunk copy can't be had it asks for the picture itself, and only then is it gone. */
export function Picture({ a, px, alt, className, onGone }: { a: Attachment; px: number; alt: string; className?: string; onGone?: () => void }) {
  const [plain, setPlain] = useState(false);
  const [there, setThere] = useState(false);
  const small = plain ? undefined : shrunk(a, px);
  return (
    // eslint-disable-next-line @next/next/no-img-element -- a villager's picture from our own storage, any size
    <img src={imageUrl(a.path)} srcSet={small} alt={alt} loading="lazy" decoding="async" className={className} data-there={there ? '' : undefined}
      ref={(el) => { if (el?.complete && el.naturalWidth && !there) setThere(true); }} onLoad={() => setThere(true)}
      onError={() => (small ? setPlain(true) : onGone?.())} />
  );
}
