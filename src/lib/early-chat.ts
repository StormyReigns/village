// A chat's first read, asked for by the page's own HTML (docs/forums.md, "Fast to open"). Without it the words are only
// asked for once all the page's code has arrived and started; with it they come in at the same time as the code. The
// answer waits on the window, and the database client takes it when it asks the very same question
// (src/lib/supabase/shared-fetch.ts), so nothing else in the app knows. A question asked differently is just asked.

/** What a chat's messages are read as (useWorkshop.ts). Without spaces, as sent. */
// A post's own message says what its topic is for and which reply is its best answer, so the votes and the pinned answer
// have their places from the first draw (Build 42).
export const MESSAGE = '*,author:profiles!chat_messages_author_id_fkey(*),topic:chat_topics(kind),answer:chat_answers!chat_answers_post_id_fkey(message_id)';
export const THREAD_MAX = 500;
/** A forum's list: one answer from the database (forum_list, 20270130000000_forum_list.sql), the same for everyone who may read it. */
export const LIST = 'forum_list';

/** A read as one name, whatever order its parts are in. The public key isn't part of the question. */
export function readName(url: string): string {
  const u = new URL(url);
  return `${u.pathname}?${[...u.searchParams].filter(([k]) => k !== 'apikey').map(([k, v]) => `${k}=${v}`).sort().join('&')}`;
}

export interface Early { url: string; at: number; answer: Promise<string | null> }
declare global { interface Window { villageEarly?: Early[] } }
/** An answer older than this isn't news any more. */
export const EARLY_MS = 8000;

/** Takes the answer to this read, if the page asked it early. Each is handed out once. */
export function takeEarly(url: string): Promise<string | null> | null {
  const all = typeof window === 'undefined' ? undefined : window.villageEarly;
  if (!all?.length) return null;
  const name = readName(url), i = all.findIndex((e) => readName(e.url) === name);
  if (i < 0) return null;
  const [e] = all.splice(i, 1);
  return performance.now() - e.at < EARLY_MS ? e.answer : null;
}

/** The address a forum page reads first: the open post's messages, or the forum's list. */
export function earlyReads(base: string, path: string, search: string): string[] {
  const game = /^\/g\/([a-z0-9-]+)\/forum\/?$/.exec(path)?.[1], scope = game ? 'game' : /^\/talk\/?$/.test(path) ? 'talk' : /^\/forum\/?$/.test(path) ? 'site' : null;
  if (!scope) return [];
  const q = new URLSearchParams(search), chat = q.get('chat');
  const read = (p: Record<string, string>) => `${base}/rest/v1/chat_messages?${new URLSearchParams({ removed_at: 'is.null', ...p })}`;
  if (chat) return /^post:\d+$/.test(chat) ? [read({ select: MESSAGE, ...(game ? { game_id: `eq.${game}` } : { scope: `eq.${scope}` }), or: `(thread_key.eq.${chat})`, order: 'id.desc', limit: String(THREAD_MAX) })] : [];
  if (q.get('msg')) return [];
  return [`${base}/rest/v1/rpc/${LIST}?${new URLSearchParams({ p_scope: scope, ...(game ? { p_game: game } : {}) })}`];
}

/**
 * The script for the page's HTML. It's `earlyReads` again in plain words, since it runs before any of our code;
 * early-chat.test.ts checks that both ask the same. The key is the public one, sent in the address so the browser needn't
 * ask permission first (a second trip).
 */
export function earlyScript(base: string, key: string): string {
  if (!base || !key) return '';
  const j = (v: unknown) => JSON.stringify(v).replace(/</g, '\\u003c');
  return `(function(){try{var p=location.pathname,g=(/^\\/g\\/([a-z0-9-]+)\\/forum\\/?$/.exec(p)||[])[1],s=g?'game':/^\\/talk\\/?$/.test(p)?'talk':/^\\/forum\\/?$/.test(p)?'site':'';if(!s)return;`
    + `var q=new URLSearchParams(location.search),c=q.get('chat'),L=[],r=function(t,o){L.push(${j(base)}+'/rest/v1/'+t+'?'+new URLSearchParams(o))};`
    + `if(c){if(/^post:\\d+$/.test(c)){var o={removed_at:'is.null',select:${j(MESSAGE)},or:'(thread_key.eq.'+c+')',order:'id.desc',limit:'${THREAD_MAX}'};if(g)o.game_id='eq.'+g;else o.scope='eq.'+s;r('chat_messages',o)}}`
    + `else if(!q.get('msg')){var a={p_scope:s};if(g)a.p_game=g;r('rpc/${LIST}',a)}`
    + `window.villageEarly=L.map(function(u){return{url:u,at:performance.now(),answer:fetch(u+'&apikey='+encodeURIComponent(${j(key)})).then(function(x){return x.ok?x.text():null}).catch(function(){return null})}})`
    + `}catch(e){}})()`;
}
