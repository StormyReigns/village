// Videos on entries (docs/blocks/videos.md): reading a YouTube link, start times, YouTube's
// own addresses, and the ranking. Plain helpers, tested in videos.test.ts.
//
// Village never hosts a video: it plays in YouTube's privacy-enhanced player. What the card says (title, creator, views...)
// comes from YouTube too, saved when the link is pasted and once a day after that (youtube.ts, video-details.ts).

/** A YouTube video id: 11 letters, digits, - or _. */
export const isVideoId = (id: string) => /^[A-Za-z0-9_-]{11}$/.test(id);

/** The longest start time we keep (a day), matching the database. */
export const MAX_START = 86400;

/** "272", "272s", "4m32s", "1h2m3s" or "4:32" as seconds. Anything else is null. */
export function parseTime(raw: string | null | undefined): number | null {
  const t = (raw ?? '').trim().toLowerCase();
  if (!t) return null;
  let s: number | null = null;
  if (/^\d+s?$/.test(t)) s = parseInt(t, 10);
  else if (/^(\d+h)?(\d+m)?(\d+s)?$/.test(t)) {
    const m = /^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?$/.exec(t)!;
    s = (+(m[1] ?? 0)) * 3600 + (+(m[2] ?? 0)) * 60 + (+(m[3] ?? 0));
  } else if (/^\d+(:\d{1,2}){1,2}$/.test(t)) {
    const parts = t.split(':').map(Number);
    if (parts.slice(1).some((p) => p > 59)) return null;
    s = parts.reduce((a, p) => a * 60 + p, 0);
  }
  return s !== null && s <= MAX_START ? s : null;
}

/** Seconds as "4:32" or "1:02:03". */
export function formatTime(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = s % 60;
  const two = (n: number) => String(n).padStart(2, '0');
  return h ? `${h}:${two(m)}:${two(r)}` : `${m}:${two(r)}`;
}

/** Seconds in words, as you'd say them: "4 minutes 32", "1 hour 2 minutes 3", "45 seconds". What the Start box understood. */
export function sayTime(sec: number): string {
  const s = Math.max(0, Math.floor(sec)), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = s % 60;
  const some = (n: number, one: string) => (n ? `${n} ${one}${n === 1 ? '' : 's'}` : '');
  // Right after the minutes the seconds need no name.
  return [some(h, 'hour'), some(m, 'minute'), m && r ? String(r) : some(r, 'second')].filter(Boolean).join(' ') || 'the beginning';
}

export interface VideoLink { id: string; start: number }

const HOSTS = new Set(['youtube.com', 'www.youtube.com', 'm.youtube.com', 'music.youtube.com', 'youtube-nocookie.com', 'www.youtube-nocookie.com']);

/**
 * A pasted YouTube link as its video id and start time: watch links, youtu.be, shorts, live
 * and embed links, with or without https://, and a start from t= or start=. Null when it isn't
 * a link to one YouTube video.
 */
