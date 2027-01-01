import { Fresh } from '@/components/Fresh';
import { TopBar } from '@/components/Logo';
import { WorkshopLoading } from '../WorkshopDoor';
import WorkshopPage from '../page';

// The Workshop, for a game the site wasn't built with (src/lib/fresh.ts).
export { generateMetadata } from '../page';

export default function Page({ params, searchParams }: PageProps<'/g/[game]/workshop/[fresh]'>) {
  return <Fresh params={params} fallback={<><TopBar at={{ chats: true }} /><WorkshopLoading /></>}><WorkshopPage params={params} searchParams={searchParams} /></Fresh>;
}
