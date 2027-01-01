import { apiGlobal } from "./api";
import { campaignTemplateType, sameCampaignList, sameCampaignTemplateMedia, type CampaignMessageTemplate } from "@/lib/campaign-media";

export type CampaignMessage = { id: string; messageId?: string; direction: "inbound" | "outbound" | "unknown"; text: string; createdAt: string; campaignStart?: boolean };
export type CampaignThread = { campaignId: string; phone: string; instanceId: string; language: string; name?: string | null; searchNames?: string[]; outcomeStatusId?: string | null; outcomeStatusName?: string | null; outcomeStatusSource?: "operator" | "legacy-automatic" | null; outcomeLabelPending?: boolean; optedOut: boolean; optOutTagApplied?: boolean; replied?: boolean; replyEvidence?: "attributed" | "activity" | null; replies: CampaignMessage[]; campaignMessageId?: string; sentAt?: string };
export type OutcomeStatus = { id: string; name: string; color: string; countsAsSuccess: boolean };
export type OutcomeRow = { phone: string; statusId: string; note?: string; markedBy?: string; markedAt?: string; source?: "operator" };
export type Totals = { recipients: number; sent: number; failed: number; replied: number; optedOut: number; successes: number };
export type CampaignStats = { totals: Totals; byStatus: { status: Omit<OutcomeStatus,"id">&{id:string|null}; count: number; rate: number }[]; bySender: { label: string; totals: Totals }[]; byLanguage: { label: string; totals: Totals }[]; timeline: { day: string; sent: number; replied: number; optedOut: number; successes: number }[] };
export async function discoverCampaigns(): Promise<{id:string;name?:string;state?:string}[]> {
  const {data}=await apiGlobal.get("/campaigns/");
  if(!Array.isArray(data?.campaigns))throw new Error("Invalid campaign catalog");
  return data.campaigns;
}
const base = (id: string) => "/campaigns/" + encodeURIComponent(id);
export const threadKey = (row: CampaignThread) => JSON.stringify([row.campaignId,row.instanceId,row.phone]);
export async function listCampaignReplies(id: string): Promise<CampaignThread[]> {
  // Reply/outcome presentation is a pure projection of actual inbound evidence.
  return readCampaignReplies(id);
}
export async function readCampaignReplies(id: string): Promise<CampaignThread[]> {
  const {data} = await apiGlobal.get(base(id)+"/replies");
  if (!Array.isArray(data?.conversations)) throw new Error("Invalid replies response");
  return data.conversations;
}
export type CampaignReplyReceipt = {
  id: string; campaignId: string; phone: string; instanceId: string; messageId: string;
  direction: "outbound"; text: string; createdAt: string;
};
export class CampaignReplyAcknowledgementError extends Error {
  constructor() { super("Campaign reply acknowledgement not verified"); }
}
export async function sendCampaignReply(thread: CampaignThread, text: string): Promise<CampaignReplyReceipt> {
  const submitted=text.trim();
  if (thread.optedOut || !submitted) throw new Error("Reply unavailable");
  // Only this reply request waits for the server's bounded provider send and
  // typing/pacing (up to 300s native deadline plus pacing); timeout is still
  // an unknown outcome, never permission to retry.
  const response=await apiGlobal.post<unknown>(base(thread.campaignId)+"/replies",
    {phone:thread.phone,instanceId:thread.instanceId,text:submitted},{timeout:360000});
  const value=response.data as Partial<CampaignReplyReceipt>|null;
  if(response.status!==201||!value||typeof value!=="object"||Array.isArray(value)||
      typeof value.id!=="string"||!value.id.trim()||typeof value.messageId!=="string"||!value.messageId.trim()||
      value.campaignId!==thread.campaignId||value.phone!==thread.phone||value.instanceId!==thread.instanceId||
      value.direction!=="outbound"||value.text!==submitted||typeof value.createdAt!=="string"||
      !Number.isFinite(Date.parse(value.createdAt)))throw new CampaignReplyAcknowledgementError();
  return {id:value.id,campaignId:value.campaignId,phone:value.phone,instanceId:value.instanceId,messageId:value.messageId,
    direction:value.direction,text:value.text,createdAt:value.createdAt};
}
type HistoryRecord = { id: string; sentAt: string; fromMe: boolean | null; messageType: string | null; deletedAt: string | null; projection: { text?: unknown } | null; campaignStart: boolean };
export async function campaignHistory(thread: CampaignThread, cursor?: string) {
  // Construct the path from the selected conversation; do not trust a server-supplied URL.
  const path=base(thread.campaignId)+"/replies/"+encodeURIComponent(thread.phone)+"/history";
  const {data}=await apiGlobal.get(path,{params:{limit:50,...(cursor?{cursor}:{})}});
  if(!Array.isArray(data?.messages)||!(data.nextCursor===null||typeof data.nextCursor==="string"))throw new Error("Invalid history response");
  const messages:CampaignMessage[]=data.messages.map((r:HistoryRecord)=>{
    if(typeof r.id!=="string"||!r.id||typeof r.sentAt!=="string"||Number.isNaN(Date.parse(r.sentAt))||
       ![true,false,null].includes(r.fromMe)||typeof r.campaignStart!=="boolean")throw new Error("Invalid history message");
    return {id:r.id,direction:r.fromMe===true?"outbound":r.fromMe===false?"inbound":"unknown",
      text:r.deletedAt?"[Deleted message]":typeof r.projection?.text==="string"?r.projection.text:"["+(r.messageType??"Message")+"]",
      createdAt:r.sentAt,campaignStart:r.campaignStart};
  });
  return {messages,nextCursor:data.nextCursor as string|null};
}
export function mergeHistory(history: CampaignMessage[], replies: CampaignMessage[]) {
  // Campaign reply IDs identify archive records; messageId identifies the actual WhatsApp message.
  const normalized=replies.map(message=>typeof message.messageId==="string"&&message.messageId.trim()?{...message,id:message.messageId}:message);
  return [...new Map([...normalized,...history].map(message=>[message.id,message])).values()].sort((a,b)=>a.createdAt.localeCompare(b.createdAt));
}
// Contracts from Evolution API PR 170; older servers may return unavailable.
// No demo data or synthetic outcomes are returned on errors.
export const campaignResults = {
  async stats(id:string):Promise<CampaignStats> {
    const {data}=await apiGlobal.get(base(id)+"/stats");
    type WireTotals=Omit<Totals,"optedOut">&{optOuts:number};
    const totals=(t:WireTotals):Totals=>({recipients:t.recipients,sent:t.sent,failed:t.failed,replied:t.replied,optedOut:t.optOuts,successes:t.successes});
    const wire=data as {totals:WireTotals;outcomes:{statusId:string|null;name:string;color:string|null;count:number;rate:number}[];byInstance:(WireTotals&{instanceId:string})[];byLanguage:(WireTotals&{language:string})[];timeSeries:{date:string;sent:number;replied:number;optOuts:number;successes:number}[]};
    return {totals:totals(wire.totals),byStatus:wire.outcomes.map(s=>({status:{id:s.statusId,name:s.name,color:s.color??"#64748b",countsAsSuccess:false},count:s.count,rate:s.rate*100})),bySender:wire.byInstance.map(s=>({label:s.instanceId,totals:totals(s)})),byLanguage:wire.byLanguage.map(s=>({label:s.language,totals:totals(s)})),timeline:wire.timeSeries.map(s=>({day:s.date,sent:s.sent,replied:s.replied,optedOut:s.optOuts,successes:s.successes}))};
  },
  async statuses(id:string):Promise<OutcomeStatus[]> { return (await apiGlobal.get(base(id)+"/outcome-statuses")).data; },
  async outcome(id:string,phone:string):Promise<{current:OutcomeRow|null;effectiveCurrent?:OutcomeRow|null;history:OutcomeRow[];outcomeStatusSource?:"operator"|"legacy-automatic"|null;outcomeLabelPending?:boolean}> { return (await apiGlobal.get(base(id)+"/recipients/"+encodeURIComponent(phone)+"/outcome")).data; },
  async mark(id:string,phone:string,statusId:string,note:string,markedBy:string) { await apiGlobal.post(base(id)+"/recipients/"+encodeURIComponent(phone)+"/outcome",{statusId,note,markedBy}); },
  async download(id:string,format:"csv"|"json") {
    const {data}=await apiGlobal.get(base(id)+"/results?format="+format,{responseType:"blob"});
    const url=URL.createObjectURL(data);const link=document.createElement("a");link.href=url;link.download="campaign-"+id.replace(/[^a-zA-Z0-9_-]/g,"_")+"."+format;link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  },
};

