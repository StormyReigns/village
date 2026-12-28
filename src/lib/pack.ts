import { brotliCompressSync, brotliDecompressSync, constants } from 'node:zlib';

// Something big, squeezed small to be kept in Vercel's shared cache (docs/database-use.md): the free plan counts what's
// read and written there in pieces of 8 KB, and a whole game is about 750 KB as it is, and about a fifth of that packed.
// Only for what JSON can hold: a key set to undefined comes back as no key at all.

/** Quality 7: nearly as small as it gets, in a few hundredths of a second. */
const HOW = { params: { [constants.BROTLI_PARAM_QUALITY]: 7, [constants.BROTLI_PARAM_MODE]: constants.BROTLI_MODE_TEXT } };

export const pack = (value: unknown): Uint8Array<ArrayBuffer> => new Uint8Array(brotliCompressSync(JSON.stringify(value), HOW));

export const unpack = <T>(packed: Uint8Array): T => JSON.parse(brotliDecompressSync(packed).toString('utf8')) as T;

/**
 * Unpacks by name, and hands back what it opened last time while the packed copy is still the same one: opening a whole
 * game takes about a hundredth of a second, and every request would do it again.
 */
export function opener<T>(): (name: string, packed: Uint8Array) => T {
  const last = new Map<string, { packed: Uint8Array; value: T }>();
  return (name, packed) => {
    const had = last.get(name);
    if (had && Buffer.compare(had.packed, packed) === 0) return had.value;
    const value = unpack<T>(packed);
    last.set(name, { packed, value });
    return value;
  };
}
