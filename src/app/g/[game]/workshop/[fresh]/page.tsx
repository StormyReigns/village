import { Fresh } from '@/components/Fresh';
import { TopBar } from '@/components/Logo';
import { pageCard } from '@/lib/page-cards';
import { withCard } from '@/lib/page-meta';
import { WorkshopLoading } from '../WorkshopDoor';
import WorkshopPage, { generateMetadata as workshopMeta } from '../page';

// The Workshop, for a game the site wasn't built with (src/lib/fresh.ts).
export async function generateMetadata({ params, searchParams }: PageProps<'/g/[game]/workshop/[fresh]'>) {
  return withCard(await workshopMeta({ params, searchParams }), pageCard('g', (await params).game, 'app').url);
}

export default function Page({ params, searchParams }: PageProps<'/g/[game]/workshop/[fresh]'>) {
  return <Fresh params={params} fallback={<><TopBar at={{ chats: true }} /><WorkshopLoading /></>}><WorkshopPage params={params} searchParams={searchParams} /></Fresh>;
}
