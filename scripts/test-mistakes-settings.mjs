import assert from "node:assert/strict";
import { test } from "node:test";
import { z } from "zod";
import { mistakesFields, mistakesBounds, mistakesBoundsError, readMistakesFields, serializeMistakesFields } from "../src/lib/mistakes-settings.ts";
const schema = z.object(mistakesFields).refine(mistakesBounds, mistakesBoundsError);
test("missing settings are disabled with zero chance", () => {
  assert.deepEqual(serializeMistakesFields(schema.parse(readMistakesFields(null))), { enabled: false, minLetters: 1, maxLetters: 2, probability: 0 });
});
test("existing settings survive a read-edit-save round trip", () => {
  const existing = { enabled: true, minLetters: 2, maxLetters: 3, probability: 35 };
  assert.deepEqual(serializeMistakesFields(schema.parse(readMistakesFields(existing))), existing);
});
test("invalid bounds and probabilities are rejected", () => {
  const base = readMistakesFields();
  for (const changes of [{ mistakesMinLetters: 3, mistakesMaxLetters: 2 }, { mistakesProbability: 101 }, { mistakesProbability: -1 }, { mistakesMinLetters: 1001 }]) assert.equal(schema.safeParse({ ...base, ...changes }).success, false);
});
