'use client';

import { useEffect } from 'react';
import { LogoMark } from '@/components/Logo';
import { tellOops } from '@/lib/oops-browser';

// When even the frame around every page couldn't be drawn (src/app/layout.tsx). It brings its own
// styles, since the site's stylesheet comes with that frame. Its colors are the site's (globals.css).
const INK = '#15171c';
const round = { borderRadius: 999, padding: '10px 20px', font: 'inherit', fontWeight: 700, cursor: 'pointer' } as const;

export default function GlobalError({ error }: { error: unknown; retry: () => void }) {
  useEffect(() => { console.error("The site's frame couldn't be drawn:", error); tellOops(error); }, [error]);
  return (
    <html lang="en" style={{ background: INK }}>
      <head>
        <title>That didn’t load · Village</title>
        <meta name="viewport" content="width=device-width, initial-scale=1" />
      </head>
      <body style={{ margin: 0, minHeight: '100dvh', display: 'flex', flexDirection: 'column', background: '#f4f5f7', color: INK, fontFamily: 'Rubik, system-ui, sans-serif', lineHeight: 1.5 }}>
        <header style={{ background: INK, color: '#fff', padding: '8px 16px' }}><LogoMark height={32} /></header>
        <main role="alert" style={{ flex: 1, display: 'grid', placeItems: 'center', padding: 16 }}>
          <div style={{ background: '#fff', borderRadius: 16, padding: 32, maxWidth: 384, textAlign: 'center', boxShadow: 'inset 0 0 0 1px #d9dce2' }}>
            <h1 style={{ margin: '0 0 8px', fontSize: 28, fontWeight: 900, lineHeight: 1.2 }}>That didn’t load</h1>
            <p style={{ margin: '0 0 20px', color: '#555b68' }}>Something went wrong on the way here. It’s often over in a moment.</p>
            {/* The whole page anew: what's missing here is its frame. */}
            <button type="button" onClick={() => location.reload()} style={{ ...round, border: 0, background: '#ffc53d', color: INK }}>Try again</button>
            {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- a full load on purpose: the router may be what broke */}
            <p style={{ margin: '12px 0 0' }}><a href="/" style={{ color: INK, fontWeight: 700, fontSize: 14 }}>Back to the village square</a></p>
          </div>
        </main>
      </body>
    </html>
  );
}
