import type { Instrumentation } from 'next';

/** Any error Next catches on the server: a page, a route, an action (docs/errors.md). "Not found" and being sent elsewhere aren't errors. */
export const onRequestError: Instrumentation.onRequestError = async (error, request) => {
  // A build's own errors stop the build, which says so itself.
  if (process.env.NEXT_PHASE === 'phase-production-build') return;
  const [{ oopsOf }, { tellOfOops }] = await Promise.all([import('@/lib/oops'), import('@/lib/oops-server')]);
  await tellOfOops(oopsOf(error, request.path, ''), false);
};
