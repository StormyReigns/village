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

//
// And a made-up game, Page or entry answers 404 (audit A9-5). It has to be said here: a page's frame is sent before it's known what's in
// it, and a 200 with it. Only search engines and apps drawing a card go by that number, so only they are looked up. A person's browser says
// what it's loading a page for ("Sec-Fetch-Dest", as in src/lib/chat-links.ts) and goes straight to the page, which says the same in words.

export async function proxy(request: NextRequest) {
  return toEntry(request) ?? await nowhere(request);
}

/** The site's own "This path leads nowhere", with its 404, when that's what is here. Any trouble finding out: the page, as ever. */
async function nowhere(request: NextRequest) {
  if (!READER.test(request.headers.get('user-agent') ?? '') && request.headers.has('sec-fetch-dest')) return;
  if (request.headers.has('rsc') || request.headers.has('next-router-prefetch')) return;
  try {
    const [, , game, page, item] = request.nextUrl.pathname.split('/').map(decodeURIComponent);
    const ask = new URL(`/api/there/${encodeURIComponent(game)}`, request.nextUrl.origin);
    if (page) ask.searchParams.set('page', page);
    if (item) ask.searchParams.set('item', item);
    const res = await fetch(ask, { signal: AbortSignal.timeout(3000) });
    if (!res.ok || (await res.json()).there !== false) return;
    // An address no page has: Next's ready-made not-found page, so nothing is drawn or saved for it.
    return NextResponse.rewrite(new URL('/nowhere', request.url));
  } catch { return; }
}
/** A reader that says so, whatever else it sends. */
const READER = /bot|crawl|spider/i;

function toEntry(request: NextRequest) {
  const e = request.nextUrl.searchParams.get('e');
  if (!e || !/^[\w-]+(\.[\w-]+)?$/.test(e)) return;
  if ((request.headers.get('accept') ?? '').includes('text/x-component')) return;
  const [, , game, page, item] = request.nextUrl.pathname.split('/');
  // Only a Page itself: a shared list or plan (/g/<game>/tiers/<id>) keeps its own address, whatever is after the "?".
  if (!game || !page || item || page === 'workshop') return;
  const to = request.nextUrl.clone();
  to.pathname = `/g/${game}/${page}/${e}`;
  to.searchParams.delete('e');
  // Temporary (307), so nothing remembers it if an entry ever moves.
  return NextResponse.redirect(to, 307);
}

export const config = {
  // A game's Page with an entry in the address, and never the app's own in-page requests. Then anything under /g/ asked for by what isn't a
  // browser, or says it's a robot. Nobody else's page waits for this.
  matcher: [{
    source: '/g/:game/:page',
    has: [{ type: 'query', key: 'e' }],
    missing: [{ type: 'header', key: 'rsc' }, { type: 'header', key: 'next-router-prefetch' }],
  }, {
    source: '/g/:game/:page?/:item?',
    missing: [{ type: 'header', key: 'sec-fetch-dest' }, { type: 'header', key: 'rsc' }, { type: 'header', key: 'next-router-prefetch' }],
  }, {
    source: '/g/:game/:page?/:item?',
    has: [{ type: 'header', key: 'user-agent', value: '.*([Bb]ot|[Cc]rawl|[Ss]pider).*' }],
    missing: [{ type: 'header', key: 'rsc' }, { type: 'header', key: 'next-router-prefetch' }],
  }],
};
