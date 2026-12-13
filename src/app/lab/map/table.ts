// The sample page's "map on a table" photo (public/lab/table-map.jpg, made by scripts/build-lab-table-map.ts): its
// size, and where the map's own corners are in it (top left, top right, bottom right, bottom left, in percent).
// The page puts the sample's pins there, and the smoke test drags the Straighten handles onto these corners.

export const TABLE_SIZE = { w: 1600, h: 1200 };
export const TABLE_CORNERS = [{ x: 27.5, y: 21 }, { x: 73, y: 19.5 }, { x: 94, y: 87 }, { x: 6.5, y: 90 }] as const;
