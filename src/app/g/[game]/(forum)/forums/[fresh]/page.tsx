import { Fresh } from '@/components/Fresh';
import { ForumsLoading } from '@/components/forum/ForumsHome';
import Forums from '../page';

// The forum home, for a game the site wasn't built with (src/lib/fresh.ts).
export { metadata } from '../page';

export default function Page({ params, searchParams }: PageProps<'/g/[game]/forums/[fresh]'>) {
  return <Fresh params={params} fallback={<ForumsLoading />}><Forums params={params} searchParams={searchParams} /></Fresh>;
}
