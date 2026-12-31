import { useQuery } from "@tanstack/react-query";
import { discoverVariableFields, type CustomVariableNamePolicy } from "@/lib/queries/campaigns";

export type VariableLocale = "en" | "he" | "el";
export type VariableKey = string;
export function variableLocale(language:string):VariableLocale { const code=language.toLowerCase().split("-")[0]; return code==="he"||code==="el"?code:"en"; }
export function variableText(language:string,en:string,he:string,el:string) { const code=variableLocale(language); return code==="he"?he:code==="el"?el:en; }

/** Only the API declares reserved business names. Without catalog access, keep custom inputs usable
 * with the same basic syntax and object-safety guard; server validation remains authoritative. */
export function customVariableNameAllowed(name:string,policy?:CustomVariableNamePolicy) {
  const pattern=policy?new RegExp(policy.pattern):/^[\w.-]+$/;
  const reserved=new Set((policy?.reservedParts??["__proto__","prototype","constructor"]).map(part=>part.toLowerCase()));
  return pattern.test(name)&&name.split(".").every(part=>!!part&&!reserved.has(part.toLowerCase()));
}

/** Display, grouping and default eligibility are provided by the API catalog. */
export function useVariableCatalog() {
  const query=useQuery({queryKey:["campaign-variable-fields"],queryFn:discoverVariableFields,retry:false});
  const fields=query.data?.fields??[];
  const recipientVariables=fields.filter(field=>field.group==="recipient").map(field=>field.name);
  const advancedVariables=fields.filter(field=>field.group==="advanced").map(field=>field.name);
  const variableLabel=(key:string,language:string)=>fields.find(field=>field.name===key)?.label[variableLocale(language)]??"";
  const variableExample=(key:string,language:string)=>{
    const example=fields.find(field=>field.name===key)?.example[variableLocale(language)]??"";
    // Native select options cannot contain a <bdi> element. Isolate the display-only
    // phone example in RTL; the catalog key and stored/inserted phone stay unchanged.
    return key==="recipient.phone"&&variableLocale(language)==="he"&&/^\+[0-9]+$/.test(example)?"\u2066"+example+"\u2069":example;
  };
  const customNameAllowed=(key:string)=>!fields.some(field=>field.name===key)&&customVariableNameAllowed(key,query.data?.customNamePolicy);
  const variableDefaultAllowed=(key:string)=>{
    const field=fields.find(item=>item.name===key);
    return field ? field.defaultAllowed??field.contextOnly!==true : customNameAllowed(key);
  };
  // Draft previews cannot pretend an authoritative server value is a user default.
  const previewVariable=(key:string,defaults:Readonly<Record<string,string>>,language:string)=>{
    const value=Object.prototype.hasOwnProperty.call(defaults,key)?defaults[key]:"";
    if(query.isSuccess&&variableDefaultAllowed(key)&&value?.trim())return value;
    const label=variableLabel(key,language);
    return "["+(label||(query.isSuccess&&customNameAllowed(key)?key:variableText(language,"Variable value","ערך משתנה","Τιμή μεταβλητής")))+"]";
  };
  return {query,recipientVariables,advancedVariables,variableLabel,variableExample,customNameAllowed,variableDefaultAllowed,previewVariable};
}
