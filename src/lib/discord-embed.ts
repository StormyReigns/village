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
  /** "Alexandra · Fortune's Weave", shown as a heading. */
  heading: string;
  /** One short line under the heading: what it is ("Clan leader"). */
  line?: string;
  /** Markdown lines under it, most important first: the last ones are dropped if it's too long. */
  lines: string[];
  /** The answers, each its own block with a bold label: "**Recruit**" and one route per line. */
  fields?: { label: string; lines: string[] }[];
  /** Numbers as a compact grid ("Stat Growths": HP 30, STR 35...). */
  stats?: { label: string; items: { short: string; value: number }[] };
  /** A picture beside the heading (an entry's portrait). Absolute https address. */
  thumbnail?: { url: string; description?: string };
  /** When the content last changed (ISO): "Updated 3 days ago", which keeps ageing in Discord. */
  updatedAt: string | null;
  /** Pictures under the text, the share card first: at most 4 show. Absolute https addresses. */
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

/** Numbers as a small grid in a code block, three to a row, so they line up: "HP   30   STR  35   MAG  35". */
export function statGrid(items: { short: string; value: number }[], perRow = 3): string {
  const w = Math.max(...items.map((i) => i.short.length));
  const v = Math.max(...items.map((i) => String(i.value).length));
  const rows: string[] = [];
  for (let i = 0; i < items.length; i += perRow) rows.push(items.slice(i, i + perRow).map((x) => `${x.short.padEnd(w)} ${String(x.value).padStart(v)}`).join('   '));
  return '```\n' + rows.join('\n') + '\n```';
}

/** A line's lead in bold, like a label: "**Cai**: Support 2, Renown 7", "**S** · Eshmel, Cai". */
export const boldLead = (line: string) => line.replace(/^([^:·*_\n]{1,44})(: | · )/, '**$1**$2');

interface Parts { lines: string[]; fields: { label: string; lines: string[] }[]; images: EmbedInput['images'] }

function build(input: EmbedInput, { lines, fields, images }: Parts): Json {
  const head = [`## ${input.heading}`, input.line].filter(Boolean).join('\n');
  const components: Json[] = [];
  // Discord's component embeds have no "fields" or thumbnail of their own: a Section puts the
  // picture beside the heading, and each answer is its own text block with a bold label.
  if (input.thumbnail) {
    components.push({
      type: 9, components: [{ type: 10, content: head }],
      accessory: { type: 11, media: { url: input.thumbnail.url }, ...(input.thumbnail.description ? { description: input.thumbnail.description.slice(0, 1024) } : {}) },
    });
  } else components.push({ type: 10, content: head });
  if (lines.length) components.push({ type: 10, content: lines.join('\n') });
  for (const f of fields) components.push({ type: 10, content: [`**${f.label}**`, ...f.lines.map(boldLead)].join('\n') });
  if (input.stats?.items.length) components.push({ type: 10, content: `**${input.stats.label}**\n${statGrid(input.stats.items)}` });
  const updated = updatedLine(input.updatedAt);
  if (updated) components.push({ type: 10, content: updated });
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

/**
 * The embed, made to fit under 3,000 bytes and 40 components: extra pictures go first, then the
 * last answer's last lines (an answer that loses lines says "+N more"), then summary lines.
 */
export function discordEmbed(input: EmbedInput): Json {
  const http = (u: string) => /^https?:\/\//.test(u) && u.length <= 2048;
  if (input.thumbnail && !http(input.thumbnail.url)) input = { ...input, thumbnail: undefined };
  const parts: Parts = {
    lines: input.lines.filter(Boolean),
    fields: (input.fields ?? []).filter((f) => f.lines.length).slice(0, 30).map((f) => ({ label: f.label, lines: [...f.lines] })),
    images: input.images.filter((im) => http(im.url)).slice(0, 4),
  };
  const fits = () => { const o = build(input, parts); return bytes(o) <= EMBED_MAX_BYTES ? o : null; };
  let out = fits();
  while (!out && parts.images.length > 1) { parts.images.pop(); out = fits(); }
  while (!out && parts.fields.length) {
    const last = parts.fields[parts.fields.length - 1];
    const real = last.lines.filter((l) => !/^\+\d+ more$/.test(l));
    if (real.length > 1) {
      const hidden = (last.lines.length - real.length ? Number(last.lines[last.lines.length - 1].slice(1, -5)) : 0) + 1;
      last.lines = [...real.slice(0, -1), `+${hidden} more`];
    } else parts.fields.pop();
    out = fits();
  }
  while (!out && parts.lines.length) { parts.lines.pop(); out = fits(); }
  while (!out && parts.images.length) { parts.images.pop(); out = fits(); }
  return out ?? build(input, parts);
}

// ---------------------------------------------------------------------------- checking

const KEYS: Record<number, string[]> = {
  17: ['type', 'id', 'components', 'accent_color', 'spoiler'],
  10: ['type', 'id', 'content'],
  12: ['type', 'id', 'items'],
  1: ['type', 'id', 'components'],
  2: ['id', 'type', 'url', 'style', 'label', 'emoji', 'disabled'],
  14: ['type', 'id', 'divider', 'spacing'],
  9: ['type', 'id', 'components', 'accessory'],
  11: ['type', 'id', 'media', 'description', 'spoiler'],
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
    if (type === 9) {
      const kids = (c.components as Json[] | undefined) ?? [];
      if (!kids.length || kids.length > 3 || kids.some((k) => k.type !== 10)) out.push('a Section holds 1 to 3 Text Displays');
      const acc = c.accessory as Json | undefined;
      if (!acc || (acc.type !== 11 && acc.type !== 2)) out.push('a Section needs a Thumbnail or Button beside it');
      else walk(acc, depth + 1);
    }
    if (type === 11) {
      const media = c.media as Json | undefined;
      if (!media || Object.keys(media).join() !== 'url' || !/^https?:\/\//.test(String(media.url))) out.push('a Thumbnail needs media: { url }');
    }
    for (const child of (c.components as Json[] | undefined) ?? []) walk(child, depth + 1);
  };
  if (root) walk(root, 0);
  if (count > EMBED_MAX_COMPONENTS) out.push(`${count} components, over ${EMBED_MAX_COMPONENTS}`);
  if (gallery > EMBED_MAX_GALLERY) out.push(`${gallery} gallery items, over ${EMBED_MAX_GALLERY}`);
  return out;
}
