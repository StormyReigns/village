'use client';

import { useState } from 'react';
import { Check, Plus, Sparkles, Trash2 } from 'lucide-react';
import { SymbolBadge } from '@/components/GameSymbol';
import { Tip } from '@/components/Tip';
import { GROUP_NAMES, LIBRARY, MAX_GAME_SYMBOLS, SYMBOL_HUES, fromLibrary, type GameSymbol, type SymbolGroup } from '@/lib/symbol-library';

// A game's symbol set, in Game settings (docs/blocks/items.md, "Symbols"): the symbols the game uses, each picked
// from Village's library and given the game's own name and a Page hue. Items are tagged only from this set, so the
// same thing always has the same symbol. An id never changes, so renaming or recoloring keeps every tag.

const box = 'w-full rounded-xl bg-card px-3 py-2 text-sm ring-1 ring-line outline-none focus:ring-2 focus:ring-signal';

export function SymbolSetEditor({ set, onChange }: { set: GameSymbol[]; onChange: (next: GameSymbol[]) => void }) {
  const [library, setLibrary] = useState(false);
  const patch = (id: string, p: Partial<GameSymbol>) => onChange(set.map((s) => (s.id === id ? { ...s, ...p } : s)));
  const groups = Object.keys(GROUP_NAMES) as SymbolGroup[];
  const full = set.length >= MAX_GAME_SYMBOLS;
  return (
    <section aria-labelledby="symbols-title" className="grid gap-2 rounded-2xl bg-card p-3 ring-1 ring-line">
      <h3 id="symbols-title" className="flex items-center gap-1.5 font-bold"><Sparkles size={15} aria-hidden="true" /> Symbols <span className="font-normal text-muted">{set.length}</span></h3>
      <p className="text-xs text-muted">Elements, status effects and traits this game uses. Items pick from these only, so Fire always looks like Fire. Rename one to the game&apos;s own word; its items keep it.</p>
      {set.length > 0 && (
        <ul className="grid gap-1.5">
          {set.map((s) => (
            <li key={s.id} className="grid gap-1.5 rounded-xl bg-card-2/60 p-2">
              <div className="flex items-center gap-2">
                <SymbolBadge s={s} size={28} tip={false} />
                <input value={s.name} onChange={(e) => patch(s.id, { name: e.target.value })} maxLength={40} aria-label={`Name of the ${s.name || 'new'} symbol`} className={box + ' min-w-0 flex-1 font-bold'} />
                <button type="button" onClick={() => onChange(set.filter((x) => x.id !== s.id))} aria-label={`Remove ${s.name}`}
                  className="grid size-8 shrink-0 place-items-center rounded-full text-muted hover:bg-card hover:text-berry"><Trash2 size={15} aria-hidden="true" /></button>
              </div>
              <div role="radiogroup" aria-label={`Color of ${s.name}`} className="flex flex-wrap gap-1.5 pl-9">
                {SYMBOL_HUES.map((h) => (
                  <button key={h} type="button" role="radio" aria-checked={s.color === h} aria-label={h} onClick={() => patch(s.id, { color: h })}
                    className={'size-6 rounded-full ' + (s.color === h ? 'ring-2 ring-ink ring-offset-2 ring-offset-card' : '')} style={{ background: `var(--${h})` }} />
                ))}
              </div>
            </li>
          ))}
        </ul>
      )}
      {library ? (
        <div className="grid gap-3 rounded-xl bg-card-2/60 p-2">
          {groups.map((g) => (
            <div key={g}>
              <h4 className="mb-1 text-xs font-bold text-muted">{GROUP_NAMES[g]}</h4>
              <ul className="grid grid-cols-[repeat(auto-fill,minmax(4.5rem,1fr))] gap-1">
                {LIBRARY.filter((l) => l.group === g).map((l) => {
                  const have = set.some((s) => s.id === l.id);
                  return (
                    <li key={l.id}>
                      <Tip bare text={have ? `${l.name} is in the set. Tap to add another from it` : `Add ${l.name}`}>
                        <button type="button" disabled={full} onClick={() => onChange([...set, fromLibrary(l, set)])} aria-label={`Add ${l.name}`}
                          className={'grid w-full justify-items-center gap-1 rounded-lg p-1.5 text-center text-[11px] leading-tight hover:bg-card disabled:opacity-40 ' + (have ? 'font-bold' : 'text-muted')}>
                          <span className="relative"><SymbolBadge s={{ ...l }} size={26} tip={false} />
                            {have && <span className="absolute -right-1.5 -top-1.5 grid size-3.5 place-items-center rounded-full bg-ink text-white"><Check size={9} strokeWidth={3.5} aria-hidden="true" /></span>}</span>
                          {l.name}
                        </button>
                      </Tip>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
          <button type="button" onClick={() => setLibrary(false)} className="justify-self-start rounded-full px-3 py-1.5 text-sm font-bold ring-1 ring-line hover:ring-ink">Done adding</button>
        </div>
      ) : (
        <button type="button" onClick={() => setLibrary(true)} disabled={full} className="inline-flex items-center gap-1.5 justify-self-start rounded-full px-3 py-1.5 text-sm font-bold ring-1 ring-line hover:ring-ink disabled:opacity-50">
          <Plus size={15} aria-hidden="true" /> Add from the library
        </button>
      )}
    </section>
  );
}
