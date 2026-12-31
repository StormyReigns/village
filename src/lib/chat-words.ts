import { plainRefs, type Ref } from './refs.ts';
import { clip } from '../data/pages/links.ts';

/** What someone said, as one plain line for a link's preview: no codes, no pictures, no addresses, and nothing they covered. */
export function chatWords(body: string, name: (r: Ref) => string | null, max = 200): string {
  const words = plainRefs(body, (r) => name(r) ?? 'something')
    .replace(/\|\|[\s\S]+?\|\|/g, '…')
    .replace(/https?:\/\/\S+/g, '')
    .replace(/[*_~`]{2,}|^\s*[>#-]\s+/gm, '')
    .replace(/\s+/g, ' ').trim();
  return clip(words, max);
}
