// Campaign media is an immutable server descriptor, not a URL, provider key,
// local path or per-recipient payload. Legacy templates without type are text.
export type CampaignMessageType = "text" | "image" | "video" | "document";
export type CampaignMediaType = Exclude<CampaignMessageType, "text">;
export type CampaignMediaReference = {
  id: string;
  type: CampaignMediaType;
  mimeType: string;
  fileName: string;
  sizeBytes: number;
  sha256: string;
};
export type CampaignList = {title:string;buttonText:string;sections:{title:string;rows:{id:string;title:string;description?:string}[]}[]};
export function isCampaignListShape(value:unknown):value is CampaignList {
  if(!value||typeof value!=="object"||Array.isArray(value))return false;
  const list=value as CampaignList;
  return typeof list.title==="string"&&typeof list.buttonText==="string"&&Array.isArray(list.sections)&&list.sections.every(section=>
    !!section&&typeof section.title==="string"&&Array.isArray(section.rows)&&section.rows.every(row=>
      !!row&&typeof row.id==="string"&&typeof row.title==="string"&&(row.description===undefined||typeof row.description==="string")));
}
export function validCampaignList(value:CampaignList):boolean {
  if(!value||typeof value.title!=="string"||!value.title.trim()||typeof value.buttonText!=="string"||!value.buttonText.trim()||!Array.isArray(value.sections)||!value.sections.length)return false;
  const ids:string[]=[];
  for(const section of value.sections){
    if(!section||typeof section.title!=="string"||!section.title.trim()||!Array.isArray(section.rows)||!section.rows.length)return false;
    for(const row of section.rows){
      if(!row||typeof row.id!=="string"||!row.id.trim()||typeof row.title!=="string"||!row.title.trim()||(row.description!==undefined&&(typeof row.description!=="string"||!row.description.trim())))return false;
      ids.push(row.id);
    }
  }
  return new Set(ids).size===ids.length;
}
export function sameCampaignList(expected:CampaignList|undefined,actual:unknown):boolean {
  if(expected===undefined)return actual===undefined;
  const value=actual as CampaignList;
  return !!value&&typeof value==="object"&&value.title===expected.title&&value.buttonText===expected.buttonText&&
    Array.isArray(value.sections)&&value.sections.length===expected.sections.length&&expected.sections.every((section,i)=>{
      const saved=value.sections[i];return !!saved&&saved.title===section.title&&Array.isArray(saved.rows)&&saved.rows.length===section.rows.length&&
        section.rows.every((row,j)=>saved.rows[j]?.id===row.id&&saved.rows[j]?.title===row.title&&saved.rows[j]?.description===row.description);
    });
}
export type CampaignMessageTemplate = {
  text: string;
  type?: CampaignMessageType;
  media?: CampaignMediaReference;
  linkPreview?: boolean;
  buttons?: {id: string; label: string}[];
  list?: CampaignList;
};
export type CampaignMediaSelection = {
  type?: CampaignMessageType;
  media?: CampaignMediaReference;
};
type MediaTypePolicy = {maxBytes: number; mimeTypes: string[]; extensions: string[]};
export type CampaignMediaStorageCapacity = {
  maxBytes: number;
  maxAssets: number;
  usedBytes: number;
  assetCount: number;
  newAssetsAvailable: boolean;
};
export type CampaignMediaPolicy = {
  uploadAvailable: boolean;
  dispatchAvailable: boolean;
  types: Record<CampaignMediaType, MediaTypePolicy>;
  /** Absent on the initial media-preparation API; null means the server cannot verify capacity. */
  storageCapacity?: CampaignMediaStorageCapacity | null;
};
export const campaignMediaTypes: CampaignMediaType[] = ["image", "video", "document"];
// Only these inert preview formats are understood by this Manager. The server
// supplies the actual (possibly tighter) acceptance policy; never widen it.
const supported: Record<CampaignMediaType, {mimeTypes: string[]; extensions: string[]; ceiling: number}> = {
  image: {mimeTypes:["image/jpeg","image/png"], extensions:[".jpg",".jpeg",".png"], ceiling:8 * 1024 * 1024},
  video: {mimeTypes:["video/mp4"], extensions:[".mp4"], ceiling:16 * 1024 * 1024},
  document: {mimeTypes:["application/pdf"], extensions:[".pdf"], ceiling:16 * 1024 * 1024},
};
const record=(value:unknown):value is Record<string,unknown>=>!!value&&typeof value==="object"&&!Array.isArray(value);
const own=(value:object,key:string)=>Object.prototype.hasOwnProperty.call(value,key);
const exact=(value:Record<string,unknown>,keys:string[])=>Object.keys(value).length===keys.length&&keys.every(key=>own(value,key));
const mediaType=(value:unknown):value is CampaignMediaType=>campaignMediaTypes.includes(value as CampaignMediaType);
const uuid=(value:unknown):value is string=>typeof value==="string"&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(value);
const positiveSize=(value:unknown):value is number=>typeof value==="number"&&Number.isSafeInteger(value)&&value>0;
const nonnegativeSize=(value:unknown):value is number=>typeof value==="number"&&Number.isSafeInteger(value)&&value>=0;
const supportedList=(value:unknown,allowed:string[]):value is string[]=>Array.isArray(value)&&value.length>0&&
  value.length===new Set(value).size&&value.every(item=>typeof item==="string"&&allowed.includes(item));

