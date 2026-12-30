import { Suspense } from 'react';
import type { Metadata } from 'next';
import { AccountButton } from '@/components/AccountButton';
import { TopBar } from '@/components/Logo';
import { ForumsHome, ForumsLoading } from '@/components/forum/ForumsHome';
import { ForumShell } from '@/components/forum/ForumShell';
import { forumTimes } from '@/lib/forum-times';

export const metadata: Metadata = {
  title: 'Forums',
  description: 'Your chats, what is busy right now, and the forum of every game on Village.',
};

// The forum home (docs/forums.md, "The forum home"): the front door to every chat. From a game it's /g/<game>/forums. The address
// says which of your chats show, so it's read inside <Suspense>.
export default async function Page() {
  const times = await forumTimes();
  return (
    <>
      <TopBar at={{ here: 'Forums', chats: true }} actions={<AccountButton quiet dark />} />
      <ForumShell><Suspense fallback={<ForumsLoading />}><ForumsHome times={times} /></Suspense></ForumShell>
    </>
  );
}
