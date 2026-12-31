import type { Metadata } from 'next';
import { SITE } from '@/lib/chat-data';
import { chatMeta, ReadsAddress } from '@/lib/chat-meta';
import { siteMeta } from '@/lib/page-cards';
import Forum from '../page';

// The same forum, for a link that names a chat (/forum?chat=…): src/lib/chat-links.ts.
export const generateMetadata = async ({ searchParams }: PageProps<'/forum/chat'>): Promise<Metadata> => (await chatMeta(SITE, searchParams)) ?? siteMeta('forum');

export default function ChatLink() {
  return <><ReadsAddress /><Forum /></>;
}