// A malformed policy or an older server must never silently admit media as
// plain text. The exact server capability read is required before saving media.
export function readCampaignMediaPolicy(value: unknown): CampaignMediaPolicy | undefined {
  if(!record(value)||(!exact(value,["uploadAvailable","dispatchAvailable","types"])&&
    !exact(value,["uploadAvailable","dispatchAvailable","types","storageCapacity"]))||
    typeof value.uploadAvailable!=="boolean"||typeof value.dispatchAvailable!=="boolean"||
    !record(value.types)||!exact(value.types,campaignMediaTypes))return undefined;
  const types={} as CampaignMediaPolicy["types"];
  for(const kind of campaignMediaTypes){
    const row=value.types[kind];
    const allow=supported[kind];
    if(!record(row)||!exact(row,["maxBytes","mimeTypes","extensions"])||!positiveSize(row.maxBytes)||
      row.maxBytes>allow.ceiling||!supportedList(row.mimeTypes,allow.mimeTypes)||!supportedList(row.extensions,allow.extensions))return undefined;
    types[kind]={maxBytes:row.maxBytes,mimeTypes:[...row.mimeTypes],extensions:[...row.extensions]};
  }
  let storageCapacity:CampaignMediaStorageCapacity|null|undefined;
  if(own(value,"storageCapacity")){
    const capacity=value.storageCapacity;
    if(capacity===null){
      if(value.uploadAvailable)return undefined;
      storageCapacity=null;
    }else{
      if(!record(capacity)||!exact(capacity,["maxBytes","maxAssets","usedBytes","assetCount","newAssetsAvailable"])||
        !positiveSize(capacity.maxBytes)||!positiveSize(capacity.maxAssets)||!nonnegativeSize(capacity.usedBytes)||
        !nonnegativeSize(capacity.assetCount)||typeof capacity.newAssetsAvailable!=="boolean"||
        capacity.newAssetsAvailable!==(capacity.usedBytes<capacity.maxBytes&&capacity.assetCount<capacity.maxAssets))return undefined;
      storageCapacity={maxBytes:capacity.maxBytes,maxAssets:capacity.maxAssets,usedBytes:capacity.usedBytes,
        assetCount:capacity.assetCount,newAssetsAvailable:capacity.newAssetsAvailable};
    }
  }
  return {uploadAvailable:value.uploadAvailable,dispatchAvailable:value.dispatchAvailable,types,
    ...(storageCapacity!==undefined?{storageCapacity}:{})};
}
export function campaignTemplateType(template: unknown): CampaignMessageType | null {
  if(!record(template))return null;
  if(template.type===undefined||template.type==="text")return template.media===undefined?"text":null;
  return mediaType(template.type)?template.type:null;
}
export function campaignMediaFileName(value: unknown): value is string {
  if(typeof value!=="string"||value.length===0||value.length>120||value!==value.trim()||value==="."||value==="..")return false;
  for(let i=0;i<value.length;i++){
    const code=value.charCodeAt(i);
    if(code===47||code===92||code===58||code<=31||code===127||
      (code>=0x202a&&code<=0x202e)||(code>=0x2066&&code<=0x2069))return false;
  }
  return true;
}
const extension=(name:string)=>name.slice(name.lastIndexOf(".")).toLowerCase();
export const expectedCampaignMediaMime=(name:string):string|undefined=>({".jpg":"image/jpeg",".jpeg":"image/jpeg",".png":"image/png",".mp4":"video/mp4",".pdf":"application/pdf"} as Record<string,string>)[extension(name)];
const mimeExtensionMatches=(mime:string,ext:string)=>
  mime==="image/jpeg"?(ext===".jpg"||ext===".jpeg"):
    mime==="image/png"?ext===".png":mime==="video/mp4"?ext===".mp4":mime==="application/pdf"?ext===".pdf":false;
function validateFileMetadata(type:CampaignMediaType,mime:unknown,fileName:unknown,size:unknown,policy?:CampaignMediaPolicy){
  if(!campaignMediaFileName(fileName))return "name" as const;
  const allowable=policy?.types[type]??{maxBytes:supported[type].ceiling,mimeTypes:supported[type].mimeTypes,extensions:supported[type].extensions};
  const ext=extension(fileName);
  if(typeof mime!=="string"||!allowable.mimeTypes.includes(mime)||!allowable.extensions.includes(ext)||!mimeExtensionMatches(mime,ext))return "type" as const;
  if(!positiveSize(size)||size>allowable.maxBytes)return "size" as const;
  return null;
}
export function validateCampaignLocalFile(file: File,type:CampaignMediaType,policy:CampaignMediaPolicy|undefined) {
  if(!policy?.uploadAvailable)return "policy" as const;
  const claimed=file.type===""||file.type==="application/octet-stream"?expectedCampaignMediaMime(file.name):file.type;
  return validateFileMetadata(type,claimed,file.name,file.size,policy);
}
export function readCampaignMediaReference(value:unknown,policy?:CampaignMediaPolicy):CampaignMediaReference|undefined {
  if(!record(value)||!exact(value,["id","type","mimeType","fileName","sizeBytes","sha256"])||!uuid(value.id)||!mediaType(value.type)||
    typeof value.sha256!=="string"||!/^[a-f0-9]{64}$/.test(value.sha256)||
    validateFileMetadata(value.type,value.mimeType,value.fileName,value.sizeBytes,policy)!==null)return undefined;
  return {id:value.id,type:value.type,mimeType:value.mimeType as string,fileName:value.fileName as string,
    sizeBytes:value.sizeBytes as number,sha256:value.sha256};
}
/** Local review is not an upload permission. Only the exact immutable descriptor
 * can authorize showing this selected copy, and its digest is checked separately. */
