import { useQuery } from "@tanstack/react-query";
import { apiGlobal } from "./api";
import {
  type CampaignMediaPolicy, type CampaignMediaReference, type CampaignMediaType, type CampaignMessageTemplate,
  campaignTemplateType, expectedCampaignMediaMime, readCampaignMediaPolicy, readCampaignMediaReference,
  sameCampaignMediaReference, validateCampaignLocalFile, matchesCampaignMediaFileMetadata,
} from "@/lib/campaign-media";

// Never put file bytes, provider credentials or the actual authentication key
// in the query key, session storage or logs. Scope rotates with the sign-in flow.
export const campaignMediaScopeKey=()=>JSON.stringify([localStorage.getItem("apiUrl"),localStorage.getItem("campaign.draftCredentialScope")]);
const scope=campaignMediaScopeKey;
const wrapped=(value:unknown):unknown=>{
  if(!value||typeof value!=="object"||Array.isArray(value)||Object.keys(value).length!==1||!Object.prototype.hasOwnProperty.call(value,"media"))return undefined;
  return (value as {media:unknown}).media;
};
export function useCampaignMediaPolicy(enabled:boolean){
  const currentScope=scope();
  const query=useQuery({queryKey:["campaign-media-policy",currentScope],enabled,retry:false,staleTime:0,
    refetchOnMount:"always",queryFn:async()=>{
      const response=await apiGlobal.get<unknown>("/campaigns/media/policy");
      const policy=readCampaignMediaPolicy(response.data);
      if(response.status!==200||!policy||scope()!==currentScope)throw new Error("Campaign media policy unavailable");
      return policy;
    }});
  return {policy:enabled&&query.isSuccess&&!query.isFetching&&!query.isError?query.data:undefined,
    loading:enabled&&query.isFetching,unavailable:enabled&&!query.isFetching&&!query.isSuccess,
    refresh:query.refetch};
}
export class CampaignMediaUploadError extends Error {
  constructor(public readonly kind:"validation"|"unverified"|"capacity") {super("Campaign media upload "+kind);}
}
async function fileDigest(file: File){
  if(!globalThis.crypto?.subtle)throw new CampaignMediaUploadError("validation");
  const buffer=await file.arrayBuffer();
  const digest=await globalThis.crypto.subtle.digest("SHA-256",buffer);
  return [...new Uint8Array(digest)].map(byte=>byte.toString(16).padStart(2,"0")).join("");
}
/** One explicit upload of bounded source bytes into private immutable
 * application storage. This endpoint never sends or uploads to WhatsApp.
 * Only an exact 201 descriptor bound to the selected bytes may be returned.
 */
export async function uploadCampaignMediaFile(file:File,type:CampaignMediaType,policy:CampaignMediaPolicy,
  signal?:AbortSignal):Promise<CampaignMediaReference>{
  const currentScope=scope();
  if(validateCampaignLocalFile(file,type,policy)!==null)throw new CampaignMediaUploadError("validation");
  const digest=await fileDigest(file);
  if(signal?.aborted||scope()!==currentScope)throw new CampaignMediaUploadError("validation");
  const form=new FormData();
  form.append("type",type);form.append("file",file,file.name);
  const response=await apiGlobal.post<unknown>("/campaigns/media",form,{timeout:120000,signal}).catch((error:unknown)=>{
    const failure=error as {response?:{status?:number;data?:{reason?:string}}};
    if(failure?.response?.status===507&&failure.response.data?.reason==="campaign_media_capacity_reached")
      throw new CampaignMediaUploadError("capacity");
    throw error;
  });
  const media=readCampaignMediaReference(wrapped(response.data),policy);
  if(response.status!==201||!media||media.type!==type||media.fileName!==file.name||
    media.mimeType!==expectedCampaignMediaMime(file.name)||media.sizeBytes!==file.size||media.sha256!==digest||
    signal?.aborted||scope()!==currentScope)throw new CampaignMediaUploadError("unverified");
  return media;
}
/** Metadata-only authorized exact readback. No file bytes or external URLs
 * are requested by the Manager, even in a planning preview.
 */
export async function verifyCampaignMediaReference(media:CampaignMediaReference,policy?:CampaignMediaPolicy,signal?:AbortSignal){
  const currentScope=scope();
  const selected=readCampaignMediaReference(media,policy);
  if(!selected)return false;
  const response=await apiGlobal.get<unknown>("/campaigns/media/"+encodeURIComponent(selected.id),{signal});
  const saved=readCampaignMediaReference(wrapped(response.data),policy);
  return response.status===200&&scope()===currentScope&&!signal?.aborted&&!!saved&&sameCampaignMediaReference(selected,saved);
}
/** Verify an explicitly selected original entirely in the browser, then read
 * the server's immutable metadata. No file bytes leave the browser. The
 * caller owns cancellation and must discard results after its scope/revision ends. */
export async function verifyLocalCampaignMediaFile(file:File,media:CampaignMediaReference,policy?:CampaignMediaPolicy,signal?:AbortSignal):Promise<"verified"|"mismatch"|"unavailable">{
  const currentScope=scope();
  if(!matchesCampaignMediaFileMetadata(file,media,policy))return "mismatch";
  if(signal?.aborted)return "unavailable";
  try{
    if(await fileDigest(file)!==media.sha256)return "mismatch";
    if(signal?.aborted||scope()!==currentScope)return "unavailable";
    if(!await verifyCampaignMediaReference(media,policy,signal))return "unavailable";
    return signal?.aborted||scope()!==currentScope?"unavailable":"verified";
  }catch{return "unavailable";}
}
// Before a campaign draft write, read back each distinct media reference once
// (never per recipient). The server still validates all references atomically.
export async function confirmCampaignMediaReferences(templates:Iterable<CampaignMessageTemplate>,policy?:CampaignMediaPolicy){
  const currentScope=scope();
  const references=new Map<string,CampaignMediaReference>();
  for(const template of templates){
    const type=campaignTemplateType(template);
    if(type==="text")continue;
    if(!type||!policy)return false;
    const media=readCampaignMediaReference(template.media,policy);
    if(!media||media.type!==type)return false;
    const previous=references.get(media.id);
    if(previous&&!sameCampaignMediaReference(previous,media))return false;
    references.set(media.id,media);
  }
  for(const reference of references.values())if(scope()!==currentScope||!await verifyCampaignMediaReference(reference,policy)||scope()!==currentScope)return false;
  return scope()===currentScope;
}
