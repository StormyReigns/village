import { NextResponse, type NextRequest } from 'next/server';

// Link previews for the address bar's entry links. Opening an entry puts it in the address as
// "?e=block.entry" (/g/fortunes-weave/items?e=weapons-and-magic.iron-sword), and that's what people
// copy. Pages are prerendered once, so they can't change their preview per entry. A visit to such a
// link is sent on to the entry's own address (/g/fortunes-weave/items/weapons-and-magic.iron-sword),
// which has its name, a one-line summary and its own picture, and shows the same Page with the entry
// open (the address bar then goes back to "?e=").
//
// Everyone is sent, not only known link-preview robots: a robot list missed every preview service and
// checker not on it, which got "Items · Fortune's Weave" (2026-12-10). In-app moves (the app's own
// requests, which ask for text/x-component) are left alone, so moving around the app is unchanged.

export function proxy(request: NextRequest) {
  const e = request.nextUrl.searchParams.get('e');
  if (!e || !/^[\w-]+(\.[\w-]+)?$/.test(e)) return;
  if ((request.headers.get('accept') ?? '').includes('text/x-component')) return;
  const [, , game, page] = request.nextUrl.pathname.split('/');
  if (!game || !page || page === 'workshop') return;
  const to = request.nextUrl.clone();
  to.pathname = `/g/${game}/${page}/${e}`;
  to.searchParams.delete('e');
  // Temporary (307), so nothing remembers it if an entry ever moves.
  return NextResponse.redirect(to, 307);
}

export const config = {
  // Only a game's Page with an entry in the address, and never the app's own in-page requests.
  matcher: [{
    source: '/g/:game/:page',
    has: [{ type: 'query', key: 'e' }],
    missing: [{ type: 'header', key: 'rsc' }, { type: 'header', key: 'next-router-prefetch' }],
  }],
};
