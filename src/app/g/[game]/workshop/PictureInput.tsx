'use client';

import { useRef, useState } from 'react';
import { Crop, ImagePlus, Trash2 } from 'lucide-react';
import { EntryPiece } from '@/components/EntryPiece';
import { BlockIcon } from '@/components/Icon';
import { initials } from '@/components/app/entries';
import { pictureUrl } from '@/components/app/Pictures';
import type { Frame } from '@/lib/framing';
import { Framer } from './Framer';

/**
 * An entry's picture: shown whole in lists and on cards, and cut to the piece on share pictures and map pins, in place of its
 * symbol or initials. Uploads go to the same public bucket as guide pictures (game/you/file),
 * redrawn small, and the entry keeps the picture's web address as its `icon`. Framing it (where it sits
 * in the shape) opens right after an upload, and again from "Adjust framing"; it's kept as settings,
 * `iconFrame`, so the picture itself is never cut (src/lib/framing.ts).
 */
export function PictureInput({ value, frame, name, symbol, color, upload, onChange, onFrame, className = '' }: {
  value?: string; name: string; color: string; className?: string;
  frame?: Frame;
  onFrame: (frame: Frame | undefined) => void;
  /** The group symbol the piece shows without a picture, as in the app. */
  symbol?: string;
  /** Missing until you're signed in. */
  upload?: (file: File) => Promise<{ path: string } | string>;
  onChange: (icon: string | undefined) => void;
}) {
  const file = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');
  const [framing, setFraming] = useState(false);

  const pick = async (f?: File) => {
    if (!f || !upload) return;
    setBusy(true); setNote('');
    const res = await upload(f);
    setBusy(false);
    if (typeof res === 'string') setNote(res);
    else { onChange(pictureUrl(res.path)); setFraming(true); }
  };

  return (
    <div role="group" aria-labelledby="picture-label" className={'flex items-center gap-3 ' + className}>
      <EntryPiece size={64} color={color} image={value} frame={frame} outline={busy} ink={color}>{value ? null : symbol ? <BlockIcon name={symbol} size={13} strokeWidth={2.4} /> : initials(name) || null}</EntryPiece>
      <div className="grid min-w-0 flex-1 gap-1">
        <span id="picture-label" className="text-sm font-bold">Picture <span className="font-normal text-muted">(optional)</span></span>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={() => file.current?.click()} disabled={!upload || busy}
            className="btn-quiet inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-bold disabled:opacity-50">
            <ImagePlus size={15} aria-hidden="true" /> {busy ? 'Uploading…' : value ? 'Replace' : 'Upload a picture'}
          </button>
          {value && !busy && (
            // Anyone who can edit the entry can reframe it, without uploading again.
            <button type="button" onClick={() => setFraming(true)} className="btn-quiet inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-bold">
              <Crop size={15} aria-hidden="true" /> Adjust framing
            </button>
          )}
          {value && !busy && (
            <button type="button" onClick={() => onChange(undefined)} className="inline-flex items-center gap-1 rounded-full px-2 py-1.5 text-sm font-bold text-muted hover:text-berry">
              <Trash2 size={14} aria-hidden="true" /> Remove
            </button>
          )}
        </div>
        <span className={'text-xs ' + (note ? 'text-berry' : 'text-muted')} role={note ? 'alert' : undefined}>
          {note || (upload ? 'A portrait or icon, shown whole. Game art is fine: say where it came from in Source.' : 'You can add a picture once you’re signed in.')}
        </span>
      </div>
      {framing && value && (
        <Framer src={value} frame={frame} color={color} name={name}
          onDone={(f) => { onFrame(f); setFraming(false); }} onCancel={() => setFraming(false)} />
      )}
      <input ref={file} type="file" accept="image/*" hidden onChange={(e) => { pick(e.target.files?.[0]); e.target.value = ''; }} />
    </div>
  );
}
