import { z } from "zod";
import type { MistakesGeneratorSettings } from "@/types/evolution.types";

export const mistakesFields = {
  mistakesEnabled: z.boolean(),
  mistakesMinLetters: z.coerce.number().int().min(0).max(1000),
  mistakesMaxLetters: z.coerce.number().int().min(0).max(1000),
  mistakesProbability: z.coerce.number().int().min(0).max(100),
};
type Values = {
  mistakesEnabled: boolean;
  mistakesMinLetters: number;
  mistakesMaxLetters: number;
  mistakesProbability: number;
};
export const mistakesBounds = (v: Values) => v.mistakesMinLetters <= v.mistakesMaxLetters;
export const mistakesBoundsError = { path: ["mistakesMaxLetters"], message: "Maximum must be at least minimum" };
export function readMistakesFields(value?: MistakesGeneratorSettings | null): Values {
  return {
    mistakesEnabled: value?.enabled ?? false,
    mistakesMinLetters: value?.minLetters ?? 1,
    mistakesMaxLetters: value?.maxLetters ?? 2,
    mistakesProbability: value?.probability ?? 0,
  };
}
export function mistakesFieldsChanged(value: Values, previous?: MistakesGeneratorSettings | null): boolean {
  const initial = readMistakesFields(previous);
  return (Object.keys(mistakesFields) as (keyof Values)[]).some(field => value[field] !== initial[field]);
}
export function serializeMistakesFields(value: Values, previous?: MistakesGeneratorSettings | null): MistakesGeneratorSettings {
  return {
    ...previous,
    enabled: value.mistakesEnabled,
    minLetters: value.mistakesMinLetters,
    maxLetters: value.mistakesMaxLetters,
    probability: value.mistakesProbability,
  };
}
