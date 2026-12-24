/** The chat bubble's shape: the header's (ChatBubble) and the small one on entries and Blocks (app/Talk.tsx). Its colors and
 *  which of the two outlines shows come from `.chat-bubble` and `.talk-icon` in globals.css and skins/fantasy.css. The
 *  tail points down and left, at the "e" the header's comes out of. */
export function BubbleArt({ width = 28 }: { width?: number }) {
  return (
    <svg viewBox="0 0 28 24" width={width} height={(width * 24) / 28} aria-hidden="true">
      <path className="bubble-round" d="M10 1h9a8 8 0 0 1 0 16h-7.5C9 19.8 5.8 21.9 1.5 22.6 3.9 19.9 4.6 17.4 4.4 14.6A8 8 0 0 1 10 1Z" />
      <path className="bubble-pixel" shapeRendering="crispEdges" d="M8 0h14v2h4v2h2v10h-2v2h-4v2H12v2H8v2H4v2H0v-2h2v-4h2v-4H2V4h2V2h4Z" />
      <g className="bubble-dots"><circle cx="10.6" cy="9" r="1.6" /><circle cx="15.2" cy="9" r="1.6" /><circle cx="19.8" cy="9" r="1.6" /></g>
    </svg>
  );
}
