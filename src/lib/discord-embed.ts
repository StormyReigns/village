// Discord's component embed (docs/blocks/discord.md): a custom card Discord builds from JSON the
// page points at, instead of the plain Open Graph preview. One Container in the Page's color with
// a title and a short summary, the share card picture and a few more, and link buttons. Discord
// rejects the whole thing if any key or limit is wrong, so it's built here, in one place, and
// checked (discord-embed.test.ts). The Open Graph tags stay as the fallback.
// https://docs.discord.com/developers/link-previews/component-embeds

export const EMBED_MAX_BYTES = 3000;
export const EMBED_MAX_COMPONENTS = 40;
export const EMBED_MAX_GALLERY = 10;

export interface EmbedInput {
  /** The Page's color, "#b81f4a". */
  color: string;
  /** "Unit tiers · Fortune's Weave", shown as a heading. */
  heading: string;
  /** Markdown lines under it, most important first: the last ones are dropped if it's too long. */
  lines: string[];
  /** When the content last changed (ISO): "Updated 3 days ago", which keeps ageing in Discord. */
  updatedAt: string | null;
  /** Pictures, the share card first: at most 4 show. Absolute https addresses. */
  images: { url: string; description?: string }[];
  /** Link buttons, the main one first: at most 2. */
  buttons: { label: string; url: string }[];
}

type Json = Record<string, unknown>;

const bytes = (o: unknown) => new TextEncoder().encode(JSON.stringify(o)).length;

/** "Updated <t:1765500000:R>": Discord shows it as "3 days ago". */
export const updatedLine = (iso: string | null) => {
  const t = iso ? Math.floor(Date.parse(iso) / 1000) : NaN;
  return Number.isFinite(t) ? `-# Updated <t:${t}:R>` : '';
};

function build(input: EmbedInput, lines: string[], images: EmbedInput['images']): Json {
  const content = [`## ${input.heading}`, ...lines, updatedLine(input.updatedAt)].filter(Boolean).join('\n');
  const components: Json[] = [{ type: 10, content }];
  if (images.length) {
    components.push({
      type: 12,
      items: images.map((im) => (im.description ? { media: { url: im.url }, description: im.description.slice(0, 1024) } : { media: { url: im.url } })),
    });
  }
  const buttons = input.buttons.filter((b) => b.url.length <= 512).slice(0, 2);
  if (buttons.length) components.push({ type: 1, components: buttons.map((b) => ({ type: 2, style: 5, label: b.label.slice(0, 80), url: b.url })) });
  const accent = parseInt(input.color.replace('#', ''), 16);
  return { component: { type: 17, ...(Number.isFinite(accent) ? { accent_color: accent } : {}), components } };
}

/** The embed, made to fit: summary lines are dropped from the end, then extra pictures, until it's under 3,000 bytes. */
export function discordEmbed(input: EmbedInput): Json {
  let lines = input.lines.filter(Boolean);
  let images = input.images.filter((im) => /^https?:\/\//.test(im.url) && im.url.length <= 2048).slice(0, 4);
  let out = build(input, lines, images);
  while (bytes(out) > EMBED_MAX_BYTES && lines.length) { lines = lines.slice(0, -1); out = build(input, lines, images); }
  while (bytes(out) > EMBED_MAX_BYTES && images.length > 1) { images = images.slice(0, -1); out = build(input, lines, images); }
  return out;
}

// ---------------------------------------------------------------------------- checking

const KEYS: Record<number, string[]> = {
  17: ['type', 'id', 'components', 'accent_color', 'spoiler'],
  10: ['type', 'id', 'content'],
  12: ['type', 'id', 'items'],
  1: ['type', 'id', 'components'],
  2: ['id', 'type', 'url', 'style', 'label', 'emoji', 'disabled'],
  14: ['type', 'id', 'divider', 'spacing'],
};

/** What's wrong with an embed by Discord's rules, or [] when it's fine. */
export function embedProblems(embed: Json): string[] {
  const out: string[] = [];
  if (Object.keys(embed).join() !== 'component') out.push('the top level must be { component }');
  const root = embed.component as Json | undefined;
  if (root?.type !== 17) out.push('the top component must be a Container (17)');
  if (bytes(embed) > EMBED_MAX_BYTES) out.push(`${bytes(embed)} bytes, over ${EMBED_MAX_BYTES}`);
  let count = 0;
  let gallery = 0;
  const walk = (c: Json, depth: number) => {
    count++;
    const type = c.type as number;
    const allowed = KEYS[type];
    if (!allowed) { out.push(`type ${type} isn't allowed`); return; }
    for (const k of Object.keys(c)) if (!allowed.includes(k)) out.push(`type ${type} can't have "${k}"`);
    if (type === 17 && depth > 0) out.push('a Container can only be at the top');
    if (type === 2) {
      if (c.style !== 5) out.push('buttons must be links (style 5)');
      if (typeof c.url !== 'string' || !/^https?:\/\//.test(c.url) || c.url.length > 512) out.push(`bad button url ${String(c.url)}`);
      if (!c.label && !c.emoji) out.push('a button needs a label');
      if (typeof c.label === 'string' && c.label.length > 80) out.push('button label over 80 characters');
    }
    if (type === 12) {
      for (const it of (c.items as Json[]) ?? []) {
        gallery++;
        for (const k of Object.keys(it)) if (!['media', 'description', 'spoiler'].includes(k)) out.push(`a gallery item can't have "${k}"`);
        const media = it.media as Json | undefined;
        if (!media || Object.keys(media).join() !== 'url' || !/^https?:\/\//.test(String(media.url))) out.push('a gallery item needs media: { url }');
      }
    }
    for (const child of (c.components as Json[] | undefined) ?? []) walk(child, depth + 1);
  };
  if (root) walk(root, 0);
  if (count > EMBED_MAX_COMPONENTS) out.push(`${count} components, over ${EMBED_MAX_COMPONENTS}`);
  if (gallery > EMBED_MAX_GALLERY) out.push(`${gallery} gallery items, over ${EMBED_MAX_GALLERY}`);
  return out;
}
