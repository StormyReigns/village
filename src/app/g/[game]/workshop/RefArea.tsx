'use client';

import { createContext, useContext, useId, useRef, useState } from 'react';
import { typedMark } from '@/lib/refs';
import { PICK_ROWS, findThings, type PickThing } from '@/lib/thing-search';
import { fromBox, toBox, type Picked } from '@/lib/text-refs';
import { ThingRow } from '@/components/chat/Picker';

/** What "#" can point at while a guide is written: this game's things, and whether its spoilers may be offered. */
export const GuideRefs = createContext<{ game: string; things: PickThing[]; spoilers: boolean } | null>(null);

/**
 * A box for a guide's words where "#" links to a step, a guide or anything else in the app, as in a chat (docs/chat.md, "Step 8").
 * It reads "#Water Temple, step 3"; what's kept is the step's own code (src/lib/text-refs.ts), so the link holds.
 */
export function RefArea({ value, onChange, oneLine = false, onEnter, ...rest }: {
  value: string; onChange: (text: string) => void;
  /** A step is one line. */
  oneLine?: boolean;
  /** Enter, where it isn't a new line. */
  onEnter?: () => void;
} & Omit<React.TextareaHTMLAttributes<HTMLTextAreaElement>, 'value' | 'onChange' | 'onKeyDown'>) {
  const refs = useContext(GuideRefs), listId = useId(), area = useRef<HTMLTextAreaElement>(null);
  const nameOf = (key: string) => refs?.things.find((t) => t.key === key)?.name ?? null;
  const [box, setBox] = useState(() => toBox(value, nameOf));
  // What this box last said, so words changed from outside (another step moved here) are read afresh.
  const [said, setSaid] = useState(value);
  if (value !== said) { setSaid(value); setBox(toBox(value, nameOf)); }
  const [caret, setCaret] = useState(0), [shut, setShut] = useState<number | null>(null), [on, setOn] = useState(0), [here, setHere] = useState(false);

  const say = (text: string, picked: Picked[]) => { const next = fromBox(text, picked); setBox({ text, picked }); setSaid(next); onChange(next); };
  const typed = here && refs ? typedMark(box.text, caret, box.picked.map((p) => p.label)) : null;
  const query = typed?.mark === '#' && shut !== typed.start ? typed.query.trim() : '';
  const list = query && refs ? findThings(refs.things, query, () => refs.spoilers).slice(0, PICK_ROWS) : [];
  const at = Math.min(on, list.length - 1);
  const pick = (t: PickThing) => {
    // Two things by one name: the second says which kind it is.
    const label = box.picked.some((p) => p.label === t.name && p.key !== t.key) ? `${t.name} (${t.of ?? t.tag})` : t.name;
    const put = `#${label} `, end = typed!.start + put.length;
    say(box.text.slice(0, typed!.start) + put + box.text.slice(caret), box.picked.some((p) => p.label === label) ? box.picked : [...box.picked, { label, key: t.key }]);
    setCaret(end);
    requestAnimationFrame(() => { area.current?.focus(); area.current?.setSelectionRange(end, end); });
  };
  const follow = (e: { currentTarget: HTMLTextAreaElement }) => setCaret(e.currentTarget.selectionStart);
  return (
    <div className="grid min-w-0 flex-1 gap-1">
      <textarea {...rest} ref={area} value={box.text} onFocus={() => setHere(true)} onBlur={() => setHere(false)} onSelect={follow}
        aria-autocomplete="list" aria-controls={list.length ? listId : undefined} aria-activedescendant={list.length ? `${listId}-${at}` : undefined}
        onChange={(e) => { setOn(0); follow(e); say(oneLine ? e.target.value.replace(/\n/g, ' ') : e.target.value, box.picked); }}
        onKeyDown={(e) => {
          if (e.nativeEvent.isComposing) return;
          if (list.length) {
            if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); setOn((at + (e.key === 'ArrowDown' ? 1 : list.length - 1)) % list.length); return; }
            if (e.key === 'Enter' || e.key === 'Tab') { e.preventDefault(); pick(list[at]); return; }
            if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); setShut(typed!.start); return; }
          }
          if (e.key === 'Enter' && !e.shiftKey && onEnter) { e.preventDefault(); onEnter(); }
        }} />
      {list.length > 0 && (
        <ul id={listId} role="listbox" aria-label="Link to" className="thin-scroll grid max-h-64 overflow-y-auto rounded-2xl bg-card p-1 shadow-soft ring-1 ring-line">
          {list.map((t, i) => (
            <li key={t.key} id={`${listId}-${i}`} role="option" aria-selected={i === at} onMouseDown={(e) => e.preventDefault()} onClick={() => pick(t)}
              className={'flex min-h-11 cursor-pointer items-center gap-2 rounded-xl px-2 py-1 ' + (i === at ? 'bg-card-2' : 'hover:bg-card-2')}><ThingRow thing={{ ...t, game: refs!.game }} /></li>
          ))}
        </ul>
      )}
    </div>
  );
}
