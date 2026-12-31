import type { Metadata } from 'next';
import { gamePlace } from '@/lib/chat-data';
import { chatMeta, ReadsAddress } from '@/lib/chat-meta';
import { findGame } from '@/lib/games-data';
import ForumPage, { generateMetadata as forumMeta } from '../page';

// The same forum, for a link that names a chat (/g/<game>/forum?chat=…): sent here by next.config.ts when it's read by whatever draws a
// pasted link's card, so its title is that chat's (src/lib/chat-links.ts). The address stays the forum's.
export { generateStaticParams } from '../page';

export async function generateMetadata({ params, searchParams }: PageProps<'/g/[game]/forum/chat'>): Promise<Metadata> {
  const game = await findGame((await params).game);
  return (game && await chatMeta(gamePlace(game.id), searchParams, game)) || forumMeta({ params });
}

export default function ChatLink({ params }: PageProps<'/g/[game]/forum/chat'>) {
  return <><ReadsAddress /><ForumPage params={params} /></>;
}
