import { Suspense } from 'react';
import type { Metadata } from 'next';
import { AccountButton } from '@/components/AccountButton';
import { TopBar } from '@/components/Logo';
import { ForumLoading, ForumShell } from '@/components/forum/ForumShell';
import { VillageForum } from '@/components/forum/VillageForum';
import { TALK } from '@/lib/chat-data';

export const metadata: Metadata = {
  title: 'Village talk',
  description: 'Ideas, bugs and feedback for Village itself.',
};

// Village talk: feedback on the site (docs/forums.md). The address says which topic or chat is open, so it's read inside <Suspense>.
export default function Page() {
  return (
    <>
      <TopBar at={{ forum: TALK, chats: true }} actions={<AccountButton quiet dark />} />
      <ForumShell><Suspense fallback={<ForumLoading />}><VillageForum scope="talk" /></Suspense></ForumShell>
    </>
  );
}
