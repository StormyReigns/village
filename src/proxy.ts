import { NextResponse, type NextRequest } from 'next/server';

// Link previews for the address bar's entry links. Opening an entry puts it in the address as
// "?e=block.entry" (/g/fortunes-weave/items?e=weapons-and-magic.iron-sword), and that's what people
// copy. Pages are prerendered once, so they can't change their preview per entry. Link-preview
// robots (Discord, Messages, Slack...) are sent on to the entry's own address instead
// (/g/fortunes-weave/items/weapons-and-magic.iron-sword), which has its name, a one-line summary
// and its own picture. People are left alone: they stay on the Page with the entry open, as before.

// Discordbot, Twitterbot, Slackbot, facebookexternalhit (also Messages), WhatsApp, Telegram, LinkedIn...
const PREVIEW_ROBOT = /bot\b|bot\/|crawler|spider|preview|facebookexternalhit|embedly|whatsapp|telegram|skype|vkshare|iframely|mastodon|bluesky|pinterest|google-structured-data/i;

export function proxy(request: NextRequest) {
  const e = request.nextUrl.searchParams.get('e');
  if (!e || !/^[\w-]+(\.[\w-]+)?$/.test(e)) return;
  if (!PREVIEW_ROBOT.test(request.headers.get('user-agent') ?? '')) return;
  const [, , game, page] = request.nextUrl.pathname.split('/');
  if (!game || !page || page === 'workshop') return;
  const to = request.nextUrl.clone();
  to.pathname = `/g/${game}/${page}/${e}`;
  to.searchParams.delete('e');
  // Temporary (307), so nothing remembers it if an entry ever moves.
  return NextResponse.redirect(to, 307);
}

export const config = {
  // Only a game's Page with an entry in the address; everything else never reaches this.
  matcher: [{ source: '/g/:game/:page', has: [{ type: 'query', key: 'e' }] }],
};
