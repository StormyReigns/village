// The check on a rights form sent without an account (docs/staff.md, "Concerns"): Cloudflare Turnstile draws it on the page
// (src/components/concern/HumanCheck.tsx), and the site's server asks Cloudflare here whether it went through. No secret lives in this file.

const ASK = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';

/** `yes`: it went through. `no`: it didn't, or there was none. `unknown`: it can't be looked at right now, which isn't the visitor's doing. */
export type Checked = 'yes' | 'no' | 'unknown';

/** What Cloudflare says about the visitor's side. Anything else it answers is about our settings or its own trouble. */
const THEIRS = ['missing-input-response', 'invalid-input-response', 'timeout-or-duplicate'];

export async function lookAtCheck(token: unknown, keys: { site?: string; secret?: string }, ask: typeof fetch = fetch): Promise<Checked> {
  if (!keys.site?.trim() || !keys.secret?.trim()) return 'unknown';
  try {
    // Asked with no token too: whether Cloudflare answers at all is what tells "none was done" from "none could be".
    const response = typeof token === 'string' && token.length <= 2048 ? token : '';
    const r = await ask(ASK, {
      method: 'POST', headers: { 'content-type': 'application/json' }, cache: 'no-store', signal: AbortSignal.timeout(6000),
      body: JSON.stringify({ secret: keys.secret.trim(), response }),
    });
    const said = await r.json() as { success?: unknown; 'error-codes'?: unknown } | null;
    if (said?.success === true) return response ? 'yes' : 'no';
    const codes = Array.isArray(said?.['error-codes']) ? said['error-codes'] : [];
    return codes.some((c) => THEIRS.includes(c)) ? 'no' : 'unknown';
  } catch { return 'unknown'; }
}

const text = (v: unknown) => (typeof v === 'string' ? v : null);
const id = (v: unknown) => (typeof v === 'string' && /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(v) ? v : null);

/** What the database's send_rights_form() is given. What a form may say is the database's to decide. */
export function formArgs(b: Record<string, unknown>, address: string | null, checked: boolean) {
  return {
    p_name: text(b.name), p_email: text(b.email), p_work: text(b.work), p_place: text(b.place), p_statement: text(b.statement), p_device: id(b.device),
    p_ref: text(b.ref), p_card: id(b.card), p_message: Number.isSafeInteger(b.message) ? b.message as number : null,
    p_address: address, p_checked: checked,
  };
}

/** Where a visitor writes from: the first address, which Vercel sets itself. */
export const addressOf = (h: Headers) => h.get('x-forwarded-for')?.split(',')[0].trim() || null;

type Send = (args: ReturnType<typeof formArgs>) => PromiseLike<{ data: unknown; error: { code?: string; message: string } | null }>;
export interface Answer { status: number; body: { blurred: boolean } | { error: string } }

/** One form, from what the browser sent to what it's told. `send` is null where the server has no key to the database. */
export async function takeForm(b: unknown, address: string | null, keys: { site?: string; secret?: string }, send: Send | null, ask: typeof fetch = fetch): Promise<Answer> {
  if (!b || typeof b !== 'object' || Array.isArray(b)) return { status: 400, body: { error: 'Reload the page and try again.' } };
  const form = b as Record<string, unknown>, later = { status: 503, body: { error: 'It couldn’t be sent. What you wrote is still here: try again in a moment, or sign in to send it.' } };
  if (!send) { console.error('Concerns: SUPABASE_SECRET_KEY is missing on this server.'); return later; }
  const checked = await lookAtCheck(form.token, keys, ask);
  if (checked === 'no') return { status: 400, body: { error: 'The check above Send didn’t go through. Wait for its tick and send again, or sign in to send without it.' } };
  if (checked === 'unknown') console.error('Concerns: a visitor’s check couldn’t be looked at. The form goes to staff, and blurs nothing.');
  try {
    const { data, error } = await send(formArgs(form, address, checked === 'yes'));
    if (!error) return { status: 200, body: { blurred: Boolean((data as { blurred?: unknown } | null)?.blurred) } };
    if (error.code === 'P0001') return { status: 400, body: { error: error.message } };
    console.error('Concerns: a form wasn’t saved.', error.code ?? '');
  } catch { console.error('Concerns: the database couldn’t be reached.'); }
  return later;
}
