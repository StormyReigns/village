'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { PeekPanel, PeekSkeleton } from '@/components/app/Peek';
import { peekEntry } from '@/components/app/peek-action';
import { useGame } from '@/components/GamesProvider';
import { usePlayerPrefs } from '@/components/usePlayerPrefs';
import { useSkin } from '@/components/useSkin';
import type { Peeked } from '@/lib/peek';
import type { CardAt } from './card-sheet';

// An entry's full card over a chat (Build 65, docs/forums.md, "# cards open in place"): the one the app opens, pencil
// included, in the game's own look on this device. Its own file, loaded on the first tap: a forum page doesn't bring
// the entry card with it (docs/forums.md, "Only its own code").

export default function CardSheet({ at, onClose, onLeave }: { at: CardAt; onClose: () => void; /** Lets go of its step in history, for a page taking it over. */ onLeave: () => void }) {
  const router = useRouter();
  const [prefs] = usePlayerPrefs(at.game);
  const game = useGame(at.game);
  const [skin] = useSkin(at.game);
  const routes = useMemo(() => game?.paths?.options.map((o) => ({ key: o.key, label: o.label })) ?? [], [game]);
  // The arrows step through its Block; each card is asked for as it's shown, the one before staying until it's here.
  const [item, setItem] = useState(at.item);
  const [got, setGot] = useState<{ item: string; card: Peeked } | null>(null);
  useEffect(() => {
    let live = true;
    const gone = () => { if (!live) return; onLeave(); router.replace(at.href); };
    // Not an entry any more (moved or removed since the card was drawn): its address knows where to go.
    peekEntry(at.game, at.page, item).then((card) => { if (!live) return; if (card) setGot({ item, card }); else gone(); }, gone);
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- one read for each card shown
  }, [at.game, at.page, item]);
  return (
    // The card is the app's, so it wears the game's skin, whatever the chat under it looks like. Escape closes the
    // card and no more: React hands a sheet's keys up to the chat it was opened from, which would take it for "leave this
    // chat" unless it's marked as dealt with (the card itself listens on the window, so it mustn't be stopped).
    <span data-skin={skin} data-card-sheet className="skin-portal contents" onKeyDown={(e) => { if (e.key === 'Escape') e.preventDefault(); }}>
      {got ? (
        <PeekPanel peeked={got.card} step={got.item === at.item ? at.step : undefined} gameId={at.game} route={prefs.route} routes={routes} spoilers={prefs.spoilers} local={false} pull
          onGo={(e) => setItem(`${got.card.block.id}.${e.id}`)} onClose={onClose} />
      ) : <PeekSkeleton onClose={onClose} />}
    </span>
  );
}
