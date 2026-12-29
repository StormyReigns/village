// The steps of a guide (Block 3, docs/blocks/guides.md). A guide's steps are kept as they
// always have been: one step per line of its "Steps" text, so Drafts, history and the guides
// already live work unchanged. Two marks ride along on a line:
//   ||Beat the boss with Fabio||       a spoiler step, covered until the player taps it
//   Go up the stairs [picture:path]    a picture, kept in the guide-pictures bucket (its size may follow: path#1600x900)
// And one on a line of its own, the first:
//   [list]                             choices or things to look up, not steps: no numbers, nothing to tick
//   [walkthrough]                      a long guide in sections of numbered steps, each with a link of its own (further down)

import { cleanOwn, isVideoId, MAX_START, type VideoLink } from './videos.ts';
import { plainTextRefs } from './text-refs.ts';

export const STEPS = 'Steps';
export const TIP = 'Tip';
export const WATCH_OUT = 'Watch out';
/** Where guide pictures live (supabase/migrations/20261106000000_guide_pictures.sql). */
export const GUIDE_PICTURES = 'guide-pictures';

/** A picture's own size in pixels. */
export interface PicSize { w: number; h: number }
export interface Step { text: string; spoiler: boolean; picture?: string; size?: PicSize }

const PICTURE = /\s*\[picture:([^\]\s]*)\]/;

/**
 * Whether a picture mark names one of our own uploads: game/person/uuid.ext in the
 * guide-pictures bucket, nothing else. Never a web address, never "..", so a step can't
 * point players at a picture somewhere else.
 */
export const isPicturePath = (path: string) =>
  /^[a-z0-9]+(?:-[a-z0-9]+)*\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(?:webp|jpg|gif|png)$/.test(path);

/** What a picture mark holds: the upload and, since Build 53, its size, which keeps its place on the page while it loads.
 *  Nothing when it isn't one of our uploads. */
