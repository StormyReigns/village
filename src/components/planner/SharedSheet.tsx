'use client';

import { callStaff } from '@/lib/call-staff';
import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Copy, Flag } from 'lucide-react';
import type { Page } from '@/data/pages';
import { PeekProvider } from '@/components/app/Peek';
import { useGame } from '@/components/GamesProvider';
import { SignInPrompt } from '@/components/SignInPrompt';
import { usePlayerPrefs } from '@/components/usePlayerPrefs';
import { useVillager } from '@/components/useVillager';
import { REASONS, SERIOUS, reportThanks } from '@/lib/reports';
import { copyOf, nextSort, sheetHref, type Column, type Sheet, type SheetsHome, type SheetSource } from '@/lib/player-sheets';
import { browserClient } from '@/lib/supabase/browser';
import { SheetGrid, useLaidOut } from './SheetGrid';
import { LayoutBar, SharesPop, useOpenRow } from './SheetView';
import { quiet } from './SheetParts';
import { loadSource, startSheet } from './useSheets';

/** Someone else's sheet, to look at (docs/blocks/planner.md, "Sheets"). It can be grouped and sorted another way while it's looked at;
 *  nothing about it changes. Spoilers stay out unless this visitor has them showing in this game. */
export function SharedSheet({ gameId, id, maker, sheet: made, src: all, home }: { gameId: string; id: string; maker: string; sheet: Sheet; src: SheetSource; /** Where this game keeps players' sheets: a copy opens there. */ home?: SheetsHome }) {
  const me = useVillager(), router = useRouter();
  // Theirs to start from: the same rows, columns and chips, as the visitor's own sheet (docs/blocks/planner.md, "Sheets", "Ways in").
  const copy = () => { if (!me || !home) return; loadSource(gameId, all.block); router.push(sheetHref(gameId, home, startSheet(gameId, me.id, all.block, copyOf(made).title, copyOf(made)))); };
  const copyLook = quiet + 'font-bold';
  const [prefs, setPrefs] = usePlayerPrefs(gameId);
  const game = useGame(gameId);
  const stand = useMemo<Page>(() => ({ id: '', title: 'Sheet', short: 'Sheet', icon: 'ClipboardList', tint: all.tint, blurb: '', blocks: [] }), [all.tint]);
  const routes = useMemo(() => game?.paths?.options.map((o) => ({ key: o.key, label: o.label })) ?? [], [game]);
  const [view, setView] = useState<Pick<Sheet, 'group' | 'sort'>>({ group: made.group, sort: made.sort });
  const spoilers = prefs.spoilers;
  // A spoiler column's values go too; its place stays, so every other column keeps its own.
  const src = useMemo(() => (spoilers ? all : { ...all, rows: all.rows.filter((r) => !r.x).map((r) => ({ ...r, v: r.v.map((v, i) => (all.columns[i].spoiler ? null : v)) })) }), [all, spoilers]);
  const sheet = useMemo<Sheet>(() => {
    const hides = (key?: string) => !spoilers && all.columns.some((c) => c.key === key && c.spoiler);
    return { ...made, ...view, group: hides(view.group) ? undefined : view.group, sort: hides(view.sort?.by) ? undefined : view.sort, columns: made.columns?.filter((k) => !hides(k)),
      rows: spoilers ? made.rows : made.rows.filter((r) => !all.rows.some((x) => x.c === r.card && x.x)) };
  }, [made, view, spoilers, all]);
  const laid = useLaidOut(sheet, src);
  const hidden = made.rows.length - sheet.rows.length, covered = !spoilers && made.columns?.some((k) => all.columns.some((c) => c.key === k && c.spoiler));
  const [shares, setShares] = useState<{ column: string; value: string } | null>(null);
  return (
    <PeekProvider gameId={gameId} page={stand} route={prefs.route} routes={routes} spoilers={spoilers}>
      <div data-shared-sheet>
        {laid.lines.length > 0 && <div className="mt-3 flex flex-wrap items-center gap-2">
          {home && (me ? <button type="button" onClick={copy} data-copy-sheet className={copyLook}><Copy size={15} aria-hidden="true" /> Make a copy</button>
            : me === null ? <SignInPrompt forWhat="make a copy of this sheet and change it" className={copyLook}><Copy size={15} aria-hidden="true" /> Make a copy</SignInPrompt> : null)}
          <LayoutBar all={laid.all.filter((c) => spoilers || !c.spoiler)} group={sheet.group} sort={sheet.sort} onGroup={(group) => setView({ ...view, group })} onSort={(sort) => setView({ ...view, sort })} /></div>}
        <Grid gameId={gameId} laid={laid} src={src} sheet={sheet} onSort={(by) => setView({ ...view, sort: nextSort(sheet.sort, by) })} onShares={(c, value) => setShares({ column: c.key, value })} shares={shares} onClose={() => setShares(null)} />
        {(hidden > 0 || covered) && <p className="mt-3 text-sm text-muted">{hidden > 0 ? `${hidden} ${hidden === 1 ? 'row' : 'rows'} hidden as spoilers.` : 'A column is hidden as a spoiler.'} <button type="button" onClick={() => setPrefs({ spoilers: true })} className="font-bold underline underline-offset-2">Show them</button></p>}
        <div className="mt-3 flex flex-wrap items-start gap-x-3 gap-y-1 px-1 text-xs text-muted">
          <span className="min-w-0 flex-1 basis-56">Only {maker} can change it. What it says about each one comes from the app, as it is today.</span>
          <Report id={id} />
        </div>
      </div>
    </PeekProvider>
  );
}

