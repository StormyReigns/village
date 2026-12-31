'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { gameLaunchCheck } from '@/app/actions';
import { browserClient } from '@/lib/supabase/browser';

/**
 * Taking a game down, or putting one back, with why (docs/staff.md, "Taking a game down"): for ArchMods and the Admin, on the Staff
 * room's list of games and on the launch card. The database decides who may, and writes the log's line.
 */
export function GameDown({ gameId, title, down, onDone, onCancel }: { gameId: string; title: string; /** It's down now, so this puts it back. */ down: boolean; onDone: () => void; onCancel: () => void }) {
  const router = useRouter();
  const [why, setWhy] = useState(''), [busy, setBusy] = useState(false), [error, setError] = useState<string | null>(null);

  const send = async () => {
    const db = browserClient();
    if (!db || busy) return;
    setBusy(true);
    setError(null);
    const { error: e } = await db.rpc(down ? 'restore_game' : 'take_down_game', { gid: gameId, why: why.trim() });
    if (e) { setBusy(false); setError(/fetch|network/i.test(e.message) ? "Couldn't reach the village. Try again." : e.message); return; }
    // The front page has it, or doesn't, from the next look. If this can't be reached the game is still down or back.
    await gameLaunchCheck(gameId).catch(() => {});
    window.dispatchEvent(new Event('village:mods-changed'));
    onDone();
    router.refresh();
  };

  return (
    <form aria-label={down ? `Put ${title} back` : `Take ${title} down`} className="grid w-full basis-full gap-2 rounded-xl bg-card p-3 text-sm ring-1 ring-line" onSubmit={(e) => { e.preventDefault(); send(); }}>
      <label className="grid gap-1 font-bold">
        Why? Only staff see it.
        <input value={why} onChange={(e) => setWhy(e.target.value)} maxLength={300} autoFocus className="h-10 min-w-0 rounded-xl bg-card-2 px-3 font-normal outline-none ring-1 ring-line focus:ring-2 focus:ring-signal" />
      </label>
      <p className="text-xs text-muted">{down ? 'Everyone sees it again, as it was.' : 'Players won’t see it or its chats. Nothing is deleted, and you can put it back.'}</p>
      <span className="flex gap-2">
        <button type="submit" disabled={busy || why.trim().length < 3} className="btn-primary h-9 rounded-full px-3.5 font-bold disabled:opacity-50">{down ? 'Put it back' : 'Take it down'}</button>
        <button type="button" onClick={onCancel} className="h-9 rounded-full px-3.5 font-bold text-muted hover:text-ink">Cancel</button>
      </span>
      {error && <p role="alert" className="font-bold text-report">{error}</p>}
    </form>
  );
}