export function parseVideoLink(input: string): VideoLink | null {
  let raw = input.trim();
  if (!raw) return null;
  if (!/^https?:\/\//i.test(raw)) raw = `https://${raw}`;
  let url: URL;
  try { url = new URL(raw); } catch { return null; }
  const host = url.hostname.toLowerCase();
  let id: string | null = null;
  if (host === 'youtu.be') id = url.pathname.split('/')[1] ?? null;
  else if (HOSTS.has(host)) {
    const [, first, second] = url.pathname.split('/');
    if (first === 'watch') id = url.searchParams.get('v');
    else if (['shorts', 'live', 'embed', 'v'].includes(first ?? '')) id = second ?? null;
  }
  if (!id || !isVideoId(id)) return null;
  // A start in the address's #t=… counts too, as YouTube's own share links sometimes do.
  const hashT = new URLSearchParams(url.hash.replace(/^#/, '')).get('t');
  const start = parseTime(url.searchParams.get('t') ?? url.searchParams.get('start') ?? hashT) ?? 0;
  return { id, start };
}

/** YouTube's privacy-enhanced player, starting at the moment. Played only after a tap. `origin`: our own address, so the
 *  player listens to us and can be told to play the next video (VideoDock). */
export const embedUrl = (id: string, start = 0, origin?: string) =>
  `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0&playsinline=1${start > 0 ? `&start=${start}` : ''}${origin ? `&enablejsapi=1&origin=${encodeURIComponent(origin)}` : ''}`;

/** The video on YouTube itself, at the moment. */
export const watchUrl = (id: string, start = 0) => `https://www.youtube.com/watch?v=${id}${start > 0 ? `&t=${start}s` : ''}`;

/** YouTube's thumbnail picture for a video (its image server sets no cookies). */
export const thumbUrl = (id: string) => `https://i.ytimg.com/vi/${id}/hqdefault.jpg`;
/** The same picture in YouTube's smaller 16:9 size, for the row of thumbnails: `thumb` is the saved address. */
export const smallThumb = (thumb: string | null, id: string) => (thumb ?? thumbUrl(id)).replace(/\/(?:hq|sd|maxres)default(_live)?\.jpg/, '/mqdefault$1.jpg');

/** A video players can watch, as YouTube describes it. Null: the creator hides it, or YouTube doesn't say. */
export interface VideoDetails {
  ok: true; title: string; thumb: string | null; seconds: number | null; publishedAt: string | null; views: number | null; likes: number | null;
  channel: string; channelId: string; channelUrl: string; avatar: string | null; subscribers: number | null;
}
/** What's known about a video: its card, or why it can't be shown. */
export type VideoInfo = VideoDetails | { ok: false; reason: 'gone' | 'blocked' };
/** What looking up a pasted link answers (/api/videos/lookup): also "sign in first", or what went wrong. */
export type LookedUp = VideoInfo | { signIn: true } | { error: string };

/** YouTube's own page for subscribing to a channel: it asks "Subscribe?" as it opens. */
export const subscribeUrl = (channelId: string) => `https://www.youtube.com/channel/${encodeURIComponent(channelId)}?sub_confirmation=1`;

/** "5.2K views", "1 like". Null when YouTube doesn't say. */
export function countText(n: number | null, one: string): string | null {
  if (n === null) return null;
  return `${new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 }).format(n)} ${one}${n === 1 ? '' : 's'}`;
}

// ---------------------------------------------------------------- Ranking

export interface Ranked { score: number; pinned: number | null; createdAt: string }

/**
 * Best first (Build 58, 2026-12-29): the pinned ones in their order, then by score, then newest. The score blends YouTube's
 * numbers with plays and likes here; the daily job works it out (score_videos in the database), never a page being opened.
 */
export function rankVideos<T extends Ranked>(videos: T[]): T[] {
  return [...videos].sort((a, b) =>
    (a.pinned ?? Infinity) - (b.pinned ?? Infinity) || 0
    || b.score - a.score
    || Date.parse(b.createdAt) - Date.parse(a.createdAt));
}

/** A guide's row: its own videos, then the related ones, then those added by someone who didn't build the guide (`passing`,
 *  Build 60), each part best first and each video once. */
export function withRelated<T extends Ranked & { youtubeId: string; passing?: boolean }>(own: T[], related: T[]): T[] {
  const seen = new Set<string>();
  return [...rankVideos(own.filter((v) => !v.passing)), ...rankVideos(related.map((v) => ({ ...v, pinned: null }))), ...rankVideos(own.filter((v) => v.passing))]
    .filter((v) => !seen.has(v.youtubeId) && seen.add(v.youtubeId));
}

/** The most videos a guide can have of its own, matching the database. */
export const MAX_OWN = 12;

/** A guide's own videos as its writer left them, tidied: real ids, each once, 12 at most. Nothing when there are none. */
export function cleanOwn(list: unknown): VideoLink[] | undefined {
  const out: VideoLink[] = [];
  for (const x of Array.isArray(list) ? list : []) {
    const { id, start } = (x ?? {}) as Partial<VideoLink>;
    if (typeof id !== 'string' || !isVideoId(id) || out.some((v) => v.id === id)) continue;
    out.push({ id, start: Number.isInteger(start) && start! > 0 && start! <= MAX_START ? start! : 0 });
  }
  return out.length ? out.slice(0, MAX_OWN) : undefined;
}

/** From this many videos on a spot, adding one first asks "Is yours better than this one?". */
export const BETTER_CHECK_AT = 3;

/**
 * When a new account can add a video again, from the database's hint ("again:<UTC time>"), in the player's own
 * time: "You can add another at 4:15 PM.", "...tomorrow at 9:02 AM." or "...on Tuesday at 9:02 AM.".
 */
export function againText(hint: string | null | undefined, now: Date = new Date()): string {
  const at = new Date((hint ?? '').replace(/^again:/, ''));
  if (!hint?.startsWith('again:') || Number.isNaN(at.getTime())) return 'You can add more tomorrow.';
  const time = at.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  const day = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const days = Math.round((day(at) - day(now)) / 86400000);
  const when = days <= 0 ? `at ${time}` : days === 1 ? `tomorrow at ${time}` : `on ${at.toLocaleDateString([], { weekday: 'long' })} at ${time}`;
  return `You can add another ${when}.`;
}

// ---------------------------------------------------------------- Removing

/** Whoever added a video can delete it for its first hour (Matt, 2026-11-08); after that they
 *  ask the moderators. Matches remove_video() in the database. */
export const DELETE_WINDOW_MS = 60 * 60 * 1000;

/** Whole minutes left to delete your own video, or 0 when the hour is up. */
export function deleteMinutesLeft(createdAt: string, now: number): number {
  const left = Date.parse(createdAt) + DELETE_WINDOW_MS - now;
  return left > 0 ? Math.ceil(left / 60000) : 0;
}

/** The note on a removal request, so moderators know it's from whoever added the video. */
export const REMOVAL_NOTE = 'Removal requested by whoever added it.';