// The fork's existing findChats response exposes chat-level unreadCount.
// Missing, malformed, or inaccessible chat data stays unknown rather than becoming zero.
export async function campaignUnreadCounts(instances:{id:string;name:string}[]):Promise<Record<string,Record<string,number>>> {
  const results=await Promise.all(instances.map(async instance=>{
    try {
      const {data}=await apiGlobal.post("/chat/findChats/"+encodeURIComponent(instance.name),{where:{}});
      if(!Array.isArray(data))return [instance.id,{}] as const;
      const counts:Record<string,number>=Object.create(null);
      for(const row of data){
        if(typeof row?.remoteJid==="string" && Number.isSafeInteger(row.unreadCount) && row.unreadCount>=0) counts[row.remoteJid]=row.unreadCount;
      }
      return [instance.id,counts] as const;
    } catch { return [instance.id,{}] as const; }
  }));
  return Object.fromEntries(results);
}

export type VariableField = {
  name:string; model:string; field:string; group:"recipient"|"advanced";
  label:Record<"en"|"he"|"el",string>; example:Record<"en"|"he"|"el",string>;
  contextOnly?:boolean; defaultAllowed?:boolean;
};
const safeVariableName=(name:string)=>/^[\w.-]+$/.test(name)&&!name.split(".").some(part=>["__proto__","prototype","constructor"].includes(part));
export type CustomVariableNamePolicy = {pattern:string;reservedParts:string[]};
export type VariableCatalogResponse = {fields:VariableField[];customNamePolicy?:CustomVariableNamePolicy};
export async function discoverVariableFields():Promise<VariableCatalogResponse> {
  const {data}=await apiGlobal.get("/campaigns/variable-fields");
  if(!Array.isArray(data?.fields))throw new Error("Invalid variable field catalog");
  const locales=["en","he","el"] as const;
  if(!data.fields.every((item:VariableField)=>item&&typeof item.name==="string"&&safeVariableName(item.name)&&
    (item.group==="recipient"||item.group==="advanced")&&item.label&&item.example&&
    (item.defaultAllowed===undefined||typeof item.defaultAllowed==="boolean")&&
    (item.contextOnly===undefined||typeof item.contextOnly==="boolean")&&
    locales.every(locale=>typeof item.label[locale]==="string"&&typeof item.example[locale]==="string")))
    throw new Error("Invalid variable field catalog");
  const policy=data.customNamePolicy;
  if(policy!==undefined){
    if(!policy||typeof policy.pattern!=="string"||!Array.isArray(policy.reservedParts)||!policy.reservedParts.every((part:unknown)=>typeof part==="string"))throw new Error("Invalid custom variable policy");
    RegExp(policy.pattern);
  }
  return {fields:data.fields,customNamePolicy:policy};
}
export async function campaignContactFields(instanceName:string,phone:string):Promise<Record<string,unknown>|null> {
  if(!/^\+[1-9]\d+$/.test(phone))throw new Error("Invalid recipient phone");
  const jid=phone.slice(1)+"@s.whatsapp.net";
  const {data}=await apiGlobal.post("/chat/findContacts/"+encodeURIComponent(instanceName),{where:{remoteJid:jid}});
  if(!Array.isArray(data))throw new Error("Invalid contacts response");
  return data.find((item:unknown)=>!!item&&typeof item==="object"&&(item as Record<string,unknown>).remoteJid===jid)??null;
}