export function matchesCampaignMediaFileMetadata(file:File,reference:unknown,policy?:CampaignMediaPolicy):boolean {
  const media=readCampaignMediaReference(reference,policy);
  if(!media)return false;
  const mime=file.type===""||file.type==="application/octet-stream"?expectedCampaignMediaMime(file.name):file.type;
  return file.name===media.fileName&&file.size===media.sizeBytes&&mime===media.mimeType;
}
export function sameCampaignMediaReference(left:unknown,right:unknown):boolean {
  const a=readCampaignMediaReference(left);
  const b=readCampaignMediaReference(right);
  return !!a&&!!b&&a.id===b.id&&a.type===b.type&&a.mimeType===b.mimeType&&
    a.fileName===b.fileName&&a.sizeBytes===b.sizeBytes&&a.sha256===b.sha256;
}
export const campaignMediaCaptionLimit=1024;
export const mediaCaptionPreviewLength=(body:string,line:string)=>body.length+(line.length?line.length+(body.length?1:0):0);
export function validCampaignTemplateContent(template:CampaignMessageTemplate,policy?:CampaignMediaPolicy):boolean {
  const type=campaignTemplateType(template);
  if(!type||typeof template.text!=="string"||!template.text.trim()||
    (template.linkPreview!==undefined&&typeof template.linkPreview!=="boolean")||
    (template.buttons!==undefined&&!Array.isArray(template.buttons)))return false;
  if(type==="text")return !template.media&&!(template.linkPreview===true&&((template.buttons?.length??0)>0||!!template.list))&&(template.list===undefined||(validCampaignList(template.list)&&!(template.buttons?.length)));
  const reference=readCampaignMediaReference(template.media,policy);
  return reference?.type===type&&template.text.length<=campaignMediaCaptionLimit&&template.linkPreview!==true&&!(template.buttons?.length)&&!template.list;
}
export function validCampaignMessageTemplate(template:CampaignMessageTemplate,policy?:CampaignMediaPolicy):boolean {
  return validCampaignTemplateContent(template,policy)&&(campaignTemplateType(template)==="text"||!!policy);
}
export function hasCampaignMediaTemplate(templates:Record<string,CampaignMessageTemplate>):boolean {
  return Object.values(templates).some(template=>campaignTemplateType(template)!=="text");
}
/** Apply an explicit type/reference change without touching body, variables or
 * unrelated template metadata. Never silently remove existing authored buttons.
 */
export function applyCampaignMediaSelection<T extends CampaignMessageTemplate>(template:T,selection:CampaignMediaSelection):T {
  if(selection.type!=="text"&&selection.type!==undefined&&((template.buttons?.length??0)>0||!!template.list))return template;
  const next={...template};
  if(selection.type===undefined||selection.type==="text"){
    delete next.type;delete next.media;
  }else{
    next.type=selection.type;delete next.linkPreview;delete next.buttons;
    if(selection.media)next.media=selection.media;else delete next.media;
  }
  return next;
}
export function sameCampaignTemplateMedia(left:unknown,right:unknown):boolean {
  const a=campaignTemplateType(left);
  const b=campaignTemplateType(right);
  if(!a||a!==b)return false;
  if(a==="text")return true;
  return sameCampaignMediaReference((left as CampaignMessageTemplate).media,(right as CampaignMessageTemplate).media);
}

/** Browser creation drafts persist only the logical type and verified
 * descriptor (never File, base64, object URL or provider data).
 * Malformed saved type/reference stays invalid until explicitly corrected.
 */
export function restoreCampaignMediaSelections(value:unknown):Record<string,CampaignMediaSelection>{
  if(!record(value))return {};
  return Object.fromEntries(Object.entries(value).map(([language,row])=>{
    if(!record(row))return [language,{type:"unavailable" as CampaignMessageType}];
    const type=row.type===undefined?undefined:row.type as CampaignMessageType;
    const media=row.media===undefined?undefined:readCampaignMediaReference(row.media);
    if(row.media!==undefined&&!media)return [language,{type:mediaType(type)?type:"unavailable" as CampaignMessageType}];
    return [language,{...(type!==undefined?{type}:{}),...(media?{media}:{})}];
  }));
}
