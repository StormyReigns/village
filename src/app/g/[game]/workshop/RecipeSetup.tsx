'use client';

import { Plus } from 'lucide-react';
import type { FieldDef } from '@/data/pages';
import { fieldPart } from '@/lib/changes';
import { tickWord } from '@/lib/collect';
import { DEADLINE, DESCRIPTION, RECIPE_FIELDS } from '@/lib/fields';
import { RECIPE_PARTS, fitsPart, isRecipes, recipeParts, withParts, type RecipePart } from '@/lib/recipes';

// The top of a Checklist's Set up (docs/blocks/checklist.md, "Recipes", Build 83): whether each entry is a line to tick or a recipe, and
// for a recipe, which field is which. It only changes how the Block's fields are described: no entry and no tick is touched.

const LOOKS = [
  { on: false, name: 'A line to tick', eg: 'Last chances, hearts' },
  { on: true, name: 'A recipe', eg: 'What it needs and what it gives: habitats, dishes, crafts' },
];
const input = 'min-w-0 flex-1 rounded-xl bg-card px-2.5 py-1.5 text-sm font-bold ring-1 ring-line outline-none focus:ring-2 focus:ring-sky pointer-coarse:min-h-11';

export function RecipeSetup({ fields, sideName, onChange }: {
  fields: FieldDef[];
  /** What an other side is called: it's named in the other Block's Set up. */
  sideName: (f: FieldDef) => string;
  onChange: (fields: FieldDef[]) => void;
}) {
  const block = { type: 'checklist' as const, fields }, on = isRecipes(block);
  const parts = recipeParts(block);
  const keys = (p = parts) => Object.fromEntries(Object.entries(p).map(([k, f]) => [k, f?.key])) as Partial<Record<RecipePart, string>>;
  const about = fields.find((f) => f.key === DESCRIPTION);
  const look = (recipe: boolean) => {
    if (recipe === on) return;
    if (!recipe) { onChange(withParts(fields, {}).map((f) => (f.key === DESCRIPTION ? { ...f, recipes: undefined } : f))); return; }
    // The parts are filled in, so the usual change is this one tap. A list of recipes doesn't start over.
    onChange(withParts(fields, keys()).map((f) => (f.key === DESCRIPTION ? { ...f, recipes: true } : f.key === DEADLINE && f.over ? { ...f, over: undefined } : f)));
  };
  const pick = (part: RecipePart, key: string) => {
    // A field is one part at most: picked here, it's no longer another.
    const next = Object.fromEntries(Object.entries(keys()).filter(([p, k]) => p !== part && k !== key)) as Partial<Record<RecipePart, string>>;
    if (key) next[part] = key;
    onChange(withParts(fields, next));
  };
  const add = (part: RecipePart) => {
    const f = RECIPE_FIELDS.find((x) => x.part === part)!, base = part === 'how' ? 'How' : f.key;
    let key = base;
    for (let n = 2; fields.some((x) => x.key.toLowerCase() === key.toLowerCase()); n++) key = `${base} ${n}`;
    onChange(withParts([...fields, { ...f, key, recipes: undefined }], { ...keys(), [part]: key }));
  };
  return (
    <div data-recipe-setup className="mb-3 grid gap-3 rounded-2xl bg-card px-3 py-2.5 ring-1 ring-line">
      <div role="radiogroup" aria-label="Each entry looks like" className="grid gap-1.5">
        <span className="text-sm font-bold">Each entry looks like</span>
        <div className="grid gap-1.5 sm:grid-cols-2">
          {LOOKS.map((l) => (
            <button key={l.name} type="button" role="radio" aria-checked={l.on === on} onClick={() => look(l.on)}
              className={'rounded-xl px-3 py-2 text-left ring-1 ' + (l.on === on ? 'bg-signal text-ink ring-signal' : 'bg-card ring-line hover:ring-ink')}>
              <span className="block text-sm font-bold leading-tight">{l.name}</span>
              <span className={'block text-xs leading-snug ' + (l.on === on ? 'text-ink/75' : 'text-muted')}>{l.eg}</span>
            </button>
          ))}
        </div>
      </div>
      {on && (
        <div className="grid gap-2 border-t border-line pt-2.5">
          <p className="text-sm"><span className="font-bold">Which field is which?</span> <span className="text-muted">Filled in for you. Change any that’s wrong.</span></p>
          {RECIPE_PARTS.map(({ part, name, hint }) => {
            const at = parts[part], now = at?.key ?? '';
            return (
              <div key={part} data-field-row={at && fieldPart(at)} className="grid scroll-mt-12 rounded-xl gap-x-3 gap-y-1 sm:grid-cols-[9rem_minmax(0,1fr)] sm:items-center">
                <label htmlFor={`part-${part}`} className="text-sm font-bold leading-tight">{name}<span className="block text-xs font-normal text-muted">{hint}</span></label>
                <div className="flex min-w-0 items-center gap-1.5">
                  <select id={`part-${part}`} value={now} onChange={(e) => pick(part, e.target.value)} className={input}>
                    <option value="">None</option>
                    {fields.filter((f) => f.key === now || (!f.off && fitsPart(f, part))).map((f) => <option key={f.key} value={f.key}>{sideName(f)}</option>)}
                  </select>
                  {!now && (
                    <button type="button" onClick={() => add(part)} aria-label={`Add a field for ${name}`} className="inline-flex shrink-0 items-center gap-1 rounded-full bg-card px-3 py-1.5 text-sm font-bold ring-1 ring-line hover:ring-ink pointer-coarse:min-h-11">
                      <Plus size={14} aria-hidden="true" /> New field
                    </button>
                  )}
                </div>
              </div>
            );
          })}
          <label className="grid gap-x-3 gap-y-1 text-sm font-bold sm:grid-cols-[9rem_minmax(0,1fr)] sm:items-center">
            One that’s ticked is
            <input value={about?.ticked ?? ''} maxLength={20} placeholder={tickWord({ type: 'checklist', fields: fields.map((f) => (f.key === DESCRIPTION ? { ...f, ticked: undefined } : f)) })} aria-label="Word for a ticked one"
              onChange={(e) => onChange(fields.map((f) => (f.key === DESCRIPTION ? { ...f, ticked: e.target.value || undefined } : f)))} className={input} />
          </label>
        </div>
      )}
    </div>
  );
}
