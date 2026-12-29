'use client';

import { useSyncExternalStore, type CSSProperties, type ReactNode } from 'react';
import { useParams } from 'next/navigation';
import { useGame } from '@/components/GamesProvider';
import { AwayMark } from '@/components/AwayMark';
import { FantasySparks } from '@/components/FantasySparks';
import { PIXEL_MASKS } from '@/components/Piece';
import { useSkin } from '@/components/useSkin';
import { shadeVars } from '@/lib/shades';
import { skinScript } from '@/lib/skins';

const noChange = () => () => {};

/**
 * Holds one game's screens and gives them its genre shade (Page colors and corners as CSS
 * variables). Scoped to this element, not the whole page, because Next keeps the last
 * screen alive in the background after you leave, and its shade must not follow you.
 * `skin` (the game app only) also gives them this device's skin (docs/skins.md): a tiny script
 * marks the element while the page arrives, then the app keeps it in step with the switch. The Fantasy skin also
 * gets its rare glints of light on headings (FantasySparks).
 */
export function GameShade({ children, className = '', skin = false }: { children: ReactNode; className?: string; skin?: boolean }) {
  const { game } = useParams<{ game: string }>();
  const { shade, defaultSkin } = useGame(game) ?? {};
  const [current] = useSkin(game);
  // True only while the server's HTML is what's on screen: the script is needed just then.
  const firstPaint = useSyncExternalStore(noChange, () => false, () => true);
  const script = skin && firstPaint ? skinScript(game, 'data-skin', defaultSkin) : null;
  const style = { ...shadeVars(shade), ...(skin ? PIXEL_MASKS : {}) } as CSSProperties;
  return (
    // The script may have changed data-skin before the app started, which is expected.
    <div className={className} style={style} data-skin={skin ? current : undefined} suppressHydrationWarning={skin}>
      {script && <script dangerouslySetInnerHTML={{ __html: script }} />}
      {children}
      {skin && <AwayMark />}
      {skin && current === 'fantasy' && <FantasySparks />}
    </div>
  );
}
