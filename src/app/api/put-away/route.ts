import { picturesIn, PRIVATE_PLACE, PUBLIC_PLACE, settle, type HeldRow, type Places } from '@/lib/put-away';
import { serverClient } from '@/lib/supabase/server';
import { serverDb } from '@/lib/youtube-server';

// A message's pictures where they belong (docs/staff.md, "Serious reports"). Anyone may ask for a message to be looked at again: where its
// files go is the database's to say, and the answer tells nothing. With `see`, whoever may read a waiting message gets links to its pictures.

const ROW = 'id, author_id, game_id, attachments, poll, held_at, removed_at';
const must = <T,>({ data, error }: { data: T; error: { message: string } | null }): T => { if (error) throw new Error(error.message); return data; };
const answer = (body: object, status = 200) => Response.json(body, { status, headers: { 'cache-control': 'no-store' } });

function places(db: NonNullable<ReturnType<typeof serverDb>>): Places {
  return {
    message: async (id) => must(await db.from('chat_messages').select(ROW).eq('id', id).maybeSingle()) as HeldRow | null,
    reported: async (id) => Boolean(must(await db.from('flags').select('id').eq('message_id', id).in('reason', ['child', 'private']).limit(1))?.length),
    hidden: async (author) => (must(await db.from('chat_messages').select(ROW).eq('author_id', author).not('removed_at', 'is', null).limit(1000)) ?? []) as HeldRow[],
    kept: async (refs) => (must(await db.from('concern_pictures').select('ref').in('ref', refs).in('state', ['removed', 'swapped'])) ?? []).map((x) => x.ref as string),
    move: async (path, away) => {
      const inside = `${PUBLIC_PLACE}/${path}`;
      const { error } = away ? await db.storage.from(PUBLIC_PLACE).move(path, inside, { destinationBucket: PRIVATE_PLACE })
        : await db.storage.from(PRIVATE_PLACE).move(inside, path, { destinationBucket: PUBLIC_PLACE });
      if (error && !/not.?found/i.test(error.message)) throw new Error(error.message);
      return !error;
    },
  };
}

export async function POST(req: Request) {
  const b = await req.json().catch(() => null) as { message?: unknown; see?: unknown } | null;
  const id = b?.message;
  if (typeof id !== 'number' || !Number.isSafeInteger(id) || id < 1) return answer({ error: 'Which message?' }, 400);
  const db = serverDb();
  if (!db) { console.error('Put away: SUPABASE_SECRET_KEY is missing on this server.'); return answer({ ok: false }); }
  let ok = true;
  try { await settle(id, places(db)); } catch (e) { ok = false; console.error('Put away: a message’s pictures weren’t moved.', e instanceof Error ? e.message : ''); }
  if (b?.see !== true) return answer({ ok });

  // Read as the person asking: a waiting message shows itself to nobody else.
  const { data: m } = await (await serverClient())?.from('chat_messages').select(ROW).eq('id', id).not('held_at', 'is', null).maybeSingle() ?? { data: null };
  if (!m) return answer({ ok, pictures: [] });
  const { data } = await db.storage.from(PRIVATE_PLACE).createSignedUrls(picturesIn(m as HeldRow).map((p) => `${PUBLIC_PLACE}/${p}`), 60);
  return answer({ ok, pictures: (data ?? []).flatMap((x) => (x.signedUrl ? [x.signedUrl] : [])) });
}