function readMark(mark: string | undefined): { picture?: string; size?: PicSize } {
  const [path, px = ''] = (mark ?? '').split('#');
  if (!isPicturePath(path)) return {};
  const m = /^([1-9]\d{0,4})x([1-9]\d{0,4})$/.exec(px);
  return m ? { picture: path, size: { w: Number(m[1]), h: Number(m[2]) } } : { picture: path };
}
/** An upload as a mark; '' when it isn't one of ours. */
export const pictureMark = (picture: string | undefined, size?: PicSize) =>
  (picture && isPicturePath(picture) ? `[picture:${picture}${size ? `#${size.w}x${size.h}` : ''}]` : '');
/** A Picture field's picture: its text is one mark. */
export const pictureIn = (text: string | undefined) => readMark(PICTURE.exec(text ?? '')?.[1]);
/** Stands in for a picture on the builders' sample cards. */
export const SAMPLE_PICTURE = '[picture:sample]';

/** One line as a step. A picture mark that isn't one of our uploads is dropped. */
export function parseStep(line: string): Step {
  let text = line.trim();
  const pic = PICTURE.exec(text);
  if (pic) text = (text.slice(0, pic.index) + text.slice(pic.index + pic[0].length)).trim();
  const spoiler = text.length > 4 && text.startsWith('||') && text.endsWith('||');
  if (spoiler) text = text.slice(2, -2).trim();
  return { text, spoiler, picture: undefined, ...readMark(pic?.[1]) };
}

const LIST_LINE = /^\s*\[list\][^\S\n]*(?:\n|$)/i;
/** What a list is called where steps say "Steps". */
export const LIST_NAME = 'The list';

/** Whether a guide's "Steps" text is a list: things to pick from or look up, not one thing after another. */
export const isList = (text: string | undefined) => LIST_LINE.test(text ?? '');

/** A guide's "Steps" text as steps (or a list's lines, or all of a walkthrough's steps in one row). Blank lines are skipped. */
export const parseSteps = (text: string | undefined): Step[] => (isWalkthrough(text)
  ? parseWalkthrough(text).flatMap((s) => s.steps.map(({ text: words, spoiler, picture, size }) => ({ text: words, spoiler, picture, ...(size && { size }) })))
  : (text ?? '').replace(LIST_LINE, '').split('\n').filter((l) => l.trim()).map(parseStep));

/** A step back as one line. Line breaks inside a step become spaces, so it stays one step. */
export function stepLine(s: Step): string {
  const text = s.text.replace(/\s*\n\s*/g, ' ').trim();
  if (!text && !s.picture) return '';
  const body = s.spoiler && text ? `||${text}||` : text;
  return [body, pictureMark(s.picture, s.size)].filter(Boolean).join(' ');
}

/** Steps back as the "Steps" text, marked when they're a list. Empty steps are dropped. */
export function stepsText(steps: Step[], list = false): string {
  const lines = steps.map(stepLine).filter(Boolean);
  return (list && lines.length ? ['[list]', ...lines] : lines).join('\n');
}

/** How many steps a guide has, for its row in the list. */
export const stepCount = (text: string | undefined) => parseSteps(text).length;

/** A short, steady stand-in for some words (FNV-1a), to key a tick by what a step says. */
function short(words: string) {
  let h = 0x811c9dc5;
  for (const c of words) h = Math.imul(h ^ c.codePointAt(0)!, 0x01000193) >>> 0;
  return h.toString(36);
}

/**
 * The key each step's tick is kept under, with the player's other ticks (useTicks). It goes by the step's words, not its
 * number: adding or moving a step keeps every tick where it belongs, and a rewritten step alone starts over. Marks don't
 * count, so covering a step or changing its picture keeps the tick. The same words twice are told apart by order.
 */
export function stepKeys(blockId: string, entryId: string, steps: Step[]): string[] {
  const seen = new Map<string, number>();
  return steps.map((s) => {
    const words = short(s.text.trim().toLowerCase().replace(/\s+/g, ' ') || s.picture || '');
    const n = (seen.get(words) ?? 0) + 1;
    seen.set(words, n);
    return `step:${blockId}.${entryId}.${words}${n > 1 ? `.${n}` : ''}`;
  });
}

/** How far a player is: "6 of 9 done", or undefined before the first tick (and for a single step, which has no box). */
export function stepsDone(keys: string[], ticks: Set<string> | undefined) {
  const done = keys.length > 1 ? keys.filter((k) => ticks?.has(k)).length : 0;
  return done ? { done, all: done === keys.length, text: done === keys.length ? `All ${keys.length} done` : `${done} of ${keys.length} done` } : undefined;
}

/** A step as plain words, for search and for "What changes" (marks spelled out). */
export function stepWords(s: Step) {
  const text = plainTextRefs(s.text);
  return [s.spoiler ? `(spoiler) ${text}` : text, s.picture ? '(picture)' : ''].filter(Boolean).join(' ');
}

// ---------------------------------------------------------------- Write-up
// The creative version of a guide (Matt, 2026-11-08): a short article of sections, kept as the
// "Write-up" text. A section starts at a "## Heading" line ("##" alone for one without a
// heading); the text before the first one is a section without a heading. Inside a section,
// a "[spoiler]" line covers it until tapped and a "[picture:…]" line is its picture (the same
// bucket and rules as a step's). Everything else is its words; a blank line starts a new
// paragraph.

export const WRITEUP = 'Write-up';

export interface WriteSection { heading: string; text: string; spoiler: boolean; picture?: string; size?: PicSize }

const HEADING = /^##(?:\s+(.*))?$/;
const SPOILER_LINE = /^\[spoiler\]$/i;
const PICTURE_LINE = /^\[picture:([^\]\s]*)\]$/;

/** A guide's "Write-up" text as sections. Empty sections are skipped. */
export function parseWriteup(text: string | undefined): WriteSection[] {
  const out: WriteSection[] = [];
  let cur: WriteSection & { lines: string[] } = { heading: '', text: '', spoiler: false, lines: [] };
  const close = () => {
    const words = cur.lines.join('\n').replace(/\n{3,}/g, '\n\n').trim();
    if (cur.heading || words || cur.picture) out.push({ heading: cur.heading, text: words, spoiler: cur.spoiler, picture: cur.picture, ...(cur.size && { size: cur.size }) });
  };
  for (const raw of (text ?? '').split('\n')) {
    // Marks count only at the very start of a line, so words nudged by a space stay words.
    const line = raw.trimEnd();
    const h = HEADING.exec(line);
    if (h) { close(); cur = { heading: (h[1] ?? '').trim(), text: '', spoiler: false, lines: [] }; continue; }
    if (SPOILER_LINE.test(line)) { cur.spoiler = true; continue; }
    const pic = PICTURE_LINE.exec(line);
    if (pic) { const at = readMark(pic[1]); if (at.picture) { cur.picture = at.picture; cur.size = at.size; } continue; }
    cur.lines.push(line.trim());
  }
  close();
  return out;
}

