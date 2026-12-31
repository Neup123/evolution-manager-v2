export type ReplyFilters={campaign:string;sender:string;language:string;waiting:boolean;unread:boolean;repliedOnly:boolean};
export const emptyReplyFilters:ReplyFilters={campaign:"",sender:"",language:"",waiting:false,unread:false,repliedOnly:false};
const defaultReplyFilters:ReplyFilters={...emptyReplyFilters,repliedOnly:true};
const storageKey=()=> "campaign.replyFilters.v1:"+(localStorage.getItem("apiUrl")??"");
export function readReplyFilters():ReplyFilters{
  try{
    const raw:unknown=JSON.parse(localStorage.getItem(storageKey())??"null");
    if(!raw||typeof raw!=="object"||Array.isArray(raw))return {...defaultReplyFilters};
    const value=raw as Record<string,unknown>;
    return {campaign:typeof value.campaign==="string"?value.campaign:"",sender:typeof value.sender==="string"?value.sender:"",language:typeof value.language==="string"?value.language:"",waiting:value.waiting===true,unread:value.unread===true,repliedOnly:typeof value.repliedOnly==="boolean"?value.repliedOnly:true};
  }catch{return {...defaultReplyFilters};}
}
export function writeReplyFilters(filters:ReplyFilters):boolean{
  try{localStorage.setItem(storageKey(),JSON.stringify(filters));return true;}catch{return false;}
}
