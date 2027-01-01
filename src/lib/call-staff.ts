import { isSerious } from './reports.ts';

/** After a report went in: a serious one is told to the people who run the village at once (docs/staff.md). Goes on if the page is left. */
export function callStaff(reason: string): void {
  if (isSerious(reason)) fetch('/api/serious', { method: 'POST', keepalive: true }).catch(() => {});
}
