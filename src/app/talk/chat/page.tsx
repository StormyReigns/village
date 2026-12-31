import type { Metadata } from 'next';
import { TALK } from '@/lib/chat-data';
import { chatMeta, ReadsAddress } from '@/lib/chat-meta';
import { siteMeta } from '@/lib/page-cards';
import Forum from '../page';

// The same forum, for a link that names a chat (/talk?chat=…): src/lib/chat-links.ts.
export const generateMetadata = async ({ searchParams }: PageProps<'/talk/chat'>): Promise<Metadata> => (await chatMeta(TALK, searchParams)) ?? siteMeta('talk');

export default function ChatLink() {
  return <><ReadsAddress /><Forum /></>;
}