/** Inside the PeekProvider, so a row's card opens over this page. */
function Grid({ gameId, laid, src, sheet, onSort, onShares, shares, onClose }: {
  gameId: string; laid: ReturnType<typeof useLaidOut>; src: SheetSource; sheet: Sheet; onSort: (by: string) => void; onShares: (c: Column, value: string) => void; shares: { column: string; value: string } | null; onClose: () => void;
}) {
  const open = useOpenRow(gameId, src);
  const look = { open, shares: onShares };
  if (!laid.lines.length) return <p className="mt-3 rounded-2xl bg-card-2 px-4 py-8 text-center text-sm text-muted">Nothing to show in this sheet.</p>;
  return (
    <>
      <SheetGrid laid={laid} src={src} sort={sheet.sort} look={look} onSort={onSort} />
      {shares && <SharesPop laid={laid} src={src} at={shares} onOpen={(e) => { onClose(); open(e); }} onClose={onClose} />}
    </>
  );
}

/** Its name, columns and chips are a player's words, so they can be reported. */
function Report({ id }: { id: string }) {
  const me = useVillager();
  const [asking, setAsking] = useState(false);
  const [said, setSaid] = useState<string | null>(null);
  const look = 'tap inline-flex items-center gap-1 font-bold hover:text-ink';
  const send = async (reason: string) => {
    const db = browserClient();
    if (!db || !me) return;
    const { error } = await db.from('flags').insert({ sheet_id: id, reason, reporter_id: me.id });
    if (!error) callStaff(reason);
    setAsking(false);
    setSaid(!error ? reportThanks(reason) : /duplicate key|unique/i.test(error.message) ? 'You already reported it. A moderator will take a look.' : 'Couldn’t send it. Try again.');
  };
  if (said) return <span role="status">{said}</span>;
  if (me === null) return <SignInPrompt forWhat="report this sheet" className={look}><Flag size={12} aria-hidden="true" /> Report</SignInPrompt>;
  if (!asking) return <button type="button" onClick={() => setAsking(true)} className={look}><Flag size={12} aria-hidden="true" /> Report</button>;
  return (
    <span role="group" aria-label="What's wrong with it?" className="flex flex-wrap items-center gap-1.5">
      {[...REASONS, ...SERIOUS].map((r) => <button key={r.key} type="button" onClick={() => send(r.key)} className="rounded-full bg-card px-2.5 py-1.5 font-bold text-ink ring-1 ring-line hover:ring-ink">{r.label}</button>)}
      <button type="button" onClick={() => setAsking(false)} className={look}>Cancel</button>
    </span>
  );
}