/** Sections back as the "Write-up" text. Empty sections are dropped. */
export function writeupText(sections: WriteSection[]): string {
  const kept = sections.map((s) => ({ ...s, heading: s.heading.replace(/\s*\n\s*/g, ' ').trim(), text: s.text.replace(/\n{3,}/g, '\n\n').trim() }))
    .filter((s) => s.heading || s.text || (s.picture && isPicturePath(s.picture)));
  return kept.map((s, i) => [
    s.heading ? `## ${s.heading}` : i > 0 ? '##' : '',
    s.spoiler ? '[spoiler]' : '',
    // A line of the words that looks like a mark would be read as one, so it's nudged.
    s.text.split('\n').map((l) => (HEADING.test(l.trim()) || SPOILER_LINE.test(l.trim()) || PICTURE_LINE.test(l.trim()) ? ` ${l}` : l)).join('\n'),
    pictureMark(s.picture, s.size),
  ].filter(Boolean).join('\n')).join('\n');
}

/** A section's paragraphs. */
export const paragraphs = (text: string) => text.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);

/** A section as plain words, for search, share cards and "What changes". */
export function sectionWords(s: WriteSection) {
  return [s.spoiler ? '(spoiler)' : '', s.heading && `${s.heading}:`, plainTextRefs(s.text).replace(/\s*\n\s*/g, ' '), s.picture ? '(picture)' : ''].filter(Boolean).join(' ');
}

/** Switching a guide to a write-up keeps every step: plain steps become paragraphs, and a
 *  step with a picture or a spoiler becomes its own section, so it keeps them. */
export function stepsToWriteup(text: string | undefined): string {
  const out: WriteSection[] = [];
  for (const s of parseSteps(text)) {
    const last = out[out.length - 1];
    if (!s.spoiler && !s.picture && last && !last.spoiler && !last.picture) last.text += `\n\n${s.text}`;
    else out.push({ heading: '', text: s.text, spoiler: s.spoiler, picture: s.picture, size: s.size });
  }
  return writeupText(out);
}

/** Switching a write-up to steps keeps every paragraph: each becomes a step (the section's
 *  heading leads its first one), the picture goes on the section's last step, and a spoiler
 *  section's steps are spoilers. */
export function writeupToSteps(text: string | undefined): string {
  const steps: Step[] = [];
  for (const s of parseWriteup(text)) {
    const ps = paragraphs(s.text);
    const lines = ps.length ? ps : [''];
    lines.forEach((p, i) => steps.push({
      text: i === 0 && s.heading ? (p ? `${s.heading}: ${p}` : s.heading) : p,
      spoiler: s.spoiler,
      ...(i === lines.length - 1 && { picture: s.picture, size: s.size }),
    }));
  }
  return stepsText(steps);
}

// ---------------------------------------------------------------- Walkthrough
// A guide long enough to get lost in (Build 59, 2026-12-29; docs/blocks/guides.md, "Walkthroughs"): sections ("Water Temple") of
// numbered steps, kept as the "Steps" text under a first line of "[walkthrough]", so Drafts, votes and history work unchanged:
//   [walkthrough]
//   ## Water Temple {k3f9ab}                                     a section
//   Lower the water. {p0c2xz} [picture:path#1600x900]            a step, with its picture
//   ||Morpha is weak to the Longshot.|| {m81qrt} [video:id@95]   a covered step, with a video from 1:35
// The six letters in braces are what a link to it holds. They're made once and stay with the step when it's moved, reworded or
// steps are added around it. Its number is only ever counted, never kept.

export interface WalkVideo { id: string; start: number }
export interface WalkStep extends Step { id: string; video?: WalkVideo }
export interface WalkSection { id: string; heading: string; steps: WalkStep[] }

/** What a walkthrough is called where steps say "Steps". */
export const WALK_NAME = 'Walkthrough';
const WALK_LINE = /^\s*\[walkthrough\][^\S\n]*(?:\n|$)/i;
const WALK_ID = /\s*\{([a-z0-9]{6})\}\s*$/;
const VIDEO = /\s*\[video:([^\]\s@]*)(?:@(\d+))?\]/;

/** Whether a guide's "Steps" text is a walkthrough. */
export const isWalkthrough = (text: string | undefined) => WALK_LINE.test(text ?? '');
/** Whether this could be a step's (or section's) id, as it comes in an address or a chat message. */
export const isStepId = (id: string | null | undefined): id is string => /^[a-z0-9]{6}$/.test(id ?? '');
/** A new step's id. Two alike in one walkthrough is a one in two billion chance; parseWalkthrough tells them apart anyway. */
export const newStepId = () => Array.from(crypto.getRandomValues(new Uint8Array(6)), (n) => (n % 36).toString(36)).join('');

const six = (words: string) => short(words).padStart(6, '0').slice(-6);

