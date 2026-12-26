'use client';

import { useLayoutEffect, useRef } from 'react';

/**
 * Marks the element it sits in with `data-away` while its screen is hidden. Next keeps the last few screens in the page
 * after you leave them (display: none), and a few rules in globals.css ask what's on show now ("is a chat open?", "is
 * there a top bar?"), so they skip anything marked. React tidies up a screen's layout effects as it hides it and runs them
 * again as it shows it, in the same step, so the mark is never late.
 *
 * Those rules used to read `[style*="display: none"]` instead (2026-12-26). The browser then had to check the whole page
 * again each time anything on it had its style written, a finger's every move included: 10 to 15 ms on a phone, most of a
 * frame. Never put `[style` in a rule with `:has()` (rules.test.ts checks).
 */
export function AwayMark() {
  const here = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const el = here.current?.parentElement;
    el?.removeAttribute('data-away');
    return () => el?.setAttribute('data-away', '');
  }, []);
  return <span ref={here} hidden />;
}
