/**
 * The three states players see for a Draft (CLAUDE.md, "Workshop simplicity"): the database keeps more steps
 * (checking, open, approved, preview, stable, declined, removed, withdrawn), but a player only needs to know whether it's
 * waiting, in the app, or not going in.
 */
export const DRAFT_STATE: Record<string, string> = {
  checking: 'Waiting for votes', open: 'Waiting for votes', approved: 'Waiting for votes',
  preview: 'In the app', stable: 'In the app',
  declined: 'Not added', removed: 'Not added', withdrawn: 'Not added',
};

/** A Draft's state in players' words; an unknown status reads as waiting. */
export const draftState = (status: string) => DRAFT_STATE[status] ?? 'Waiting for votes';
