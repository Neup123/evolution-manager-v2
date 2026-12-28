import type { QuickReply } from "./QuickReplies";

const storageKey=()=> "campaign.quickReplies.v1:"+ (localStorage.getItem("apiUrl")??"");
export function readQuickReplies():QuickReply[]{
  try {
    const raw:unknown=JSON.parse(localStorage.getItem(storageKey())??"[]");
    if(!Array.isArray(raw))return [];
    const result:QuickReply[]=[];
    for(const item of raw){
      if(!item||typeof item.language!=="string"||!item.language||typeof item.text!=="string"||!item.text.trim())continue;
      if(!result.some(x=>x.language===item.language&&x.text===item.text))result.push({language:item.language,text:item.text});
    }
    return result;
  }catch{return [];}
}
export function writeQuickReplies(items:QuickReply[]):boolean{
  try{localStorage.setItem(storageKey(),JSON.stringify(items));return true;}catch{return false;}
}