/** A walkthrough's sections. A step or section without an id (typed by hand), or with one that's taken, gets one from its words. */
export function parseWalkthrough(text: string | undefined): WalkSection[] {
  const out: WalkSection[] = [], taken = new Set<string>();
  const own = (id: string | undefined, words: string) => {
    let mine = id && !taken.has(id) ? id : six(words);
    for (let n = 2; taken.has(mine); n++) mine = six(`${words}.${n}`);
    taken.add(mine);
    return mine;
  };
  for (const raw of (text ?? '').replace(WALK_LINE, '').split('\n')) {
    if (!raw.trim()) continue;
    // A heading counts only at the very start of a line, so a step's words nudged by a space stay words.
    const h = HEADING.exec(raw.trimEnd());
    if (h) {
      const at = WALK_ID.exec(` ${h[1] ?? ''}`), heading = (h[1] ?? '').replace(WALK_ID, '').trim();
      out.push({ id: own(at?.[1], `## ${heading}`), heading, steps: [] });
      continue;
    }
    if (!out.length) out.push({ id: own(undefined, '##'), heading: '', steps: [] });
    let line = raw.trim();
    const pic = PICTURE.exec(line);
    if (pic) line = line.slice(0, pic.index) + line.slice(pic.index + pic[0].length);
    const film = VIDEO.exec(line);
    if (film) line = line.slice(0, film.index) + line.slice(film.index + film[0].length);
    const at = WALK_ID.exec(line);
    const step = parseStep(line.replace(WALK_ID, ''));
    const start = Number(film?.[2] ?? 0);
    out[out.length - 1].steps.push({
      ...step, ...readMark(pic?.[1]), id: own(at?.[1], step.text || pic?.[1] || film?.[1] || ''),
      ...(film && isVideoId(film[1]) && { video: { id: film[1], start: start <= MAX_START ? start : 0 } }),
    });
  }
  return out;
}

/** Sections back as text. A step with nothing in it is dropped, and so is a section with no name and no steps. */
export function walkthroughText(sections: WalkSection[]): string {
  const lines = sections.flatMap((s) => {
    const heading = s.heading.replace(/\s*\n\s*/g, ' ').trim();
    const steps = s.steps.flatMap((x) => {
      const text = x.text.replace(/\s*\n\s*/g, ' ').trim(), film = x.video && isVideoId(x.video.id) ? `[video:${x.video.id}@${x.video.start}]` : '', pic = pictureMark(x.picture, x.size);
      if (!text && !pic && !film) return [];
      // Words that look like a heading are nudged, so they stay a step.
      const body = x.spoiler && text ? `||${text}||` : HEADING.test(text) ? ` ${text}` : text;
      return [[body, `{${x.id}}`, pic, film].filter(Boolean).join(' ')];
    });
    return heading || steps.length ? [`## ${heading ? `${heading} ` : ''}{${s.id}}`, ...steps] : [];
  });
  return lines.length ? ['[walkthrough]', ...lines].join('\n') : '';
}

/** What a section is called: its heading, else its place ("Part 2"). */
export const sectionName = (s: Pick<WalkSection, 'heading'>, i: number) => s.heading || `Part ${i + 1}`;
/** The same, or nothing for the only section of a walkthrough that never named one: its steps are just steps. */
const nameIn = (all: WalkSection[], i: number) => (all.length === 1 && !all[0].heading ? '' : sectionName(all[i], i));

/** A place in a walkthrough: a section, or a step in one, with its numbers as they are now. */
export interface WalkSpot { section: WalkSection; name: string; /** The step, and its number in its section. */ step?: WalkStep; n?: number }
/** What an id points at, or null once it's gone. */
export function findSpot(sections: WalkSection[], id: string): WalkSpot | null {
  for (const [i, section] of sections.entries()) {
    if (section.id === id) return { section, name: nameIn(sections, i) };
    const n = section.steps.findIndex((x) => x.id === id);
    if (n >= 0) return { section, name: nameIn(sections, i), step: section.steps[n], n: n + 1 };
  }
  return null;
}
/** "Water Temple, step 3", "Water Temple" for a section, or "Step 3" where there's only one, unnamed. */
export const spotName = (s: Pick<WalkSpot, 'name' | 'n'>) => (!s.n ? s.name || 'The start' : s.name ? `${s.name}, step ${s.n}` : `Step ${s.n}`);
/** What a card says a step tells you to do, or that it's covered. Nothing for a section. */
export const spotWords = (s: WalkSpot) => (!s.step ? '' : s.step.spoiler ? 'Spoiler' : plainTextRefs(s.step.text));

