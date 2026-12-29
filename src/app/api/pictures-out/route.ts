import { picturesOut } from '@/lib/pictures-out';

// Which pictures are blurred, taken down or swapped (docs/staff.md, "Concerns"), for every page's one look (concern/store.ts).
// Says nothing of who or why. Kept a few seconds only: a picture someone has a right to have gone shouldn't linger.
export async function GET() {
  return Response.json(await picturesOut(), { headers: { 'Cache-Control': 'public, max-age=0, s-maxage=15' } });
}
