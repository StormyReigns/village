/** Back to the top of the page: a glide, or at once for someone who turned motion down. */
export function toPageTop() {
  window.scrollTo({ top: 0, behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
}
