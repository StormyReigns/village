'use client';

import { useState } from 'react';

/** "DekuNutDealer is typing…", just above the reply box (Build 35). It opens and closes smoothly, and the list above keeps
 *  its newest message in view as it does. Not announced: a screen reader hears the messages themselves. */
export function TypingLine({ line }: { line: string }) {
  // What it said stays while it closes.
  const [said, setSaid] = useState(line);
  if (line && line !== said) setSaid(line);
  return (
    <div data-typing={line ? '' : undefined} aria-hidden={line ? undefined : true} className="typing-line">
      <div className="min-h-0 min-w-0 overflow-hidden">
        <p className="flex items-center gap-1.5 px-4 pt-1.5 text-xs leading-4 text-muted">
          <span className="typing-dots" aria-hidden="true"><i /><i /><i /></span><span className="truncate">{line || said}</span>
        </p>
      </div>
    </div>
  );
}
