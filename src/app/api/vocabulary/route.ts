import { handler, json, parse, queryObject, readJson } from "@/lib/api";
import { listVocabulary, saveWord } from "@/lib/services/vocabulary";
import { saveWordBody, vocabularyQuery } from "@/lib/validation";

export const GET = handler(async (request: Request) => {
  const { status } = parse(vocabularyQuery, queryObject(request));
  return json({ words: await listVocabulary(status) });
});

export const POST = handler(async (request: Request) => {
  const body = parse(saveWordBody, await readJson(request));
  const { card, created } = await saveWord(body);
  return json({ word: card, created }, created ? 201 : 200);
});
