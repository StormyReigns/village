import type { Metadata, Viewport } from "next";
import { Suspense } from "react";
import { SITE_URL } from '@/lib/site';
import { Cinzel, Pixelify_Sans, Rubik } from "next/font/google";
import "./globals.css";
import { SearchHost } from "@/components/chat/SearchHost";
import { VideoDock } from "@/components/videos/VideoDock";
import { ServiceWorker } from "@/components/ServiceWorker";
import { SkipLink } from "@/components/SkipLink";
import { GamesProvider } from "@/components/GamesProvider";
import { HeaderColor } from "@/components/HeaderColor";
import { ConcernDesk } from "@/components/concern/ConcernDesk";
import { EARLY_CSS } from "@/lib/concerns";
import { getGames } from "@/lib/games-data";

// One family for everything (brand rules in CLAUDE.md): heavy for names, regular for reading.
const rubik = Rubik({ variable: "--font-rubik", subsets: ["latin"] });
// The Pixel skin's headings and names (docs/skins.md), the one exception. Not preloaded: the browser only
// fetches it when a page in that skin shows it.
const pixel = Pixelify_Sans({ variable: "--font-pixel", subsets: ["latin"], preload: false });
// The Fantasy skin's engraved capitals (docs/skins-fantasy.md), likewise fetched only when shown.
const fantasy = Cinzel({ variable: "--font-fantasy", subsets: ["latin"], preload: false });

// `npm run dev` only: a phone opens it over plain http (docs/local-database.md), where browsers leave this out. The names of
// uploaded pictures and video plays are made with it.
const HOME_WIFI = "crypto.randomUUID??=function(){return'10000000-1000-4000-8000-100000000000'.replace(/[018]/g,function(c){return(+c^crypto.getRandomValues(new Uint8Array(1))[0]&15>>+c/4).toString(16)})}";

export const metadata: Metadata = {
  // Previews (Discord, Messages) need full addresses for their images.
  metadataBase: new URL(SITE_URL),
  title: { default: "Village", template: "%s · Village" },
  description: "Community-built companion apps for the games you love.",
  openGraph: { siteName: "Village", title: "Village", description: "Community-built companion apps for the games you love." },
  twitter: { card: "summary_large_image" },
  // The phone app on iPhones: full screen from the home screen. "default" lets the strip behind the clock take the page's own color
  // (HeaderColor), so it follows the look; "black" held it at the app's ink in every skin (Matt, 2027-01-01). An iPhone may only
  // read this when the app is put on the home screen.
  appleWebApp: { capable: true, title: "Village", statusBarStyle: "default" },
};

// Always light, even when the device is in dark mode.
// No site-wide theme color: shared Pages set their own, which Discord uses for the preview edge. In the browser,
// HeaderColor puts the header's color ahead of it.
// "cover" makes iPhones say how much room their home swipe and rounded corners need
// (env(safe-area-inset-*) in CSS); without it that comes out as zero in the phone app, and
// the bottom bar sat right on the swipe. The body keeps clear of the sides in landscape.
// "resizes-content": on Android the keyboard makes the page shorter, so a chat's reply box sits on it (docs/forums.md, "The
// reply box"); iPhone Safari doesn't know it, and useKeyboard.ts does the same there.
export const viewport: Viewport = { colorScheme: "light", viewportFit: "cover", interactiveWidget: "resizes-content" };

export default async function RootLayout({ children }: LayoutProps<"/">) {
  // Every game, from the database (docs/games.md), for the parts of the site that run in the browser. Cached.
  const games = await getGames();
  return (
    <html lang="en" className={`${rubik.variable} ${pixel.variable} ${fantasy.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col font-sans pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)]">
        {process.env.NODE_ENV === "development" && <script dangerouslySetInnerHTML={{ __html: HOME_WIFI }} />}
        {/* Pictures under review, as this device last knew them, before anything is drawn (docs/staff.md, "Concerns"). */}
        <script dangerouslySetInnerHTML={{ __html: EARLY_CSS }} />
        {/* Before anything else that Tab can reach. */}
        <SkipLink />
        <GamesProvider games={games}>
        {/* The page, sealed in its own layer, so nothing in it can rise above a sheet (CLAUDE.md, "Layers"). */}
        <div className="page-layer">{children}</div>
        {/* The one video player, so a video keeps playing while you scroll or change Pages. */}
        <VideoDock />
        {/* The one search, over any page, and still there when Back returns to it. */}
        <SearchHost />
        {/* The phone's status bar, in the header's color. It reads the address, so it waits in its own boundary. */}
        <Suspense fallback={null}><HeaderColor /></Suspense>
        {/* "Report a concern": which pictures are blurred, and the box that answers a tap. */}
        <ConcernDesk />
        {/* Offline reading for the phone app (public/sw.js). */}
        <ServiceWorker />
        </GamesProvider>
      </body>
    </html>
  );
}
