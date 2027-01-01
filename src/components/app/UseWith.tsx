'use client';

import { useEffect, useMemo, useState } from 'react';
import type { Block, Entry, Page } from '@/data/pages';
import { spoilersOn } from '@/components/usePlayerPrefs';
import { onRoute } from '@/lib/app-search';
import { haveKey, partyMarks, withNames } from '@/lib/my-play';
import { goWith, likely } from '@/lib/together';
import { loadFinds, useFinds } from './find-data';
import { usePairing, usePlay } from './MyPlay';
import { PickSheet, type Choice, type Group } from './PickSheet';

// "Use with…": what an entry can be put with (docs/blocks/my-play.md, Build 78a). What it's with now is at the top, to take apart; then
// each of the Planner's other Blocks, the likely ones first. A tap puts them together, another takes them apart. It reads the list the
// Home button's search already loads, asked for the first time either is opened.

export default function UseWith({ block, entry, onClose }: { block: Pick<Block, 'id' | 'type' | 'fields' | 'look'>; entry: Entry; onClose: () => void }) {
  const play = usePlay()!, { gameId, places, route, routes, index, ticks } = play;
  const finds = useFinds(gameId), m = play.of(block, entry);
  const pair = usePairing(play, block.id, entry);
  const [said, setSaid] = useState<string | null>(null);
  useEffect(() => loadFinds(gameId), [gameId]);

  // The order is set as the list arrives and then holds, so nothing moves under a finger as things are put together.
  const [start] = useState(() => ({ ties: m?.ties ?? [], who: m?.who ?? [], places, index, ticks }));
  const groups = useMemo<Group[]>(() => {
    const pages: Page[] = Array.isArray(finds) ? finds : [], spoilers = spoilersOn(gameId), other = goWith(start.places, block.id);
    const now: Choice[] = [], rest: Group[] = [];
    const isNow = (key: string, b: string, name: string) => start.ties.some((t) => t.key === key) || (start.who.includes(name) && start.places.some((p) => p.roster === b));
    for (const p of pages) for (const b of p.blocks) {
      const mine = b.id === block.id, choices: (Choice & { party: boolean; have: boolean; here: boolean })[] = [];
      for (const e of mine ? [] : b.entries) {
        const key = `${b.id}.${e.id}`, choice: Choice = { key, name: e.name, block: b.id, categories: e.categories, tint: p.tint, entry: e, from: b };
        if (isNow(key, b.id, e.name)) { now.push(choice); continue; }
        if (!other.includes(b.id) || e.header || (e.spoiler && !spoilers)) continue;
        const party = partyMarks(start.index, key, route, routes).party.length > 0, tick = haveKey(b, e.id), have = Boolean(tick && start.ticks.has(tick)), here = onRoute(e, route);
        choices.push({ ...choice, party, have, here, note: !here ? 'On another route' : party ? 'In your party' : have ? 'You have it' : undefined });
      }
      if (choices.length) rest.push({ id: b.id, title: b.title, choices: choices.sort(likely) });
    }
    // What it's with is known before the list is, and may not be in it (a spoiler's cover, a Block that's gone).
    for (const t of start.ties) if (!now.some((c) => c.key === t.key)) now.push({ ...t, block: t.key.split('.')[0], categories: {}, tint: 'slate' });
    rest.sort((x, y) => other.indexOf(x.id) - other.indexOf(y.id));
    return [...(now.length ? [{ id: '', title: 'Together now', choices: now }] : []), ...rest];
  }, [finds, gameId, block.id, route, routes, start]);

  const isOn = (c: Choice) => Boolean(m && (m.ties.some((t) => t.key === c.key) || (m.who.includes(c.name) && places.some((p) => p.roster === c.block))));
  const flip = (c: Choice) => { setSaid(null); void pair(c, !isOn(c)).then(setSaid); };
  const names = m ? withNames(m) : [];
  return (
    <PickSheet title={`Use ${entry.name} with…`} label={`Use ${entry.name} with`} groups={groups} isOn={isOn} onFlip={flip} onClose={onClose}
      said={said} status={names.length ? `With ${names.join(', ')}` : ''} state={Array.isArray(finds) ? undefined : finds === 'failed' ? 'failed' : 'loading'} onRetry={() => loadFinds(gameId)} />
  );
}
