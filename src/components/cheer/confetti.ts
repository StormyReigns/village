// The burst itself (Build 42): loaded only when there's a win to cheer. Little houses and squares, out of the item and gone
// in under a second. Our own few lines on a canvas, no library.

export const BURST_MS = 850;
const COLORS = ['#FFC53D', '#ff2bd6', '#8b3dff', '#35c46a', '#2f8cff'], BITS = 30, W = 280, H = 240;

/** From the middle of `el`, over the page, touching nothing. */
export function burst(el: Element): Promise<void> {
  const r = el.getBoundingClientRect(), c = document.createElement('canvas'), dpr = Math.min(3, devicePixelRatio || 1), g = c.getContext('2d');
  if (!g) return Promise.resolve();
  c.width = W * dpr; c.height = H * dpr;
  c.dataset.confetti = '';
  c.setAttribute('aria-hidden', 'true');
  c.style.cssText = `position:fixed;left:${r.x + r.width / 2 - W / 2}px;top:${r.y + r.height / 2 - H * 0.55}px;width:${W}px;height:${H}px;pointer-events:none;z-index:var(--z-toast)`;
  document.body.append(c);
  const bits = Array.from({ length: BITS }, (_, i) => {
    // Up and out, a fan with a little chance in it.
    const a = -Math.PI * (0.08 + 0.84 * ((i + Math.random()) / BITS)), v = 150 + Math.random() * 170;
    return { x: Math.cos(a) * v, y: Math.sin(a) * v, turn: Math.random() * 6, spin: (Math.random() - 0.5) * 14, size: 5 + Math.random() * 4, color: COLORS[i % COLORS.length], house: i % 3 === 0 };
  });
  return new Promise((done) => {
    const from = performance.now();
    const draw = (now: number) => {
      const ms = Math.max(0, now - from), t = ms / 1000;
      if (ms >= BURST_MS || !c.isConnected) { c.remove(); done(); return; }
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.clearRect(0, 0, W, H);
      g.globalAlpha = Math.min(1, (BURST_MS - ms) / 250);
      // Slowed by the air, then falling.
      const out = (1 - Math.exp(-4.5 * t)) / 2.6;
      for (const b of bits) {
        const s = b.size;
        g.setTransform(dpr, 0, 0, dpr, (W / 2 + b.x * out) * dpr, (H * 0.55 + b.y * out + 190 * t * t) * dpr);
        g.rotate(b.turn + b.spin * t);
        g.fillStyle = b.color;
        g.beginPath();
        if (b.house) { g.moveTo(0, -s); g.lineTo(s, 0); g.lineTo(s * 0.7, 0); g.lineTo(s * 0.7, s); g.lineTo(-s * 0.7, s); g.lineTo(-s * 0.7, 0); g.lineTo(-s, 0); } else g.rect(-s / 2, -s / 3, s, s / 1.5);
        g.fill();
      }
      requestAnimationFrame(draw);
    };
    requestAnimationFrame(draw);
  });
}
