import { Fresh } from '@/components/Fresh';
import { ForumLoading } from '@/components/forum/ForumShell';
import ChatLink from '../page';

// A chat’s link, for a game the site wasn't built with (src/lib/fresh.ts).
export { generateMetadata } from '../page';

export default function Page({ params, searchParams }: PageProps<'/g/[game]/forum/chat/[fresh]'>) {
  return <Fresh params={params} fallback={<ForumLoading />}><ChatLink params={params} searchParams={searchParams} /></Fresh>;
}
