// Moves one element with a paused animation whose one picture is replaced (Web Animations), never by writing to its style or
// through React (docs/home-button.md, "Why it was choppy"). For whatever follows a finger: the Home button (stick.ts) and a
// picture being pinched (Pictures.tsx).

/** `null` lets go of it: it's back where the stylesheet has it, sharp and without a layer of its own. */
export function mover(el: Element) {
  let run: Animation | null = null, was = '';
  return (look: { transform?: string; opacity?: string } | null) => {
    const now = look ? `${look.transform}|${look.opacity}` : '';
    if (now === was) return;
    was = now;
    if (!look) { run?.cancel(); run = null; return; }
    if (!run) {
      run = new Animation(new KeyframeEffect(el, [look, look], { duration: 1, fill: 'both' }), document.timeline);
      run.pause();
      run.currentTime = 0;
      return;
    }
    (run.effect as KeyframeEffect).setKeyframes([look, look]);
  };
}
export type Mover = ReturnType<typeof mover>;
