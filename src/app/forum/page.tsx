import { Suspense } from 'react';
import type { Metadata } from 'next';
import { AccountButton } from '@/components/AccountButton';
import { TopBar } from '@/components/Logo';
import { ForumLoading, ForumShell } from '@/components/forum/ForumShell';
import { VillageForum } from '@/components/forum/VillageForum';
import { SITE } from '@/lib/chat-data';

export const metadata: Metadata = {
  title: 'Village forum',
  description: 'Talk about every game on Village: your games, what is rising, and the square.',
};

// The site forum (docs/forums.md). The address says which topic or chat is open, so it's read inside <Suspense>.
export default function Page() {
  return (
    <>
      <TopBar at={{ forum: SITE, chats: true }} actions={<AccountButton quiet dark />} />
      <ForumShell><Suspense fallback={<ForumLoading />}><VillageForum scope="site" /></Suspense></ForumShell>
    </>
  );
}
