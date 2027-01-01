'use client';

import { landOn, mainContent } from '@/lib/focus';

/**
 * "Skip to content": the first thing Tab reaches on every page, and seen only then. It goes past the header and the Pages to
 * the page's `<main>`. Drawn once, in the root layout, so a new page only needs a `<main>` (docs/app-design.md, "With a keyboard").
 */
export function SkipLink() {
  return (
    <a href="#main" className="skip-link" onClick={(e) => {
      e.preventDefault();
      const main = mainContent();
      if (!main) return;
      landOn(main);
      // Its top just under the header, wherever the page was.
      main.scrollIntoView({ block: 'start', behavior: 'instant' });
    }}>
      Skip to content
    </a>
  );
}
