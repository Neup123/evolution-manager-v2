export type VariableLocale = "en" | "he" | "el";
export function variableLocale(language:string):VariableLocale { const code=language.toLowerCase().split("-")[0]; return code==="he"||code==="el"?code:"en"; }
export const variableCopy = {
  "contact.pushName": { en:"WhatsApp name", he:"שם בוואטסאפ", el:"Όνομα WhatsApp", example:"David Cohen" },
  "recipient.firstName": { en:"First name", he:"שם פרטי", el:"Μικρό όνομα", example:"David" },
  "recipient.phone": { en:"Phone", he:"טלפון", el:"Τηλέφωνο", example:"+306900000000" },
  "chat.name": { en:"Saved chat name", he:"שם שיחה שמור", el:"Αποθηκευμένο όνομα συνομιλίας", example:"David" },
  "contact.username": { en:"WhatsApp username", he:"שם משתמש בוואטסאפ", el:"Όνομα χρήστη WhatsApp", example:"david" },
  "recipient.lastWroteToUs": { en:"Last wrote to us", he:"כתב לנו לאחרונה", el:"Τελευταίο μήνυμα προς εμάς", example:"1 Jan 2027" },
} as const;
export type VariableKey = keyof typeof variableCopy;
export const recipientVariables:VariableKey[]=["contact.pushName","recipient.firstName","recipient.phone"];
export const advancedVariables:VariableKey[]=["chat.name","contact.username","recipient.lastWroteToUs"];
export function variableLabel(key:VariableKey,language:string) { const item=variableCopy[key]; return item[variableLocale(language)]; }
export function variableExample(key:VariableKey,language="en") { const locale=variableLocale(language); if(locale==="en")return variableCopy[key].example; const examples:Record<VariableKey,{he:string;el:string}>={"contact.pushName":{he:"דוד כהן",el:"Δαβίδ Κοέν"},"recipient.firstName":{he:"דוד",el:"Δαβίδ"},"recipient.phone":{he:"+306900000000",el:"+306900000000"},"chat.name":{he:"דוד",el:"Δαβίδ"},"contact.username":{he:"david",el:"david"},"recipient.lastWroteToUs":{he:"1 בינו׳ 2027",el:"1 Ιαν 2027"}};return examples[key][locale]; }
export function variableText(language:string,en:string,he:string,el:string) { const code=variableLocale(language); return code==="he"?he:code==="el"?el:en; }
