'use client';

import { useState } from 'react';
import { browserClient } from '@/lib/supabase/browser';

/**
 * Under "Your report was sent" (docs/staff.md, "The message to the reporter"): whether they'd like to hear back. Their answer
 * shows on the report in the Staff Room, and they can change it.
 */
export function ReportAnswer({ flag, answer }: { flag: number; answer?: boolean }) {
  // What was just pressed, until the inbox has it.
  const [said, setSaid] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const now = said ?? answer;
  const say = async (wants: boolean) => {
    const db = browserClient();
    if (!db || busy || now === wants) return;
    setBusy(true);
    setError(null);
    const { error: e } = await db.rpc('answer_report', { p_flag: flag, p_wants: wants });
    setBusy(false);
    if (e) setError(/fetch|network/i.test(e.message) ? "Couldn't reach the village. Try again." : e.message); else setSaid(wants);
  };
  const choice = (wants: boolean, label: string) => (
    <button type="button" aria-pressed={now === wants} disabled={busy} onClick={() => say(wants)}
      className={'min-h-9 min-w-16 rounded-full px-4 text-sm font-bold ring-1 disabled:opacity-50 ' + (now === wants ? 'bg-ink text-paper ring-ink' : 'bg-card ring-line hover:ring-ink')}>{label}</button>
  );
  return (
    <span role="group" aria-label="Do you require an update from the staff team?" className="mt-1.5 block">
      <span className="block font-bold">Do you require an update from the staff team?</span>
      <span className="mt-1.5 flex flex-wrap items-center gap-2">
        {choice(true, 'Yes')}{choice(false, 'No')}
        {typeof now === 'boolean' && !busy && <span role="status" className="text-xs text-muted">{now ? 'The staff can see you’d like one.' : 'Got it, no update needed.'}</span>}
      </span>
      <span className="mt-1.5 block text-xs text-muted">Certain details may not be shared with the reporter, and the individual reported will never know who reported them.</span>
      {error && <span role="alert" className="mt-1 block text-xs font-bold text-berry">{error}</span>}
    </span>
  );
}
