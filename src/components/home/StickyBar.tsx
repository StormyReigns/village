'use client';

import { useEffect, useRef, useState } from 'react';

/** The front page's top line, held at the top of the screen as the page scrolls (Build 29). See-through while it's over
 *  the banner it belongs to; once the page moves under it, a panel (`.home-bar` in globals.css). */
export function StickyBar({ children }: { children: React.ReactNode }) {
  const mark = useRef<HTMLDivElement>(null);
  const [stuck, setStuck] = useState(false);
  useEffect(() => {
    const watch = new IntersectionObserver(([e]) => setStuck(!e.isIntersecting && e.boundingClientRect.top < 0));
    watch.observe(mark.current!);
    return () => watch.disconnect();
  }, []);
  return (
    <>
      {/* Goes off the top as soon as the page moves. */}
      <div ref={mark} aria-hidden="true" className="-mb-1 h-1" />
      <div data-stuck={stuck ? '' : undefined} className="home-bar sticky top-0">
        <div className="mx-auto flex h-[58px] w-full max-w-6xl items-center px-4 sm:px-6">{children}</div>
      </div>
    </>
  );
}
