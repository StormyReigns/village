/** What undoing a sheet did, as undo_batch answers (20270123000000_put_back.sql). `names`: the entries left as they are. */
export interface Undone { back: number; out: number; left: number; already?: number; names?: string[] }

/** In words: "12 put back, 3 taken out. 2 left as they are, because they changed since: Cai, Goliath." */
export function undoneWords({ back, out, left, already = 0, names = [] }: Undone): string {
  const did = [back && `${back} put back`, out && `${out} taken out`].filter(Boolean).join(', ') || 'Nothing had to change';
  const few = names.slice(0, 5), more = names.length - few.length;
  return `${did}.${left ? ` ${left} left as ${left === 1 ? 'it is, because it' : 'they are, because they'} changed since${few.length ? `: ${few.join(', ')}${more ? ` and ${more} more` : ''}` : ''}.` : ''}${
    already ? ` ${already} ${already === 1 ? 'was' : 'were'} already right, or out of the app.` : ''}`;
}
