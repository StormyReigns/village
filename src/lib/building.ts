/** Whether this is `next build` drawing pages, not the site answering someone. */
export const building = () => process.env.NEXT_PHASE === 'phase-production-build';
