// A picture over the whole screen (src/components/app/Pictures.tsx): how big it sits, and where a pinch, a drag or a double
// tap takes it. A view's scale is 1 when the picture is at rest, whole on the screen.

export interface Size { w: number; h: number }
export interface View { scale: number; x: number; y: number }

/** The closest it goes, and where a double tap takes it. */
export const MAX_ZOOM = 5, TAP_ZOOM = 2.5;

/** As big as the screen has room for, with a little air around it, and never past its own pixels. */
export function fitted(screen: Size, pic: Size, air = 16): Size {
  const k = Math.min(1, (screen.w - air * 2) / pic.w, (screen.h - air * 2) / pic.h);
  return { w: pic.w * k, h: pic.h * k };
}

/** Never smaller than whole or closer than MAX_ZOOM; in the middle where there's room to spare, and never dragged past its own edge. */
export function hold(v: View, screen: Size, fit: Size): View {
  const scale = Math.min(MAX_ZOOM, Math.max(1, v.scale));
  const along = (at: number, room: number, long: number) => (long <= room ? (room - long) / 2 : Math.min(0, Math.max(room - long, at)));
  return { scale, x: along(v.x, screen.w, fit.w * scale), y: along(v.y, screen.h, fit.h * scale) };
}

/** Whole, in the middle. */
export const atRest = (screen: Size, fit: Size) => hold({ scale: 1, x: 0, y: 0 }, screen, fit);

/** Closer or further by `by`, with the spot under the fingers staying under them. */
export function zoomBy(v: View, by: number, at: { x: number; y: number }, screen: Size, fit: Size): View {
  const scale = Math.min(MAX_ZOOM, Math.max(1, v.scale * by)), k = scale / v.scale;
  return hold({ scale, x: at.x - (at.x - v.x) * k, y: at.y - (at.y - v.y) * k }, screen, fit);
}
