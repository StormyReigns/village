'use client';

import { useEffect, useState } from 'react';
import { EyeOff } from 'lucide-react';

/** Has the site's server put a message's pictures where they belong now (src/lib/put-away.ts). Goes on if the page is left. */
export function settlePictures(message: number): void {
  fetch('/api/put-away', { method: 'POST', keepalive: true, headers: { 'content-type': 'application/json' }, body: JSON.stringify({ message }) }).catch(() => {});
}

/** A waiting message's pictures, for whoever decides: covered until a tap, and opened from the private place for a minute. */
export function WaitingPictures({ message, count }: { message: number; count: number }) {
  const [urls, setUrls] = useState<string[] | null>(null), [busy, setBusy] = useState(false), [failed, setFailed] = useState(false);
  // Looked at again here too, in case whoever reported it was gone too soon.
  useEffect(() => { if (count) settlePictures(message); }, [message, count]);
  if (!count) return null;
  const see = async () => {
    if (busy) return;
    setBusy(true);
    setFailed(false);
    const said = await fetch('/api/put-away', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ message, see: true }) })
      .then((r) => r.json() as Promise<{ pictures?: string[] }>).catch(() => null);
    setBusy(false);
    if (said?.pictures?.length) setUrls(said.pictures); else setFailed(true);
  };
  if (urls) {
    return (
      <div data-waiting-pictures className="mt-1 flex flex-wrap gap-2">
        {urls.map((u, i) => (
          // eslint-disable-next-line @next/next/no-img-element -- a picture from our own storage, any size
          <a key={u} href={u} target="_blank" rel="noopener noreferrer"><img src={u} alt={`Picture ${i + 1} of the message`} className="max-h-60 max-w-full rounded-xl object-contain ring-1 ring-line" /></a>
        ))}
      </div>
    );
  }
  return (
    <div data-waiting-pictures className="mt-1 flex flex-wrap items-center gap-2 text-sm">
      <button type="button" onClick={see} disabled={busy} className="tap inline-flex h-9 items-center gap-1.5 rounded-full bg-card px-3.5 font-bold text-ink ring-1 ring-line hover:ring-ink disabled:opacity-50">
        <EyeOff size={15} aria-hidden="true" /> {busy ? 'Opening…' : count === 1 ? 'See its picture' : `See its ${count} pictures`}
      </button>
      {failed && <span role="status" className="text-xs text-berry">Couldn’t open {count === 1 ? 'it' : 'them'}. Try again.</span>}
    </div>
  );
}