export type CampaignDefinitionDraft = {
  name:string; startDate?:string; endDate?:string; sendingWindow?:{startHour:number;endHour:number}; audience:{sources:("imported"|"contacts")[];combine:"AND"|"OR"};
  templates:Record<string,CampaignMessageTemplate>;
  variableDefaults:Record<string,string>; fallbackLanguage:string; participatingInstances:"all";
  defaultDailyCap:number; hourlyCap?:number; warmup?:{startedAt:string;dailyCaps:number[]}; optOutPausePercent?:number; followUpOfCampaignId?:string; routingRules:{dimension:"language"|"region";recipientValue:string;senderValue:string;enforcement:"prefer"|"mandatory"}[];
  cooldownDays:number; optOutKeywords:Record<string,string[]>; optOutLines?:Record<string,string>;
};
export async function createCampaign(draft:CampaignDefinitionDraft):Promise<string> {
  const {data}=await apiGlobal.post("/campaigns/create",draft);
  if(typeof data?.id!=="string"||!data.id)throw new Error("Campaign creation not confirmed");
  return data.id;
}
export async function confirmCampaignTemplates(id:string,draft:CampaignDefinitionDraft):Promise<boolean> {
  const {data}=await apiGlobal.get("/campaigns/"+encodeURIComponent(id));
  if(data?.id!==id||!data.templates||typeof data.templates!=="object"||Array.isArray(data.templates)||Object.keys(data.templates).length!==Object.keys(draft.templates).length)return false;
  if(draft.hourlyCap!==undefined&&data.hourlyCap!==draft.hourlyCap)return false;
  if(draft.warmup!==undefined&&(data.warmup?.startedAt!==draft.warmup.startedAt||!Array.isArray(data.warmup?.dailyCaps)||data.warmup.dailyCaps.length!==draft.warmup.dailyCaps.length||draft.warmup.dailyCaps.some((cap,i)=>data.warmup.dailyCaps[i]!==cap)))return false;
  // Blank creation inherits the number/default threshold and must remain unset.
  // A persisted explicit null or numeric value is not proof of an inherited setting.
  if(draft.optOutPausePercent===undefined?Object.prototype.hasOwnProperty.call(data,"optOutPausePercent"):data.optOutPausePercent!==draft.optOutPausePercent)return false;
  if(draft.followUpOfCampaignId!==undefined&&data.followUpOfCampaignId!==draft.followUpOfCampaignId)return false;
  if(draft.optOutLines&&Object.entries(draft.optOutLines).some(([lang,line])=>data.optOutLines?.[lang]!==line))return false;
  if(Object.entries(draft.optOutKeywords).some(([lang,words])=>!Array.isArray(data.optOutKeywords?.[lang])||data.optOutKeywords[lang].length!==words.length||words.some((word,index)=>data.optOutKeywords[lang][index]!==word)))return false;
  return Object.entries(draft.templates).every(([language,template])=>{
    const saved=data.templates[language];
    const buttons=template.buttons??[];
    if(saved?.text!==template.text||!sameCampaignTemplateMedia(template,saved)||!Array.isArray(saved.buttons??[])||
      (campaignTemplateType(template)!=="text"&&saved.linkPreview===true)||(template.linkPreview!==undefined&&saved.linkPreview!==template.linkPreview))return false;
    if(!sameCampaignList(template.list,saved.list))return false;
    const actual=saved.buttons??[];
    return actual.length===buttons.length&&buttons.every((button,index)=>actual[index]?.id===button.id&&actual[index]?.label===button.label);
  });
}
