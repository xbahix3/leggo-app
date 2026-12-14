import a from '../../content/dict/core-a.txt?raw';
import b from '../../content/dict/core-b.txt?raw';
import c from '../../content/dict/core-c.txt?raw';
import { parseDictionary, type Dictionary } from './dictionary';

let cached: Dictionary | undefined;

/** The bundled starter dictionary (written for Leggo; see Settings → Sources and licences). */
export function getDictionary(): Dictionary {
  cached ??= parseDictionary([a, b, c]);
  return cached;
}