/** A guide's walkthrough, wherever its Block keeps it; null when it's another kind of guide. */
export function walkthroughOf(entry: { sections: { text?: string }[] }): WalkSection[] | null {
  const text = entry.sections.find((s) => isWalkthrough(s.text))?.text;
  return text === undefined ? null : parseWalkthrough(text);
}

/** The videos in its steps, each once, in order. */
export function walkVideos(text: string | undefined): WalkVideo[] {
  const out: WalkVideo[] = [];
  if (isWalkthrough(text)) for (const s of parseWalkthrough(text)) for (const x of s.steps) if (x.video && !out.some((v) => v.id === x.video!.id)) out.push(x.video);
  return out;
}

const stepFilms = (sections: { text?: string }[]) => sections.flatMap((s) => walkVideos(s.text));
/** A guide's own videos as its editor lists them: the ones in its steps are set there, not in the list. */
export function besideSteps(videos: VideoLink[] | undefined, sections: { text?: string }[]): VideoLink[] | undefined {
  const inSteps = new Set(stepFilms(sections).map((v) => v.id)), rest = (videos ?? []).filter((v) => !inSteps.has(v.id));
  return rest.length ? rest : undefined;
}
/** And as they're sent: a step's video is one of the guide's own too, so publishing the guide keeps its details and lets it be
 *  reported and taken down like any other (docs/blocks/videos.md, "On a guide"). */
export const withStepVideos = (videos: VideoLink[] | undefined, sections: { text?: string }[]) => {
  const films = stepFilms(sections);
  return cleanOwn(films.length ? [...films, ...(besideSteps(videos, sections) ?? [])] : videos);
};

/** "3 sections · 60 steps", for its row in the list. */
export function walkCount(sections: WalkSection[]) {
  const steps = sections.reduce((n, s) => n + s.steps.length, 0), say = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;
  return [sections.length > 1 ? say(sections.length, 'section') : '', say(steps, 'step')].filter(Boolean).join(' · ');
}

/** Its sections and steps as plain words, a line each, for "What changes". */
export const walkWords = (text: string | undefined) => parseWalkthrough(text).flatMap((s, i) => [
  sectionName(s, i), ...s.steps.map((x, n) => `${n + 1}. ${[stepWords(x), x.video ? `(video youtu.be/${x.video.id}${x.video.start ? ` from ${x.video.start} s` : ''})` : ''].filter(Boolean).join(' ')}`),
]).join('\n');

/** Switching to a walkthrough keeps every line: a write-up's sections stay sections, and steps start as one. */
export function toWalkthrough(steps: Step[] | null, writeup?: WriteSection[]): string {
  const step = (s: Step): WalkStep => ({ ...s, id: newStepId() });
  if (steps) return walkthroughText([{ id: newStepId(), heading: '', steps: steps.map(step) }]);
  return walkthroughText((writeup ?? []).map((w) => {
    const ps = paragraphs(w.text), lines = ps.length ? ps : w.picture ? [''] : [];
    return { id: newStepId(), heading: w.heading, steps: lines.map((p, i) => step({ text: p.replace(/\s*\n\s*/g, ' '), spoiler: w.spoiler, ...(i === lines.length - 1 && { picture: w.picture, size: w.size }) })) };
  }));
}

/** And back: a section's name leads its first step. */
export const walkthroughToSteps = (text: string | undefined): Step[] => parseWalkthrough(text).flatMap((s) => {
  const steps = s.steps.map(({ text: words, spoiler, picture, size }): Step => ({ text: words, spoiler, picture, size }));
  if (!s.heading) return steps;
  // A covered first step keeps its cover: the name goes on a line of its own.
  if (!steps.length || steps[0].spoiler) return [{ text: s.heading, spoiler: false }, ...steps];
  return [{ ...steps[0], text: steps[0].text ? `${s.heading}: ${steps[0].text}` : s.heading }, ...steps.slice(1)];
});

/** As a write-up: each section with its steps as paragraphs, starting another after a picture or around a covered step. */
export function walkthroughToWriteup(text: string | undefined): string {
  return writeupText(parseWalkthrough(text).flatMap((s) => {
    const out: WriteSection[] = [{ heading: s.heading, text: '', spoiler: false }];
    for (const x of s.steps) {
      const last = out[out.length - 1];
      if (last.picture || last.spoiler !== x.spoiler) out.push({ heading: '', text: x.text, spoiler: x.spoiler, picture: x.picture, size: x.size });
      else { last.text += (last.text ? '\n\n' : '') + x.text; last.picture = x.picture; last.size = x.size; }
    }
    return out;
  }));
}
