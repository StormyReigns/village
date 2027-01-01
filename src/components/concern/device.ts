const DEVICE = 'village:device';
/** A made-up number for this device, for the limit on forms from people who aren't signed in. */
export function device(): string {
  try {
    const had = localStorage.getItem(DEVICE);
    if (had) return had;
    const made = crypto.randomUUID();
    localStorage.setItem(DEVICE, made);
    return made;
  } catch { return crypto.randomUUID(); }
}
