'use client';

import { useEffect, type RefObject } from 'react';
import { openAt } from './useReading';

// "Reply…" on a page that isn't the chat (the home's cards, docs/home.md, "Reply from the card"): one tap opens the chat at
// its newest message with its box ready to type in. An iPhone only brings the keyboard up for a box focused in the tap
// itself, and the chat's own box isn't on the page yet, so the tap focuses a stand-in nobody sees, and the chat's box takes
// over from it: the keyboard, once up, stays up.

/** How long the chat has to show up; after that the keyboard is let go. */
const WAIT_MS = 8000;

let wanted: string | null = null, stand: HTMLInputElement | null = null, timer: ReturnType<typeof setTimeout> | undefined;

function letGo() {
  clearTimeout(timer);
  wanted = null;
  stand?.remove();
  stand = null;
}

/** Called in the tap that goes to this chat (chatId). `signedOut`: it has no box to type in, only the way to sign in. */
export function replyNow(chat: string, signedOut: boolean) {
  letGo();
  openAt(chat, 'newest');
  if (signedOut) return;
  wanted = chat;
  stand = document.createElement('input');
  stand.setAttribute('aria-label', 'Reply');
  stand.dataset.replyStand = '';
  // 16px, or Safari zooms in on it.
  stand.style.cssText = 'position:fixed;top:0;left:0;width:1px;height:1px;padding:0;border:0;opacity:0;font-size:16px;pointer-events:none';
  document.body.append(stand);
  stand.focus({ preventScroll: true });
  timer = setTimeout(letGo, WAIT_MS);
}

/** In a chat's own box: takes the keyboard over, once the box can be typed in (`me` is known). `chats`: its chat's names,
 *  one a line. */
export function useReplyNow(box: RefObject<HTMLTextAreaElement | null>, chats: string | undefined, me: object | null | undefined) {
  useEffect(() => {
    if (me === undefined || !wanted || !chats?.split('\n').includes(wanted)) return;
    // Before the stand-in goes, so the keyboard never has nothing to type into.
    if (me) box.current?.focus({ preventScroll: true });
    letGo();
  }, [box, chats, me]);
}
