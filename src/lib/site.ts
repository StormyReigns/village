/** The site's own address, for full links in previews (Discord, Messages need them). */
export const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? 'https://village-tawny-beta.vercel.app';

/** Raised whenever the icons are remade (scripts/build-logo.ts): a browser or an installed phone app keeps an icon by its address. */
export const ICONS = '2';

/**
 * The head links for a page with a Discord component embed (docs/blocks/discord.md): Next.js only
 * writes <meta> and <link> tags into the head, so the embed is linked, with a full address. Setting
 * icons on a page replaces the site's tab icons, so they're named again here.
 */
export const discordEmbedIcons = (embedPath: string) => ({
  icon: [{ url: `/favicon.ico?v=${ICONS}`, sizes: '32x32', type: 'image/x-icon' }, { url: `/icon.png?v=${ICONS}`, sizes: '64x64', type: 'image/png' }],
  apple: [{ url: `/apple-icon.png?v=${ICONS}`, sizes: '180x180', type: 'image/png' }],
  other: [{ rel: 'discord:component-embed', type: 'application/json', url: new URL(embedPath, SITE_URL).toString() }],
});
