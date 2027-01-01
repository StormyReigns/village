import { cutDiff, wordDiff } from '@/lib/ghost';

/** Words kept, struck (old) and highlighted (new). `cut`: only the words around what changed (a chat). */
export function Diff({ before, after, cut = false }: { before?: string; after?: string; cut?: boolean }) {
  const pieces = cut ? cutDiff(wordDiff(before, after)) : wordDiff(before, after);
  const words = (t: string) => t.split(' ').map((w, i) => (w === '\n' ? <br key={i} /> : <span key={i}>{i > 0 && ' '}{w}</span>));
  return (
    <>
      {pieces.map((p, i) => {
        const gap = i > 0 ? ' ' : '';
        if (p.op === 'same') return <span key={i}>{gap}{words(p.text)}</span>;
        if (p.op === 'del') return <span key={i}>{gap}<del className="ghost-del"><span className="sr-only">was </span>{words(p.text)}</del></span>;
        return <span key={i}>{gap}<ins className="ghost-ins"><span className="sr-only">now </span>{words(p.text)}</ins></span>;
      })}
    </>
  );
}
