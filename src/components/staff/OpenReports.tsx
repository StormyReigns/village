'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { CheckCircle2, EyeOff, Flag } from 'lucide-react';
import { browserClient } from '@/lib/supabase/browser';
import { isPostThread } from '@/lib/chat-data';
import { ownPictures } from '@/lib/forum';
import { signalLine } from '@/lib/live-signals';
import { holdsMessage, gatherReports, reasonLabel, reportedThing, reportHref, type OpenReport, type ReportRow } from '@/lib/reports';
import { firstLine, messagePlace, useMessage, type FoundMessage } from '@/components/forum/linked';
import { reportSeen, reportsChanged } from '@/components/chat/badge';
import { settlePictures } from '@/components/chat/PutAway';
import { MuteControl } from './MuteControl';
import { NameReset } from './NameReset';

/** Open reports, live. Null until they're in, or if they can't be read (nothing shows then). */
function useOpenReports() {
  const [rows, setRows] = useState<ReportRow[] | null>(null);
  const load = useCallback(async () => {
    const { data, error } = await browserClient()?.rpc('staff_reports') ?? { data: null, error: true };
    // One that couldn't be read keeps what it had.
    if (!error) setRows((data ?? []) as ReportRow[]);
  }, []);
  useEffect(() => {
    const db = browserClient();
    if (!db) return;
    const look = () => { load().catch(() => {}); };
    look();
    const poll = setInterval(look, 30_000);
    const line = db.channel(`staff-reports:${Math.random().toString(36).slice(2)}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'flags' }, look).subscribe();
    return () => { clearInterval(poll); db.removeChannel(line); };
  }, [load]);
  return { reports: useMemo(() => (rows ? gatherReports(rows) : null), [rows]), load };
}

/** The Staff Room's top block (docs/staff.md, "Reports"): what players reported and nobody has handled, in red. */
export function OpenReports({ gameName, ago }: { gameName: (id: string) => string; ago: (iso: string) => string }) {
  const { reports, load } = useOpenReports();
  if (!reports?.length) return null;
  return (
    <section aria-label="Open reports" className="thin-scroll mb-3 shrink-0 rounded-2xl bg-report-soft ring-2 ring-report lg:max-h-[40%] lg:overflow-y-auto">
      <h2 className="flex items-center gap-2 px-4 pb-1 pt-3 font-display text-lg text-report">
        <Flag size={18} aria-hidden="true" /> {reports.length === 1 ? '1 open report' : `${reports.length} open reports`}
      </h2>
      <ul className="divide-y divide-report/20">
        {reports.map((r) => <Report key={r.key} report={r} gameName={gameName} ago={ago} onDone={load} />)}
      </ul>
    </section>
  );
}

function Report({ report, gameName, ago, onDone }: { report: OpenReport; gameName: (id: string) => string; ago: (iso: string) => string; onDone: () => Promise<void> }) {
  const r = report.rows[0];
  const { data: at } = useMessage(r.message_id, true);
  const [doing, setDoing] = useState<'handled' | 'hide' | null>(null);
  const [why, setWhy] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const game = r.game_id ? gameName(r.game_id) : null;
  const urgent = report.rows.some((x) => x.urgent);
  const words = r.profile_id ? `Reported as “${r.body}”` : r.body === null ? (r.hidden ? 'Hidden: only its moderators can read it' : null)
    : at?.line || firstLine({ body: r.body, spoiler: r.spoiler, pictures: r.attachments?.length });
  const reasons = [...new Set(report.rows.map((x) => reasonLabel(x.reason, Boolean(r.profile_id))))].join(', ');
  const names = [...new Set(report.rows.map((x) => x.reporter_name).filter(Boolean))].join(', ');
  const notes = report.rows.flatMap((x) => (x.note ? [{ id: x.id, by: x.reporter_name, note: x.note }] : []));
  // Who asked to hear back, by name where they may be named.
  const asks = report.rows.filter((x) => typeof x.wants_update === 'boolean');
  // Looked at again here, in case whoever reported it was gone too soon.
  const waiting = r.held ? r.message_id : null;
  useEffect(() => { if (waiting) settlePictures(waiting); }, [waiting]);
  const seen = () => { for (const x of report.rows) reportSeen({ flag: x.id }); };

  const finish = async () => {
    const db = browserClient();
    if (!db || busy) return;
    setBusy(true);
    setError(null);
    const { error: e } = await db.rpc('handle_report', { p_flag: r.id, p_hide: doing === 'hide', p_why: why.trim() || null });
    if (e) { setBusy(false); setError(/fetch|network/i.test(e.message) ? "Couldn't reach the village. Try again." : e.message); onDone().catch(() => {}); return; }
    // One that waited has its pictures put away: they stay there, or come back with it.
    if (r.held && r.message_id) { settlePictures(r.message_id); tellReaders(r.game_id, at); } else if (doing === 'hide' && r.message_id) {
      // As a moderator's Remove in the chat does: its pictures would stay reachable by their address otherwise.
      const paths = ownPictures((r.attachments ?? []).map((a) => a.path), r.author_id, r.game_id ? [r.game_id] : ['_site', '_talk']);
      if (paths.length) await db.storage.from('chat-images').remove(paths);
      tellReaders(r.game_id, at);
    }
    reportsChanged();
    window.dispatchEvent(new Event('village:mods-changed'));
    await onDone().catch(() => {});
    setBusy(false);
    setDoing(null);
  };
  const act = 'inline-flex h-9 items-center gap-1.5 rounded-full px-3.5 text-sm font-bold disabled:opacity-50 ';

  return (
    <li data-report={r.id} className="px-4 py-3">
      {/* The whole report opens it, like a line in the feed; Open says so. */}
      <Link href={reportHref(r)} onClick={seen} data-report-words className="-mx-2 -mt-1 block rounded-xl px-2 pb-1 pt-1 hover:bg-report/10">
      <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
        {urgent && <span data-urgent className="rounded-full bg-report px-2 py-0.5 text-xs font-extrabold uppercase tracking-wide text-white">Urgent</span>}
        <span className={'rounded-full px-2 py-0.5 text-xs font-bold ' + (urgent ? 'bg-card text-report ring-1 ring-report/40' : 'bg-report text-white')}>{reasons}</span>
        {r.held ? <span className="rounded-full bg-card px-2 py-0.5 text-xs font-bold text-report ring-1 ring-report/40">Hidden until you decide</span> : r.hidden && <span className="rounded-full bg-card px-2 py-0.5 text-xs font-bold text-report ring-1 ring-report/40">Already hidden</span>}
        {/* For these reasons staff expect it gone: say when it isn't. */}
        {!r.hidden && report.rows.some((x) => x.message_id && holdsMessage(x.reason)) && <span className="rounded-full bg-card px-2 py-0.5 text-xs font-bold text-report ring-1 ring-report/40">Still in its chat</span>}
        <span className="text-xs text-muted">{report.rows.length > 1 && `${report.rows.length} reports · `}{ago(r.at)}</span>
      </p>
      <p className="mt-1.5 break-words text-ink">
        {r.author_name && <b>{r.author_name}: </b>}{words ? <span className="line-clamp-2 inline">{words}</span> : <>A {reportedThing(r)}</>}
      </p>
      <p className="mt-0.5 text-xs text-muted">{at ? messagePlace(at, game) : [game ?? 'Village', r.message_id || r.profile_id ? null : `A ${reportedThing(r)}`].filter(Boolean).join(' › ')}</p>
      {names && <p className="mt-0.5 text-xs text-muted">Reported by <b className="text-ink">{names}</b></p>}
      {asks.map((x) => (
        <p key={x.id} data-wants-update={String(x.wants_update)} className="mt-0.5 text-xs text-muted">
          {x.reporter_name ?? 'The reporter'} {x.wants_update ? <b className="text-report">wants an update</b> : 'doesn’t need an update'}
        </p>
      ))}
      {report.rows.filter((x) => x.visitor).map((x) => <p key={x.id} data-visitor-report className="mt-0.5 break-words text-xs text-muted">Reported without an account{x.contact_email && <>, answer to <b className="text-ink">{x.contact_email}</b></>}</p>)}
      {notes.map((n) => <p key={n.id} className="mt-1 break-words border-l-2 border-report/40 pl-2 text-sm">“{n.note}”{notes.length > 1 && n.by && <span className="text-xs text-muted"> {n.by}</span>}</p>)}
      </Link>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <Link href={reportHref(r)} onClick={seen} className={act + 'btn-primary'}>Open</Link>
        {r.can_act ? (
          <>
            <button type="button" onClick={() => setDoing(doing === 'handled' ? null : 'handled')} aria-expanded={doing === 'handled'} className={act + 'bg-card text-ink ring-1 ring-line hover:ring-ink'}>
              <CheckCircle2 size={15} aria-hidden="true" /> {r.held ? 'Bring it back' : 'Handled'}
            </button>
            {(r.message_id || r.sheet_id) && (!r.hidden || r.held) && (
              <button type="button" onClick={() => setDoing(doing === 'hide' ? null : 'hide')} aria-expanded={doing === 'hide'} className={act + 'bg-card text-report ring-1 ring-report/40 hover:ring-report'}>
                <EyeOff size={15} aria-hidden="true" /> {r.sheet_id ? 'Take its link down' : r.held ? 'Keep it hidden' : 'Hide message'}
              </button>
            )}
            {r.profile_id && <NameReset id={r.profile_id} name={r.author_name ?? 'them'} flag={r.id} onDone={() => { reportsChanged(); onDone().catch(() => {}); }} />}
            {r.author_id && <MuteControl id={r.author_id} name={r.author_name ?? 'them'} gameId={r.game_id} />}
          </>
        ) : <span className="text-xs text-muted">{game ? `${game}’s moderators` : 'ArchMods'} can act on this one.</span>}
      </div>
      {doing && (
        <form className="mt-2 grid gap-2 rounded-xl bg-card p-3 ring-1 ring-line" onSubmit={(e) => { e.preventDefault(); finish(); }}>
          <label className="grid gap-1 text-sm font-bold">
            Why? (optional, only staff see it)
            <input value={why} onChange={(e) => setWhy(e.target.value)} maxLength={300} autoFocus className="h-10 rounded-xl bg-card-2 px-3 font-normal outline-none ring-1 ring-line focus:ring-2 focus:ring-signal" />
          </label>
          {doing === 'hide' && <p className="text-xs text-muted">{r.sheet_id ? 'Nobody else can open it any more. Its maker keeps the sheet.' : 'Only moderators will still see it.'}{r.attachments?.length ? r.held ? ' Its pictures stay put away, where nobody can open them.' : ' Its pictures are deleted for good.' : ''}</p>}
          <span className="flex gap-2">
            <button type="submit" disabled={busy} className={act + 'btn-primary'}>{doing === 'hide' ? r.sheet_id ? 'Take it down and close' : r.held ? 'Keep it hidden and close' : 'Hide it and close' : r.held ? 'Bring it back and close' : 'Mark handled'}</button>
            <button type="button" onClick={() => setDoing(null)} className={act + 'text-muted hover:text-ink'}>Cancel</button>
          </span>
        </form>
      )}
      {error && <p role="alert" className="mt-2 text-sm font-bold text-report">{error}</p>}
    </li>
  );
}

/** Players reading that chat can't see that a hidden message changed, so its chats are told to read again (useWorkshop's "refresh"). */
function tellReaders(game: string | null, at: FoundMessage | null) {
  const db = browserClient();
  if (!db || !at) return;
  const topics = [...(game ? [`workshop:${game}`] : []),
    ...(isPostThread(at.key) ? [`chat:${game ? `game_id=eq.${game}` : `scope=eq.${at.place.scope}`}:${at.key}`] : [])];
  for (const topic of topics) {
    const line = db.channel(signalLine(topic), { config: { private: true } });
    db.realtime.setAuth().then(() => line.httpSend('refresh', {})).catch(() => {}).finally(() => { db.removeChannel(line); });
  }
}
