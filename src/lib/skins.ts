// Skins (docs/skins.md): how a game's app is drawn, picked by each player for each game on their device. The
// clean look is the default; a skin's styles live in globals.css under [data-skin="..."]. Pure, so the server and
// tests can use it.

export type Skin = 'clean' | 'pixel';

export const SKINS: { id: Skin; label: string; hint: string }[] = [
  { id: 'clean', label: 'Clean', hint: 'The standard look' },
  { id: 'pixel', label: 'Pixel', hint: 'Framed windows, pixel pieces and headings, for pixel-art games' },
];

const IDS = SKINS.map((s) => s.id) as string[];

export const isSkin = (v: unknown): v is Skin => typeof v === 'string' && IDS.includes(v);

/** Where this device keeps its pick for a game. */
export const skinKey = (gameId: string) => `village:${gameId}:skin`;

/**
 * The tiny script that puts this device's pick on a game's screens while the page is still arriving, so the
 * clean look never flashes first. It runs as the first thing inside the element it marks. Only for game
 * addresses we make (letters, digits, dashes), so nothing typed into an address can reach the script.
 */
export function skinScript(gameId: string): string | null {
  if (!/^[a-z0-9-]{1,64}$/.test(gameId)) return null;
  return `(function(){try{var v=JSON.parse(localStorage.getItem(${JSON.stringify(skinKey(gameId))})||'null');`
    // Above 0: any skin but the clean one, which the page already has.
    + `if(${JSON.stringify(IDS)}.indexOf(v)>0)document.currentScript.parentNode.setAttribute('data-skin',v)}catch(e){}})()`;
}
