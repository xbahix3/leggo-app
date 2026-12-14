import { ilGattoDiSofia } from "./books/il-gatto-di-sofia";
import { ilViaggioDiKarim } from "./books/il-viaggio-di-karim";
import { dictionary } from "./dictionary";
import type { BookContent, DictEntry } from "./types";

export const books: BookContent[] = [ilGattoDiSofia, ilViaggioDiKarim];
export { dictionary };
export type { BookContent, DictEntry };
