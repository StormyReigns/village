/** The games the kept list still shows as being built that the database has launched since. */
export function launchedSince(kept: { id: string; status: string }[], now: { id: string; status: string }[]): string[] {
  const building = new Set(kept.filter((g) => g.status === 'building').map((g) => g.id));
  return now.filter((g) => building.has(g.id) && g.status !== 'draft' && g.status !== 'archived').map((g) => g.id);
}
