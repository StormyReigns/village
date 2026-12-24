/**
 * Whether something is being pressed, known from the page's HTML on: a press begun before the app has taken the page over
 * isn't told to React, so what must hold still under it (ChatPath) couldn't know. Undefined where the script never ran (a
 * page reached inside the app), where the component's own handler does it.
 */
declare global { interface Window { __pressed?: boolean } }

/** Runs in the forum shell's HTML. Let go only after the click that a lift makes. */
export const PRESSED_JS = `(function(){var w=window,off=function(){setTimeout(function(){w.__pressed=false},0)};w.__pressed=false;`
  + `w.addEventListener('pointerdown',function(){w.__pressed=true},true);`
  + `w.addEventListener('pointerup',off,true);w.addEventListener('pointercancel',off,true)})()`;

export const pressed = () => (typeof window === 'undefined' ? undefined : window.__pressed);
