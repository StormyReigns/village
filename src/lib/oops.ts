// An error, cut down to what may leave the page (docs/errors.md): where, what kind, its first line and the top of its stack. Never a
// name, an email, what someone wrote, or a question in the address. The browser does this before it sends, and the server again.

export interface Oops { name: string; line: string; stack: string; path: string; /** The deploy this page came from. */ build: string }
export const OOPS_MAX = { name: 40, line: 300, stack: 600, path: 120, build: 40 } as const;

const ID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi;
/** What follows these in an address is somebody's: their name, or a thing they named. */
const THEIRS = /\/(u|plans|tiers|sheets|my-map|discord-invite)\/[^/]+/g;
/** Words of the code's own, not a person's, when quoted after one of these. */
const OURS = /(?:reading|setting|property|constraint|relation|column|function|table|type) $/;

/** Quoted words: each mark is closed by its own kind (an apostrophe inside a word opens and closes nothing), or hides the rest of the line. */
const QUOTED = new RegExp(`(?<![\\w’])(?:${['""', "''", '``', '“”', '‘’'].map(([open, close]) => `${open}(.*?)(?:${close}(?!\\w)|$)`).join('|')})`, 'g');
/** As much of an error as is looked at: a few of the patterns here take far longer on a very long one. */
const READ = { message: 2000, stack: 8000 } as const;

const cut = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1) + '…' : s);

export const tidyPath = (path: string) => cut(path.replace(/[?#][\s\S]*$/, '').replace(THEIRS, '/$1/…').replace(ID, '…').replace(/[^\w\-./…[\]()]/g, ''), OOPS_MAX.path) || '/';

export function tidyLine(message: string): string {
  const line = message.trim().split(/[\r\n]/)[0]
    .replace(/\b[a-z][a-z\d+.-]*:\/\/\S+/gi, '[link]')
    .replace(/[^\s@"'<>()]+@[^\s@"'<>()]+/g, '[email]')
    .replace(/=\([^)]*\)?/g, '=(…)')
    .replace(ID, '…')
    // What couldn't be read as JSON is given as it was, quotes and all.
    .replace(/["'`].*(?= is not valid JSON)/, '"…"')
    // Quoted: often what was being read, so what somebody typed.
    .replace(QUOTED, (all: string, ...m: unknown[]) => {
      const words = all.slice(1, -1), whole = m.at(-1) as string, at = m.at(-2) as number;
      return OURS.test(whole.slice(0, at)) && /^[\w$.]{1,40}$/.test(words) && /\W$/.test(all) ? `'${words}'` : '"…"';
    });
  return cut(line, OOPS_MAX.line);
}

/** One step of a stack as it's sent. */
const STEP = /^(?:[\w$.<> []{1,60} )?[\w\-./[\]()@~]{1,80}:\d+:\d+$/;
/** The top of the stack: each step's function and file, without the site's address or this computer's folders. */
export const tidyStack = (stack: string) => cut(stack.split('\n').flatMap((l) => {
  const m = /^\s*at (?:(.*?) \()?(.+?):(\d+):(\d+)\)?\s*$/.exec(l) ?? /^(.*?)@(.+?):(\d+):(\d+)\s*$/.exec(l);
  if (!m) return [];
  const file = m[2].replace(/[?#].*$/, '').replace(/\\/g, '/').split('/').slice(-2).join('/');
  return [`${(m[1] ?? '').replace(/[^\w$.<> []/g, '').slice(0, 60)} ${file.replace(/[^\w\-./[\]()@~]/g, '').slice(-80)}:${m[3]}:${m[4]}`.trim()];
}).slice(0, 4).join('\n'), OOPS_MAX.stack);

const has = (e: unknown): e is { name?: unknown; message?: unknown; stack?: unknown } => typeof e === 'object' && e !== null;

/** Nothing for what isn't ours to mend: a page left mid-way, a phone with no signal, a browser's own grumbling, an add-on. */
export function oopsOf(error: unknown, path: string, build: string): Oops | null {
  // Thrown, but no error: its words could be anything, so only that it happened is said.
  const e = has(error) ? error : {}, name = typeof e.name === 'string' && /^[A-Za-z][\w$]*$/.test(e.name) ? e.name.slice(0, OOPS_MAX.name) : 'Error';
  const message = typeof e.message === 'string' ? e.message.slice(0, READ.message) : '', stack = typeof e.stack === 'string' ? e.stack.slice(0, READ.stack) : '';
  if (name === 'AbortError' || name === 'ResponseAborted' || /^(Script error\.?|ResizeObserver loop.*|Failed to fetch.*|Load failed|NetworkError when attempting.*|The (operation|user|render|request|connection) .*(aborted|closed).*|aborted)$/i.test(message.trim())) return null;
  if (/\b(chrome|moz|safari-web|safari)-extension:\/\//.test(stack)) return null;
  return { name, line: tidyLine(message) || 'It said nothing', stack: tidyStack(stack), path: tidyPath(path), build: /^[0-9a-f]{7,40}$/.test(build) ? build.slice(0, 7) : '' };
}

/** What the browser sent, if it's exactly an Oops; tidied again, since anyone can send anything. */
export function readOops(said: unknown): Oops | null {
  if (!has(said) || Array.isArray(said)) return null;
  const o = said as Record<string, unknown>, keys = Object.keys(OOPS_MAX) as (keyof Oops)[];
  if (Object.keys(o).length !== keys.length || !keys.every((k) => typeof o[k] === 'string' && (o[k] as string).length <= OOPS_MAX[k])) return null;
  const { name, line, stack, path, build } = o as unknown as Oops;
  if (!/^[A-Za-z][\w$]*$/.test(name) || (build && !/^[0-9a-f]{7}$/.test(build))) return null;
  return { name, line: tidyLine(line), stack: stack.split('\n').filter((l) => STEP.test(l)).slice(0, 4).join('\n'), path: tidyPath(path), build };
}

/** The same error, whatever the numbers in it and whichever page it's on. */
export const sameOops = (o: Oops) => `${o.name} ${o.line} ${o.stack.split('\n')[0]}`.replace(/\d+/g, '#');
