import { useQuery } from "@tanstack/react-query";
import { discoverVariableFields } from "@/lib/queries/campaigns";

export type VariableLocale = "en" | "he" | "el";
export type VariableKey = string;
export function variableLocale(language:string):VariableLocale { const code=language.toLowerCase().split("-")[0]; return code==="he"||code==="el"?code:"en"; }
export function variableText(language:string,en:string,he:string,el:string) { const code=variableLocale(language); return code==="he"?he:code==="el"?el:en; }

/** Display and grouping are provided by the API catalog, with no local field list. */
export function useVariableCatalog() {
  const query=useQuery({queryKey:["campaign-variable-fields"],queryFn:discoverVariableFields,retry:false});
  const fields=query.data??[];
  const recipientVariables=fields.filter(field=>field.group==="recipient").map(field=>field.name);
  const advancedVariables=fields.filter(field=>field.group==="advanced").map(field=>field.name);
  const variableLabel=(key:string,language:string)=>fields.find(field=>field.name===key)?.label[variableLocale(language)]??"";
  const variableExample=(key:string,language:string)=>fields.find(field=>field.name===key)?.example[variableLocale(language)]??"";
  return {query,recipientVariables,advancedVariables,variableLabel,variableExample};
}
