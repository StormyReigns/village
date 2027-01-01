import { Fresh } from '@/components/Fresh';
import { ForumLoading } from '@/components/forum/ForumShell';
import ForumPage from '../page';

// The forum, for a game the site wasn't built with (src/lib/fresh.ts).
export { generateMetadata } from '../page';

export default function Page({ params }: PageProps<'/g/[game]/forum/[fresh]'>) {
  return <Fresh params={params} fallback={<ForumLoading />}><ForumPage params={params} /></Fresh>;
}
