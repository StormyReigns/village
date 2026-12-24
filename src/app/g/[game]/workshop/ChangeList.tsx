import type { changesBetween } from '@/lib/changes';

// On its own, not in EntryForm.tsx: the chat shows a draft's changes, and must not bring the whole editor with them
// (docs/forums.md, "Fast to open").

/** Old and new, side by side, for each field that changes. */
export function ChangeList({ changes }: { changes: ReturnType<typeof changesBetween> }) {
  return (
    <ul className="mt-2 grid gap-2 text-sm">
      {changes.map((c) => (
        <li key={c.label}>
          <p className="font-bold">{c.label}</p>
          {c.before && <p className="whitespace-pre-wrap rounded-lg bg-berry-soft px-2 py-1 text-berry line-through decoration-berry/50">{c.before}</p>}
          {c.after
            ? <p className="mt-0.5 whitespace-pre-wrap rounded-lg bg-leaf-soft px-2 py-1 text-leaf">{c.after}</p>
            : <p className="mt-0.5 text-xs text-muted">Removed</p>}
        </li>
      ))}
    </ul>
  );
}
