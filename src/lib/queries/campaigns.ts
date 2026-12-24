import { apiGlobal } from "./api";

export type CampaignMessage = { id: string; direction: "inbound" | "outbound"; text: string; createdAt: string };
export type CampaignThread = { campaignId: string; phone: string; instanceId: string; language: string; optedOut: boolean; replies: CampaignMessage[]; campaignMessageId?: string; sentAt?: string };
export type OutcomeStatus = { id: string; name: string; color: string; countsAsSuccess: boolean };
export type OutcomeRow = { phone: string; statusId: string; note?: string; markedBy?: string; markedAt?: string };
export type Totals = { recipients: number; sent: number; failed: number; replied: number; optedOut: number; successes: number };
export type CampaignStats = { totals: Totals; byStatus: { status: OutcomeStatus; count: number; rate: number }[]; bySender: { label: string; totals: Totals }[]; byLanguage: { label: string; totals: Totals }[]; timeline: { day: string; sent: number; replied: number; optedOut: number; successes: number }[] };
const base = (id: string) => "/campaigns/" + encodeURIComponent(id);
export const threadKey = (row: CampaignThread) => JSON.stringify([row.campaignId,row.instanceId,row.phone]);
export async function listCampaignReplies(id: string): Promise<CampaignThread[]> {
  const {data} = await apiGlobal.get(base(id)+"/replies");
  if (!Array.isArray(data?.conversations)) throw new Error("Invalid replies response");
  return data.conversations;
}
export async function sendCampaignReply(thread: CampaignThread, text: string) {
  if (thread.optedOut || !text.trim()) throw new Error("Reply unavailable");
  await apiGlobal.post(base(thread.campaignId)+"/replies",{phone:thread.phone,instanceId:thread.instanceId,text:text.trim()});
}
type HistoryRecord = { key: { id: string; remoteJid: string; fromMe: boolean }; messageTimestamp: string | number; message?: { conversation?: string; extendedTextMessage?: {text?: string} }; messageType?: string };
export async function campaignHistory(instanceName: string, phone: string, page: number) {
  const jid=phone.replace(/^\+/,"")+"@s.whatsapp.net";
  const {data} = await apiGlobal.post("/chat/findMessages/"+encodeURIComponent(instanceName),{where:{key:{remoteJid:jid}},page,offset:50,sort:"desc"});
  const records: HistoryRecord[] = data?.messages?.records ?? data;
  if (!Array.isArray(records)) throw new Error("Invalid history response");
  return {more:records.length===50,messages:records.filter(r=>r.key?.remoteJid===jid && r.key.id).map((r):CampaignMessage=>({
    id:r.key.id,direction:r.key.fromMe?"outbound":"inbound",text:r.message?.conversation ?? r.message?.extendedTextMessage?.text ?? "["+(r.messageType ?? "Message")+"]",createdAt:new Date(Number(r.messageTimestamp)*1000).toISOString(),
  }))};
}
export function mergeHistory(history: CampaignMessage[], replies: CampaignMessage[]) {
  return [...new Map([...replies,...history].map(m=>[m.id,m])).values()].sort((a,b)=>a.createdAt.localeCompare(b.createdAt));
}
// These routes remain provisional until Evolution API PR 170 publishes its contract.
// No demo data or synthetic outcomes are returned on errors.
export const campaignResults = {
  async stats(id:string):Promise<CampaignStats> { return (await apiGlobal.get(base(id)+"/stats")).data; },
  async statuses(id:string):Promise<OutcomeStatus[]> { return (await apiGlobal.get(base(id)+"/outcome-statuses")).data; },
  async outcome(id:string,phone:string):Promise<{current:OutcomeRow|null;history:OutcomeRow[]}> { return (await apiGlobal.get(base(id)+"/recipients/"+encodeURIComponent(phone)+"/outcome")).data; },
  async mark(id:string,phone:string,statusId:string,note:string,markedBy:string) { await apiGlobal.post(base(id)+"/recipients/"+encodeURIComponent(phone)+"/outcome",{statusId,note,markedBy}); },
  async download(id:string,format:"csv"|"json") {
    const {data}=await apiGlobal.get(base(id)+"/export?format="+format,{responseType:"blob"});
    const url=URL.createObjectURL(data);const link=document.createElement("a");link.href=url;link.download="campaign-"+id.replace(/[^a-zA-Z0-9_-]/g,"_")+"."+format;link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  },
};
