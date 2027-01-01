import { CampaignLimits, emptyLimits, parseLimits } from "./CampaignLimits";
import { CampaignOptOutThresholdField } from "./CampaignOptOutThresholdField";
import { parseOptOutPercent } from "@/lib/opt-out-threshold";
import { apiGlobal } from "@/lib/queries/api";
import { List, MessageCircle, BarChart3, Plus, CalendarDays, History } from "lucide-react";
import { useVariableCatalog } from "./variable-catalog";
import { CampaignVariablePicker, type CampaignTemplateDraft } from "./CampaignVariablePicker";
import { ManageCampaigns } from "./ManageCampaigns";
import { useEffect, useRef, useState } from "react";
import { emptyReplyFilters, readReplyFilters, writeReplyFilters, type ReplyFilters } from "./replyFilterStorage";
import { readQuickReplies, writeQuickReplies } from "./quickReplyStorage";
import { QuickReplies, type QuickReply } from "./QuickReplies";
import { ReplyVariables } from "./ReplyVariables";
import { classifyReplySendError, isKnownAcceptedReply, replySendNoticeCopy, type ReplySendNotice } from "./reply-send-feedback";
import { PlanningPreview } from "./PlanningPreview";
import { LinkPreviewOption } from "./LinkPreviewOption";
import { CampaignMediaFields, CampaignMediaPreview } from "./CampaignMediaFields";
import { campaignMediaCaptionLimit, campaignTemplateType, hasCampaignMediaTemplate, mediaCaptionPreviewLength, restoreCampaignMediaSelections, validCampaignMessageTemplate, type CampaignList, type CampaignMediaSelection, type CampaignMessageTemplate } from "@/lib/campaign-media";
import { confirmCampaignMediaReferences, useCampaignMediaPolicy } from "@/lib/queries/campaign-media";
import { CampaignButtons, type CampaignButton } from "./CampaignButtons";
import { CampaignListFields, CampaignListPreview } from "./CampaignListFields";
import { CampaignOptOutLineField, CampaignOptOutKeywordsField, displayedOptOutKeywords, displayedOptOutLine, optOutDefault, parseOptOutKeywords } from "./CampaignOptOutFields";
import { RetroMatch } from "./RetroMatch";
import { optOutPreview } from "./campaign-opt-out-preview";
import { StatisticsTotals, campaignPercentFormatter } from "./StatisticsTotals";
import { formatCampaignDate } from "./campaign-date";
import { StatisticsBreakdown } from "./StatisticsBreakdown";
import { useTranslation } from "react-i18next";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "@evoapi/design-system/button";
import { useFetchInstances } from "@/lib/queries/instance/fetchInstances";
import { newDraftCredentialScope } from "@/lib/queries/token";
import { campaignHistory, campaignResults, campaignUnreadCounts, createCampaign, confirmCampaignTemplates, discoverCampaigns, listCampaignReplies, readCampaignReplies, mergeHistory, sendCampaignReply, threadKey, type CampaignThread, type CampaignMessage, type CampaignReplyReceipt } from "@/lib/queries/campaigns";

const normalizeSearch = (value:string) => value.normalize("NFKD").replace(/\p{M}/gu,"").toLocaleLowerCase().replace(/ς/g,"σ").trim();
// The server's explicit reply evidence is authoritative; legacy responses without
// the field can use their campaign reply preview, never an outcome/opt-out flag.
function hasActualReply(row:CampaignThread) {
  return typeof row.replied==="boolean"?row.replied:row.replies.some(reply=>reply.direction==="inbound");
}
const effectiveThreadOutcomeId=(row:CampaignThread)=>row.outcomeStatusSource==="legacy-automatic"?null:row.outcomeStatusId??null;
const neutralReplyFilter="reply:neutral";
const unmarkedReplyFilter="reply:unmarked";
const outcomeFilterKey=(statusId:string)=>"outcome:"+statusId;
const conversationStatusKey=(row:CampaignThread)=>{
  const outcomeId=effectiveThreadOutcomeId(row);
  return outcomeId?outcomeFilterKey(outcomeId):hasActualReply(row)?neutralReplyFilter:unmarkedReplyFilter;
};
const replyPageSize=25;
function matchesConversation(row: CampaignThread, input: string) {
  const query = normalizeSearch(input);
  if (!query) return true;
  const names = [row.name, ...(row.searchNames ?? [])].filter((name):name is string=>typeof name === "string").map(normalizeSearch);
  // A full name can be recorded in distinct imported first/last-name fields.
  if (query.split(/\s+/).every(part=>names.some(name=>name.includes(part)))) return true;
  const digits = query.replace(/[\s()+.-]/g, "");
  return /^\d+$/.test(digits) && row.phone.replace(/\D/g, "").includes(digits);
}

const standardStatusNames:Record<string,[string,string,string]> = {
  "successful":["Successful","הצליח","Επιτυχής"],
  "not-successful":["Not successful","לא הצליח","Ανεπιτυχής"],
  "needs-follow-up":["Needs follow-up","דורש מעקב","Χρειάζεται παρακολούθηση"],
  "pending":["Pending","ממתין","Σε εκκρεμότητα"],
  "not-relevant":["Not relevant","לא רלוונטי","Μη σχετικό"],
};
function outcomeStatusLabel(id:string,name:string|null|undefined,tr:(en:string,he:string,el?:string)=>string) {
  const standard=Object.prototype.hasOwnProperty.call(standardStatusNames,id)?standardStatusNames[id]:undefined;
  const configured=name?.trim();
  return standard&&(!configured||configured===standard[0])?tr(...standard):configured||tr("Status name unavailable","שם הסטטוס אינו זמין","Το όνομα κατάστασης δεν είναι διαθέσιμο");
}

const field = "min-h-11 min-w-0 rounded border bg-background p-2 text-sm";

export default function Campaigns() {
  const {i18n}=useTranslation();
  const rtl = i18n.dir(i18n.language) === "rtl";
  const tr = (en:string,he:string,el?:string) => rtl?he:i18n.language.split("-")[0]==="el"?(el??en):en;
  const timestamp = (value:string) => new Date(value).toLocaleString(rtl?"he-IL":i18n.language.split("-")[0]==="el"?"el-GR":"en-GB",{dateStyle:"medium",timeStyle:"short"});
  const unavailable = tr("Could not load campaign results. Check the API connection and try again.","לא ניתן לטעון את תוצאות הקמפיין. בדקו את החיבור ונסו שוב.","Δεν ήταν δυνατή η φόρτωση των αποτελεσμάτων. Ελέγξτε τη σύνδεση και δοκιμάστε ξανά.");
  const [input,setInput]=useState("");
  const [manualIds,setIds]=useState<string[]>([]);
  const catalog=useQuery({queryKey:["campaign-catalog"],queryFn:discoverCampaigns,retry:false});
  const ids=catalog.data?.map(c=>c.id)??manualIds;
  const [selected,setSelected]=useState("");
  const [filters,setFilters]=useState<ReplyFilters>(readReplyFilters);
  const {campaign,sender,language,waiting,unread,repliedOnly}=filters;
  const [phoneSearch,setPhoneSearch]=useState("");
  const [statusFilter,setStatusFilter]=useState("");
  const [statusFilterName,setStatusFilterName]=useState("");
  const [replyPage,setReplyPage]=useState(1);
  const queryClient=useQueryClient();
  function updateFilters(next:ReplyFilters){
    setFilters(next);
    setReplyPage(1);
    setSelected("");
    if(!writeReplyFilters(next))setError(tr("Reply filters could not be saved in this browser.","לא ניתן לשמור את מסנני התשובות בדפדפן זה.","Δεν ήταν δυνατή η αποθήκευση των φίλτρων σε αυτό το πρόγραμμα περιήγησης."));
  }
  const [drafts,setDrafts]=useState<Record<string,string>>({});
  const [replyNotices,setReplyNotices]=useState<Record<string,ReplySendNotice>>({});
  const [replyWork,setReplyWork]=useState<{key:string;kind:"send"|"refresh"}|null>(null);
  const replyLock=useRef(false);
  const [quickReplies,setQuickReplies]=useState<QuickReply[]>(readQuickReplies);
  function updateQuickReplies(next:QuickReply[]){
    setQuickReplies(next);
    if(!writeQuickReplies(next))setError(tr("Quick replies could not be saved in this browser.","לא ניתן לשמור תשובות מהירות בדפדפן זה.","Δεν ήταν δυνατή η αποθήκευση των γρήγορων απαντήσεων."));
  }
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const [view,setView]=useState<"replies"|"statistics"|"create"|"preview"|"retro"|"manage">("replies");
  const [draftScope] = useState(() => {
    let credentialScope = localStorage.getItem("campaign.draftCredentialScope");
    if (!credentialScope) { credentialScope = newDraftCredentialScope(); localStorage.setItem("campaign.draftCredentialScope", credentialScope); }
    return { apiUrl: localStorage.getItem("apiUrl"), credentialScope };
  });
  const [restoredDraft] = useState(() => {
    try {
      const saved = JSON.parse(sessionStorage.getItem("campaign.creationDraft.v1") ?? "null");
      return saved && saved.apiUrl === draftScope.apiUrl && saved.credentialScope === draftScope.credentialScope && saved.data && typeof saved.data === "object" ? saved.data : {};
    } catch { return {}; }
  });
  const [draftStorageError,setDraftStorageError]=useState(false);
  const [templates,setTemplates]=useState<Record<string,string>>(restoredDraft.templates ?? {en:""});
  const [templateButtons,setTemplateButtons]=useState<Record<string,CampaignButton[]>>(restoredDraft.templateButtons ?? {});
  const [templateLists,setTemplateLists]=useState<Record<string,CampaignList|undefined>>(restoredDraft.templateLists ?? {});
  const [templatePreviews,setTemplatePreviews]=useState<Record<string,boolean>>(restoredDraft.templatePreviews ?? {});
  const [templateMedia,setTemplateMedia]=useState<Record<string,CampaignMediaSelection>>(()=>restoreCampaignMediaSelections(restoredDraft.templateMedia));
  const [mediaPending,setMediaPending]=useState<Record<string,boolean>>({});
  const mediaPolicyQuery=useCampaignMediaPolicy(view==="create");
  const mediaPolicy=mediaPolicyQuery.policy;
  const anyMediaPending=Object.values(mediaPending).some(Boolean);
  function updateMediaPending(language:string,pending:boolean){setMediaPending(old=>old[language]===pending?old:{...old,[language]:pending});}
  const [templateLanguage,setTemplateLanguage]=useState<string>(restoredDraft.templateLanguage ?? "en");
  const [newLanguage,setNewLanguage]=useState("");
  const [fallbackLanguage,setFallbackLanguage]=useState<string>(restoredDraft.fallbackLanguage ?? "en");
  const [optOutKeywords,setOptOutKeywords]=useState<Record<string,string>>(restoredDraft.optOutKeywords ?? {});
  const [optOutLines,setOptOutLines]=useState<Record<string,string>>(restoredDraft.optOutLines ?? {});
  const optOutDefaults=useQuery({queryKey:["campaign-optout-defaults"],enabled:view==="create",retry:false,queryFn:async()=>{const {data}=await apiGlobal.get("/campaigns/opt-out-line-defaults");return data as Record<string,{text:string;keyword:string}>;}});
  const shownOptOutLine=displayedOptOutLine(optOutLines,optOutDefaults.data,templateLanguage,fallbackLanguage);
  const [cooldownDays,setCooldownDays]=useState<string>(restoredDraft.cooldownDays ?? "");
  const [campaignName,setCampaignName]=useState<string>(restoredDraft.campaignName ?? "");
  const [startDate,setStartDate]=useState<string>(restoredDraft.startDate ?? "");
  const [endDate,setEndDate]=useState<string>(restoredDraft.endDate ?? "");
  const [startHour,setStartHour]=useState<number>(restoredDraft.startHour ?? 9);
  const [endHour,setEndHour]=useState<number>(restoredDraft.endHour ?? 22);
  const [limits,setLimits]=useState(restoredDraft.limits ?? emptyLimits);
  const [dailyCap,setDailyCap]=useState<string>(restoredDraft.dailyCap ?? "");
  const [optOutPercent,setOptOutPercent]=useState<string>(restoredDraft.optOutPercent===undefined?"":typeof restoredDraft.optOutPercent==="string"?restoredDraft.optOutPercent:"—");
  const [followUpOf,setFollowUpOf]=useState<string>(restoredDraft.followUpOf ?? "");
  const [saveBusy,setSaveBusy]=useState(false);
  const [savedId,setSavedId]=useState("");
  const [saveUncertain,setSaveUncertain]=useState<boolean>(restoredDraft.saveUncertain === true);
  const [saveError,setSaveError]=useState<string>(restoredDraft.saveUncertain ? "Save could not be confirmed. Check the campaign list before retrying to avoid duplicates." : "");
  const [ruleValues,setRuleValues]=useState<{language:{recipientValue:string;senderValue:string};region:{recipientValue:string;senderValue:string}}>(restoredDraft.ruleValues ?? {language:{recipientValue:"",senderValue:""},region:{recipientValue:"",senderValue:""}});
  const [audience,setAudience]=useState<{sources:("imported"|"contacts")[];combine:"AND"|"OR"}>(restoredDraft.audience ?? {sources:["imported"],combine:"OR"});
  const [routing,setRouting]=useState<{language:"prefer"|"mandatory";region:"prefer"|"mandatory"}>(restoredDraft.routing ?? {language:"prefer",region:"prefer"});
  const [variableDefaults,setVariableDefaults]=useState<Record<string,string>>(restoredDraft.variableDefaults ?? {});
  useEffect(()=>{
    try {
      if(savedId) sessionStorage.removeItem("campaign.creationDraft.v1");
      else sessionStorage.setItem("campaign.creationDraft.v1", JSON.stringify({ ...draftScope, data: { templates,templateButtons,templateLists,templatePreviews,templateMedia,templateLanguage,fallbackLanguage,optOutKeywords,optOutLines,cooldownDays,campaignName,dailyCap,limits,optOutPercent,followUpOf,startDate,endDate,startHour,endHour,saveUncertain: saveUncertain || saveBusy,ruleValues,audience,routing,variableDefaults } }));
      setDraftStorageError(false);
    } catch { setDraftStorageError(true); }
  },[draftScope,templates,templateButtons,templateLists,templatePreviews,templateMedia,templateLanguage,fallbackLanguage,optOutKeywords,optOutLines,cooldownDays,campaignName,dailyCap,limits,optOutPercent,followUpOf,startDate,endDate,startHour,endHour,saveUncertain,ruleValues,audience,routing,variableDefaults,savedId,saveBusy]);
  const {query:variableFields,recipientVariables,advancedVariables,variableLabel,variableExample,previewVariable}=useVariableCatalog();
  const creationDraft:CampaignTemplateDraft={text:templates[templateLanguage]??"",variableDefaults};
  const creationTemplates:Record<string,CampaignMessageTemplate>=Object.fromEntries(Object.entries(templates).map(([lang,text])=>[lang,{text,
    ...(templateButtons[lang]?.length?{buttons:templateButtons[lang]}:templatePreviews[lang]!==undefined?{linkPreview:templatePreviews[lang]}:{}),
    ...(templateLists[lang]!==undefined?{list:templateLists[lang]}:{}),
    ...(templateMedia[lang]?.type!==undefined?{type:templateMedia[lang].type}:{}),...(templateMedia[lang]?.media!==undefined?{media:templateMedia[lang].media}:{})}]));
  const creationTemplate=creationTemplates[templateLanguage]??{text:creationDraft.text};
  const creationMessageType=campaignTemplateType(creationTemplate);
  const creationMediaCaption=creationMessageType!==null&&creationMessageType!=="text";
  function changeCreationMedia(selection:CampaignMediaSelection){
    if(selection.type!=="text"&&selection.type!==undefined&&((templateButtons[templateLanguage]?.length??0)>0||!!templateLists[templateLanguage]))return;
    if(selection.type==="text"||selection.type===undefined)setTemplateMedia(old=>Object.fromEntries(Object.entries(old).filter(([lang])=>lang!==templateLanguage)));
    else{setTemplateMedia(old=>({...old,[templateLanguage]:selection}));setTemplatePreviews(old=>Object.fromEntries(Object.entries(old).filter(([lang])=>lang!==templateLanguage)));}
  }
  const renderDraftPreview=(text:string)=>text.replace(/\{\{\s*([\w.-]+)\s*\}\}/g,(_match,key:string)=>previewVariable(key,variableDefaults,i18n.language));
  const {body:previewBody,line:previewLine}=optOutPreview(creationDraft.text,shownOptOutLine,renderDraftPreview,
    optOutDefault(optOutDefaults.data,templateLanguage,fallbackLanguage)?.text,
    displayedOptOutKeywords(optOutLines,optOutDefaults.data,parseOptOutKeywords(optOutKeywords),templateLanguage,fallbackLanguage));
  type Selection={start:number;end:number};
  const templateRef=useRef<HTMLTextAreaElement>(null);
  const replyRef=useRef<HTMLTextAreaElement>(null);
  const replyFocus=useRef<{key:string;element:HTMLTextAreaElement;start:number;end:number;origin:Element|null}|null>(null);
  const selections=useRef<Record<string,Selection>>({});
  function rememberSelection(key:string,element:HTMLTextAreaElement){
    selections.current[key]={start:element.selectionStart,end:element.selectionEnd};
  }
  function insertAtCursor(key:string,text:string,insert:string,ref:React.RefObject<HTMLTextAreaElement>){
    const selection=selections.current[key]??{start:text.length,end:text.length};
    const start=Math.min(selection.start,text.length);
    const end=Math.min(selection.end,text.length);
    const position=start+insert.length;
    selections.current[key]={start:position,end:position};
    const element=ref.current;
    const origin=document.activeElement;
    requestAnimationFrame(()=>{if(element&&element.isConnected&&ref.current===element&&element.dataset.composerKey===key&&document.activeElement===origin){element.focus();element.setSelectionRange(position,position);}});
    return text.slice(0,start)+insert+text.slice(end);
  }
  function insertTemplateVariable(key:string,fallback?:string){
    const composerKey="template:"+templateLanguage;
    const next=insertAtCursor(composerKey,templates[templateLanguage]??"","{{"+key+"}}",templateRef);
    setTemplates(previous=>({...previous,[templateLanguage]:next}));
    if(fallback!==undefined)setVariableDefaults(previous=>({...previous,[key]:fallback}));
  }
  function insertReplyValue(value:string){
    const key="reply:"+selected;
    const next=insertAtCursor(key,drafts[selected]??"",value,replyRef);
    setDrafts(previous=>({...previous,[selected]:next}));
  }
  const nextLanguage=newLanguage.trim().toLowerCase();
  const canAddLanguage=/^[a-z]{2,3}(?:-[a-z0-9]{2,8})*$/.test(nextLanguage)&&!Object.prototype.hasOwnProperty.call(templates,nextLanguage);
  function addLanguage(){
    if(!canAddLanguage||anyMediaPending)return;
    setTemplates(previous=>({...previous,[nextLanguage]:""}));
    setTemplateLanguage(nextLanguage);
    setNewLanguage("");
  }
  function removeLanguage(){
    if(anyMediaPending)return;
    const remaining=Object.keys(templates).filter(code=>code!==templateLanguage);
    if(!remaining.length)return;
    setTemplates(previous=>Object.fromEntries(Object.entries(previous).filter(([code])=>code!==templateLanguage)));
    setTemplateButtons(previous=>Object.fromEntries(Object.entries(previous).filter(([code])=>code!==templateLanguage)));
    setTemplatePreviews(previous=>Object.fromEntries(Object.entries(previous).filter(([code])=>code!==templateLanguage)));
    setTemplateMedia(previous=>Object.fromEntries(Object.entries(previous).filter(([code])=>code!==templateLanguage)));
    setOptOutKeywords(previous=>Object.fromEntries(Object.entries(previous).filter(([code])=>code!==templateLanguage)));
    setOptOutLines(previous=>Object.fromEntries(Object.entries(previous).filter(([code])=>code!==templateLanguage)));
    if(fallbackLanguage===templateLanguage)setFallbackLanguage(remaining[0]);
    setTemplateLanguage(remaining[0]);
  }
  const wholeNumber=(value:string)=>value!==""&&Number.isSafeInteger(Number(value))&&Number(value)>=0;
  const rulesValid=Object.values(ruleValues).every(rule=>!!rule.recipientValue.trim()===!!rule.senderValue.trim());
  const parsedOptOutPercent=parseOptOutPercent(optOutPercent);
  const canSave=!!parseLimits(limits)&&(!startDate||!endDate||startDate<=endDate)&&startHour<endHour&&!!campaignName.trim()&&wholeNumber(dailyCap)&&parsedOptOutPercent.valid&&wholeNumber(cooldownDays)&&Object.values(creationTemplates).every(template=>validCampaignMessageTemplate(template,mediaPolicy))&&!anyMediaPending&&rulesValid&&!saveBusy&&!savedId&&!saveUncertain;
  async function saveCampaign(){
    if(!canSave)return;
    const payload={
      name:campaignName.trim(),audience,...(startDate?{startDate}:{}),...(endDate?{endDate}:{}),sendingWindow:{startHour,endHour},
      templates:creationTemplates,
      variableDefaults,fallbackLanguage,participatingInstances:"all" as const,defaultDailyCap:Number(dailyCap),...parseLimits(limits)!,...(parsedOptOutPercent.value!==undefined?{optOutPausePercent:parsedOptOutPercent.value}:{}),...(followUpOf?{followUpOfCampaignId:followUpOf}:{}),
      routingRules:(["language","region"] as const).filter(rule=>!!ruleValues[rule].recipientValue.trim()).map(dimension=>({dimension,recipientValue:ruleValues[dimension].recipientValue.trim(),senderValue:ruleValues[dimension].senderValue.trim(),enforcement:routing[dimension]})),
      ...(Object.keys(optOutLines).length?{optOutLines}:{}),
      cooldownDays:Number(cooldownDays),optOutKeywords:parseOptOutKeywords(optOutKeywords),
    };
    setSaveBusy(true);setSaveError("");let created="";
    let writeStarted=false;
    try{
      if(!await confirmCampaignMediaReferences(Object.values(creationTemplates),mediaPolicy))throw new Error("Campaign media readback failed");
      writeStarted=true;created=await createCampaign(payload);
      if(!await confirmCampaignTemplates(created,payload))throw new Error("Template verification failed");
      setSavedId(created);await catalog.refetch();
    }catch(error){if(!writeStarted){setSaveUncertain(false);setSaveError(tr("Media references could not be verified. No campaign save was attempted; verify the files before saving.","לא ניתן לאמת את ההפניות למדיה. לא נעשה ניסיון לשמור את הקמפיין; אמתו את הקבצים לפני השמירה.","Οι αναφορές πολυμέσων δεν επαληθεύτηκαν. Δεν επιχειρήθηκε αποθήκευση καμπάνιας· επαληθεύστε τα αρχεία πριν αποθηκεύσετε."));return;}const status=(error as {response?:{status?:number}})?.response?.status;if(!created&&status===400){setSaveUncertain(false);setSaveError(tr("Campaign was not saved. Check that each opt-out line contains a configured response word and review the other fields.","הקמפיין לא נשמר. בדקו שבכל שורת הסרה יש מילת תגובה מוגדרת ובדקו את יתר השדות.","Η καμπάνια δεν αποθηκεύτηκε. Ελέγξτε ότι κάθε γραμμή εξαίρεσης περιέχει μια καθορισμένη λέξη απάντησης και ελέγξτε τα υπόλοιπα πεδία."));}else{setSaveUncertain(true);setSaveError(created?"Campaign "+created+" was created, but its saved templates could not be verified. Check the campaign before retrying.":"Save could not be confirmed. Check the campaign list before retrying to avoid duplicates.");}}
    finally{setSaveBusy(false);}
  }
  const [chosenStatsId,setStatsId]=useState("");
  const statsId=ids.includes(chosenStatsId)?chosenStatsId:ids[0]??"";
  const [older,setOlder]=useState<Record<string,CampaignMessage[]>>({});
  const [cursors,setCursors]=useState<Record<string,string|null>>({});
  const instances=useFetchInstances();
  const repliesKey=["campaign-replies",ids] as const;
  const replies=useQuery({queryKey:repliesKey,enabled:ids.length>0,retry:false,queryFn:async()=> (await Promise.all(ids.map(listCampaignReplies))).flat()});
  const rows=replies.data??[];
  const unreadInstances=(instances.data??[]).filter(i=>rows.some(r=>r.instanceId===i.id)).map(i=>({id:i.id,name:i.name})).sort((a,b)=>a.id.localeCompare(b.id));
  const unreadQuery=useQuery({queryKey:["campaign-unread",unreadInstances],enabled:unread&&unreadInstances.length>0,retry:false,queryFn:()=>campaignUnreadCounts(unreadInstances)});
  const unreadCount=(row:CampaignThread)=>/^\+[1-9]\d+$/.test(row.phone)?unreadQuery.data?.[row.instanceId]?.[row.phone.slice(1)+"@s.whatsapp.net"]:undefined;
  const visible=rows.filter(r=>(!repliedOnly||hasActualReply(r))&&matchesConversation(r,phoneSearch)&&(!statusFilter||conversationStatusKey(r)===statusFilter)&&(!campaign||r.campaignId===campaign)&&(!sender||r.instanceId===sender)&&(!language||r.language===language)&&(!waiting||(!r.optedOut&&hasActualReply(r)&&r.replies.at(-1)?.direction==="inbound"))&&(!unread||(unreadCount(r)??0)>0));
  const replyPageCount=Math.max(1,Math.ceil(visible.length/replyPageSize));
  const currentReplyPage=Math.min(replyPage,replyPageCount);
  const pageRows=visible.slice((currentReplyPage-1)*replyPageSize,currentReplyPage*replyPageSize);
  useEffect(()=>{if(replyPage>replyPageCount)setReplyPage(replyPageCount);},[replyPage,replyPageCount]);
  const changeReplyPage=(page:number)=>{setReplyPage(page);setSelected("");};
  const formatCount=(count:number)=>new Intl.NumberFormat(i18n.language).format(count);
  const repliedLabel=tr("Replied","התקבלה תשובה","Ελήφθη απάντηση");
  const unmarkedLabel=tr("Unmarked","טרם סומן","Χωρίς σήμανση");
  const threadStatusLabel=(row:CampaignThread)=>{
    const outcomeId=effectiveThreadOutcomeId(row);
    return outcomeId?outcomeStatusLabel(outcomeId,row.outcomeStatusName,tr):hasActualReply(row)?repliedLabel:unmarkedLabel;
  };
  const active=pageRows.find(r=>threadKey(r)===selected);
  // Do not leave an invisible selected recipient's composer active when live filters change.
  // Draft text and outcome edits remain keyed by conversation and are restored on reselection.
  useEffect(()=>{if(selected&&!active&&!replies.isFetching)setSelected("");},[selected,active,replies.isFetching]);
  // View-only categories use tagged keys, never a persisted status ID.
  const statusLabels=new Map<string,Set<string>>([
    [neutralReplyFilter,new Set([tr("Replied (no outcome)","התקבלה תשובה (ללא סטטוס טיפול)","Ελήφθη απάντηση (χωρίς αποτέλεσμα)")])],
    [unmarkedReplyFilter,new Set([tr("Unmarked (no reply)","טרם סומן (ללא תשובה)","Χωρίς σήμανση (χωρίς απάντηση)")])],
  ]);
  for(const row of rows) {
    const id=effectiveThreadOutcomeId(row);
    if((campaign&&row.campaignId!==campaign)||!id)continue;
    const key=outcomeFilterKey(id);
    const names=statusLabels.get(key)??new Set<string>();
    names.add(outcomeStatusLabel(id,row.outcomeStatusName,tr));
    statusLabels.set(key,names);
  }
  const followUpKey=outcomeFilterKey("needs-follow-up");
  if(!statusLabels.has(followUpKey))statusLabels.set(followUpKey,new Set([outcomeStatusLabel("needs-follow-up",undefined,tr)]));
  // Retain a selected operator status if the last matching conversation just moved to a different status.
  if(statusFilter.startsWith("outcome:")&&!statusLabels.has(statusFilter))statusLabels.set(statusFilter,new Set([statusFilterName||outcomeStatusLabel(statusFilter.slice("outcome:".length),undefined,tr)]));
  const instanceName=instances.data?.find(i=>i.id===active?.instanceId)?.name;
  const history=useQuery({queryKey:["campaign-history",selected],enabled:!!active,retry:false,queryFn:()=>campaignHistory(active!)});
  const statuses=useQuery({queryKey:["campaign-statuses",active?.campaignId],enabled:!!active,retry:false,queryFn:()=>campaignResults.statuses(active!.campaignId)});
  const outcomes=useQuery({queryKey:["campaign-outcomes",active?.campaignId,active?.phone],enabled:!!active,retry:false,queryFn:()=>campaignResults.outcome(active!.campaignId,active!.phone)});
  const stats=useQuery({queryKey:["campaign-stats",statsId],enabled:view==="statistics"&&!!statsId,retry:false,queryFn:()=>campaignResults.stats(statsId)});
  const timelineMax=(stats.data?.timeline??[]).reduce((max,day)=>Math.max(max,day.sent,day.replied,day.optedOut,day.successes),1);
  // A present, null effectiveCurrent intentionally suppresses a legacy auto
  // outcome. Only an older API omitting the property falls back to raw current.
  const current=outcomes.data&&Object.prototype.hasOwnProperty.call(outcomes.data,"effectiveCurrent")?outcomes.data.effectiveCurrent:outcomes.data?.current;
  const outcomeLabelPending=outcomes.data?.outcomeLabelPending===true||active?.outcomeLabelPending===true;
  const detailStatusId=outcomes.data?current?.statusId??null:active?effectiveThreadOutcomeId(active):null;
  const detailStatusName=detailStatusId?(statuses.data?.find(s=>s.id===detailStatusId)?.name??(active&&effectiveThreadOutcomeId(active)===detailStatusId?active.outcomeStatusName:undefined)):undefined;
  const [actor,setActor]=useState("");
  const [edits,setEdits]=useState<Record<string,{statusId:string;note:string}>>({});
  const edit=edits[selected]??{statusId:current?.statusId??"",note:current?.note??""};
  const label=(r:CampaignThread)=>instances.data?.find(i=>i.id===r.instanceId)?.name??r.instanceId;
  // Global suppression and sender-attributed internal tag are different facts.
  // Never claim a WhatsApp label/provider block or infer tag attribution from optedOut alone.
  const optOutBadges=(r:CampaignThread)=>r.optedOut?<span className="flex min-w-0 flex-wrap gap-1 text-xs">
    <span data-global-optout className="rounded border border-destructive bg-background px-2 py-1 font-medium text-foreground dark:border-red-400">{tr("Opted out","הוסר מרשימת התפוצה","Εξαίρεση")}</span>
    {r.optOutTagApplied===true?<span data-campaign-optout-recipient-tag="applied" className="rounded border bg-muted/40 px-2 py-1 text-foreground">{tr("Campaign opt-out tag (internal)","תג הסרה מקמפיין (פנימי)","Ετικέτα εξαίρεσης καμπάνιας (εσωτερική)")}</span>:
      <span data-campaign-optout-recipient-tag={r.optOutTagApplied===false?"not-attributed":"unavailable"} className="rounded border px-2 py-1 text-muted-foreground">{r.optOutTagApplied===false?
        tr("Internal tag not attributed to this sender","תג פנימי לא משויך למספר שולח זה","Η εσωτερική ετικέτα δεν έχει συσχετιστεί με αυτόν τον αποστολέα"):
        tr("Internal tag status unavailable","מצב התג הפנימי אינו זמין","Η κατάσταση της εσωτερικής ετικέτας δεν είναι διαθέσιμη")}</span>}
  </span>:null;
  const messages=mergeHistory([...(older[selected]??[]),...(history.data?.messages??[])],active?.replies??[]);
  const replyNotice=replyNotices[selected];
  const replyKnownAccepted=isKnownAcceptedReply(replyNotice);
  const replyBlocked=replyNotice?.kind==="uncertain"||(replyNotice?.kind==="rejected"&&
    (replyNotice.reason==="opted-out"||replyNotice.reason==="recipient-unverified"&&replyNotice.review!=="refreshed"));
  const replyCopy=replyNotice?replySendNoticeCopy(replyNotice,tr,formatCount):null;
  function setReplyNotice(key:string,notice?:ReplySendNotice){
    setReplyNotices(old=>{
      const next={...old};
      if(notice)next[key]=notice;else delete next[key];
      return next;
    });
  }
  useEffect(()=>{
    if(busy||!replyFocus.current)return;
    const pending=replyFocus.current;replyFocus.current=null;
    const focused=document.activeElement;
    if(view==="replies"&&pending.key===selected&&replyRef.current===pending.element&&pending.element.isConnected&&
      (focused===document.body||focused===pending.origin||focused===pending.element)){
      pending.element.focus({preventScroll:true});
      pending.element.setSelectionRange(pending.start,pending.end);
      pending.element.closest("[data-reply-composer]")?.scrollIntoView({block:"nearest"});
    }
  },[busy,selected,view]);

  // Read the original thread, not whichever conversation was selected after
  // a pending POST. A GET failure or absent receipt is never a transport retry.
  async function refreshReplyReadback(thread:CampaignThread,key:string,receipt?:CampaignReplyReceipt){
    const historyKey=["campaign-history",key] as const;
    await Promise.all([queryClient.cancelQueries({queryKey:repliesKey,exact:true}),
      queryClient.cancelQueries({queryKey:historyKey,exact:true})]);
    const [listResult,historyResult]=await Promise.allSettled([
      readCampaignReplies(thread.campaignId),campaignHistory(thread),
    ] as const);
    // Replace only the original campaign's rows in the aggregate reply
    // board. Unrelated campaigns need not succeed to verify this receipt.
    if(listResult.status==="fulfilled")queryClient.setQueryData<CampaignThread[]>(repliesKey,old=>
      ids.flatMap(id=>id===thread.campaignId?listResult.value:(old??[]).filter(row=>row.campaignId===id)));
    if(historyResult.status==="fulfilled")queryClient.setQueryData(historyKey,historyResult.value);
    if(listResult.status!=="fulfilled"||historyResult.status!=="fulfilled")return {refreshed:false,found:false};
    if(!receipt)return {refreshed:true,found:false};
    const recorded=listResult.value.find(row=>threadKey(row)===key)?.replies.some(message=>
      message.direction==="outbound"&&message.text===receipt.text&&
      (message.id===receipt.id||message.messageId===receipt.messageId));
    const archived=historyResult.value.messages.some(message=>
      message.direction==="outbound"&&message.id===receipt.messageId&&message.text===receipt.text);
    return {refreshed:true,found:!!recorded||archived};
  }
  async function send(){
    if(!active||active.optedOut||busy||replyLock.current||replyBlocked||!(drafts[selected]??"").trim())return;
    const key=selected;
    const thread=active;
    const draft=drafts[key];
    const composer=replyRef.current;
    const focus=composer?{key,element:composer,start:composer.selectionStart,end:composer.selectionEnd,origin:document.activeElement}:null;
    replyLock.current=true;setReplyWork({key,kind:"send"});setBusy(true);setError("");setReplyNotice(key);
    try{
      let receipt:CampaignReplyReceipt;
      try{
        receipt=await sendCampaignReply(thread,draft);
      }catch(error){
        const notice=classifyReplySendError(error);
        setReplyNotice(key,notice.kind==="uncertain"?{...notice,attemptedDraft:draft}:notice);
        replyFocus.current=focus;
        return;
      }
      // A validated 201 is written by the API only after recording the reply.
      // Keep any subsequent edit, never clear another thread or a newer draft.
      setDrafts(d=>d[key]===draft?{...d,[key]:""}:d);
      try{
        const readback=await refreshReplyReadback(thread,key,receipt);
        setReplyNotice(key,{kind:readback.refreshed&&readback.found?"recorded":"recorded-refresh",receipt});
      }catch{
        setReplyNotice(key,{kind:"recorded-refresh",receipt});
      }
    }finally{
      replyLock.current=false;setReplyWork(null);setBusy(false);
    }
  }
  async function refreshReply(){
    if(!active||!replyNotice||busy||replyLock.current)return;
    const key=selected;
    const thread=active;
    const notice=replyNotice;
    replyLock.current=true;setReplyWork({key,kind:"refresh"});setBusy(true);
    let readback={refreshed:false,found:false};
    try{
      readback=await refreshReplyReadback(thread,key,
        notice.kind==="recorded"||notice.kind==="recorded-refresh"?notice.receipt:undefined);
    }catch{/* The notice stays until actual readback or a verified manual check. */}
    finally{
      if(notice.kind==="uncertain"||notice.kind==="rejected")setReplyNotice(key,{...notice,review:readback.refreshed?"refreshed":"refresh-failed"});
      else if(notice.kind==="recorded"||notice.kind==="recorded-refresh")
        setReplyNotice(key,{kind:readback.refreshed&&readback.found?"recorded":"recorded-refresh",receipt:notice.receipt});
      replyLock.current=false;setReplyWork(null);setBusy(false);
    }
  }
  function allowReplyAfterVerifiedCheck(){
    if(!active||active.optedOut||busy||replyLock.current||replyKnownAccepted||replyNotice?.kind!=="uncertain"||replyNotice.review!=="refreshed")return;
    // Explicit operator confirmation only clears the local uncertainty hold.
    // It does not submit, enqueue, or infer that the server did not send.
    setReplyNotice(selected);
    replyRef.current?.focus({preventScroll:true});
  }
  function clearAcceptedReplyDraft(){
    if(busy||replyLock.current||!replyKnownAccepted||replyNotice?.kind!=="uncertain"||replyNotice.review!=="refreshed"||
      typeof replyNotice.attemptedDraft!=="string"||drafts[selected]!==replyNotice.attemptedDraft)return;
    const key=selected;
    const oldDraft=replyNotice.attemptedDraft;
    // Explicit discard of only the exact old accepted draft. This action
    // never sends or authorizes a replay of a possibly accepted message.
    setDrafts(d=>d[key]===oldDraft?{...d,[key]:""}:d);
    setReplyNotice(key);
    replyRef.current?.focus({preventScroll:true});
  }
  async function loadOlder(){
    if(!active||busy)return;
    const key=selected;const cursor=key in cursors?cursors[key]:history.data?.nextCursor;if(!cursor)return;setBusy(true);setError("");
    try{const result=await campaignHistory(active,cursor);setOlder(o=>({...o,[key]:[...(o[key]??[]),...result.messages]}));setCursors(c=>({...c,[key]:result.nextCursor}));}
    catch{setError(tr("Could not load older messages.","לא ניתן לטעון הודעות קודמות.","Δεν ήταν δυνατή η φόρτωση παλαιότερων μηνυμάτων."));}finally{setBusy(false);}
  }
  const canMark=!!active&&!outcomeLabelPending&&!!statuses.data?.some(s=>s.id===edit.statusId)&&!!actor.trim()&&!busy&&(edit.statusId!==current?.statusId||edit.note!==(current?.note??""));
  async function mark(){
    if(!active||!canMark)return;
    setBusy(true);setError("");
    let saved=false;
    try{
      await campaignResults.mark(active.campaignId,active.phone,edit.statusId,edit.note,actor.trim());
      saved=true;
      await outcomes.refetch();
      // Refresh only the changed campaign from the pure GET; do not initialize every other campaign again.
      await queryClient.cancelQueries({queryKey:repliesKey,exact:true});
      const fresh=await readCampaignReplies(active.campaignId);
      queryClient.setQueryData<CampaignThread[]>(repliesKey,previous=>ids.flatMap(id=>id===active.campaignId?fresh:(previous??[]).filter(row=>row.campaignId===id)));
      if(statsId===active.campaignId)await stats.refetch();
    }catch{setError(saved?tr("Outcome saved, but conversations could not be refreshed. Reload the replies before retrying.","התוצאה נשמרה אך לא ניתן לרענן את השיחות. טענו את התשובות לפני ניסיון נוסף.","Το αποτέλεσμα αποθηκεύτηκε, αλλά δεν ανανεώθηκαν οι συνομιλίες. Φορτώστε ξανά τις απαντήσεις πριν δοκιμάσετε."):tr("Could not save outcome.","לא ניתן לשמור את התוצאה.","Δεν ήταν δυνατή η αποθήκευση του αποτελέσματος."));}finally{setBusy(false);}
  }
  async function download(format:"csv"|"json"){
    setError("");try{await campaignResults.download(statsId,format);}catch{setError(tr("Export unavailable. Check the connection and try again.","הייצוא אינו זמין. בדקו את החיבור ונסו שוב.","Η εξαγωγή δεν είναι διαθέσιμη. Ελέγξτε τη σύνδεση και δοκιμάστε ξανά."));}
  }
  return <section dir={rtl?"rtl":"ltr"} className="mx-auto max-w-6xl space-y-4">
    <h1 className="text-xl font-semibold">{tr("Campaigns","קמפיינים","Καμπάνιες")}</h1>
    {catalog.isFetching?<p role="status">{tr("Loading campaigns…","טוען קמפיינים…","Φόρτωση καμπανιών…")}</p>:catalog.isError?<form className="flex flex-wrap items-end gap-2" onSubmit={e=>{e.preventDefault();const next=[...new Set(input.split(",").map(s=>s.trim()).filter(Boolean))];setIds(next);setStatsId(next[0]??"");setSelected("");}}>
      <label className="grid gap-1 text-sm">{tr("Campaign IDs","מזהי קמפיינים","Αναγνωριστικά καμπανιών")}<input className={field} value={input} onChange={e=>setInput(e.target.value)} placeholder="ID, ID…" /></label><Button type="submit">{tr("Load campaigns","טעינת קמפיינים","Φόρτωση καμπανιών")}</Button>
      <p className="text-xs text-muted-foreground">{tr("Campaign discovery unavailable. Enter known campaign IDs.","לא ניתן לאתר קמפיינים. הזינו מזהים ידועים.","Η αναζήτηση καμπανιών δεν είναι διαθέσιμη. Εισάγετε γνωστά αναγνωριστικά.")}</p>
    </form>:catalog.data?.length===0?<p role="status">{tr("No campaigns available.","אין קמפיינים זמינים.","Δεν υπάρχουν διαθέσιμες καμπάνιες.")}</p>:null}
    <nav className="grid min-w-0 grid-cols-3 gap-1 lg:grid-cols-6" aria-label={tr("Campaign views","תצוגות קמפיין","Προβολές καμπάνιας")}>
      {([
        ["manage", List, tr("Manage campaigns","ניהול קמפיינים","Διαχείριση καμπανιών"), tr("Campaigns","קמפיינים","Καμπάνιες")],
        ["replies", MessageCircle, tr("Replies","תשובות","Απαντήσεις"), tr("Replies","תשובות","Απαντήσεις")],
        ["statistics", BarChart3, tr("Statistics","סטטיסטיקה","Στατιστικά"), tr("Statistics","סטטיסטיקה","Στατιστικά")],
        ["create", Plus, tr("Create campaign","יצירת קמפיין","Δημιουργία καμπάνιας"), tr("New","חדש","Νέα")],
        ["preview", CalendarDays, tr("Planning preview","תצוגה מקדימה","Προεπισκόπηση προγραμματισμού"), tr("Planning","תכנון","Πλάνο")],
        ["retro", History, tr("Find sent messages","איתור הודעות שנשלחו","Εύρεση απεσταλμένων"), tr("Sent","נשלחו","Εστάλησαν")],
      ] as const).map(([id,Icon,label,short])=><Button key={id} type="button" className={"min-h-12 min-w-0 flex-col gap-1 px-1 py-1 text-[11px] leading-tight !transition-none "+(view===id?"bg-muted font-semibold text-foreground ring-1 ring-border":"")} title={label} aria-label={label} aria-current={view===id?"page":undefined} variant="outline" onClick={()=>setView(id)}><Icon aria-hidden="true" size={18}/><span className="max-w-full whitespace-normal text-center [overflow-wrap:anywhere]">{short}</span></Button>)}
    </nav>
    {error&&<p role="alert">{error}</p>}
    {view==="manage"?<ManageCampaigns campaigns={catalog.data??[]} onChanged={()=>{catalog.refetch();}} onShowReplies={id=>{setSelected("");setPhoneSearch("");setStatusFilter("");updateFilters({...emptyReplyFilters,campaign:id,repliedOnly:true});setView("replies");}}/>:view==="retro"?<RetroMatch campaigns={ids.map(id=>({id,name:catalog.data?.find(c=>c.id===id)?.name??id}))} onApproved={()=>{replies.refetch();}}/>:view==="preview"?<PlanningPreview campaigns={ids.map(id=>({id,name:catalog.data?.find(c=>c.id===id)?.name??id}))}/>:view==="create"?<section className="max-w-5xl space-y-4" aria-label={tr("Campaign creation draft","טיוטת קמפיין","Πρόχειρο καμπάνιας")}><h2 className="font-semibold">{tr("Campaign template draft","טיוטת תבנית קמפיין","Πρόχειρο προτύπου καμπάνιας")}</h2>{draftStorageError&&<p role="alert">{tr("Draft could not be saved in this browser; it may be lost on reload.","לא ניתן לשמור טיוטה בדפדפן זה; היא עלולה להימחק ברענון.","Δεν ήταν δυνατή η αποθήκευση του πρόχειρου· μπορεί να χαθεί κατά την ανανέωση.")}</p>}<p className="text-sm text-muted-foreground">{tr("Saving creates a campaign; it does not start sending.","השמירה יוצרת קמפיין ואינה מתחילה שליחה.","Η αποθήκευση δημιουργεί καμπάνια χωρίς να ξεκινήσει η αποστολή.")}</p><fieldset disabled={saveBusy||!!savedId||saveUncertain} className="space-y-4"><fieldset className="grid gap-3 rounded border p-3 sm:grid-cols-2"><legend>{tr("Sending schedule","לוח זמני שליחה","Πρόγραμμα αποστολής")}</legend><p className="text-sm sm:col-span-2">{tr("Dates and hours use each recipient’s time zone. End date is inclusive; Shabbat restrictions still apply.","התאריכים והשעות לפי אזור הזמן של כל נמען. תאריך הסיום נכלל; מגבלות שבת ממשיכות לחול.","Οι ημερομηνίες και ώρες ακολουθούν τη ζώνη κάθε παραλήπτη. Η ημερομηνία λήξης περιλαμβάνεται· ισχύουν οι περιορισμοί Σαββάτου.")}</p><label>{tr("Start date","תאריך התחלה","Ημερομηνία έναρξης")}<input type="date" className={field} value={startDate} onChange={e=>setStartDate(e.target.value)}/></label><label>{tr("End date","תאריך סיום","Ημερομηνία λήξης")}<input type="date" className={field} value={endDate} onChange={e=>setEndDate(e.target.value)}/></label><label>{tr("Start hour","שעת התחלה","Ώρα έναρξης")}<select className={field} value={startHour} onChange={e=>setStartHour(Number(e.target.value))}>{Array.from({length:24},(_,n)=><option key={n} value={n}>{String(n).padStart(2,"0")}:00</option>)}</select></label><label>{tr("End hour","שעת סיום","Ώρα λήξης")}<select className={field} value={endHour} onChange={e=>setEndHour(Number(e.target.value))}>{Array.from({length:24},(_,i)=><option key={i+1} value={i+1}>{String(i+1).padStart(2,"0")}:00</option>)}</select></label>{((startDate&&endDate&&startDate>endDate)||startHour>=endHour)&&<p role="alert">{tr("Check the start and end of the schedule.","בדקו את התחלת וסיום לוח הזמנים.","Ελέγξτε την έναρξη και τη λήξη του προγράμματος.")}</p>}</fieldset><div className="grid gap-3 sm:grid-cols-2"><label className="grid gap-1 text-sm">{tr("Campaign name","שם הקמפיין","Όνομα καμπάνιας")}<input className={field} value={campaignName} onChange={e=>setCampaignName(e.target.value)}/></label><label className="grid gap-1 text-sm">{tr("Daily cap per number","מכסה יומית למספר","Ημερήσιο όριο ανά αριθμό")}<input className={field} type="number" min={0} step={1} value={dailyCap} onChange={e=>setDailyCap(e.target.value)}/></label><CampaignOptOutThresholdField value={optOutPercent} onChange={setOptOutPercent}/><label className="grid gap-1 text-sm">{tr("Follow-up to campaign (optional)","המשך לקמפיין (רשות)","Συνέχεια καμπάνιας (προαιρετικό)")}<select className={field} value={followUpOf} onChange={e=>setFollowUpOf(e.target.value)}><option value="">{tr("Not a follow-up","לא הודעת המשך","Όχι συνέχεια")}</option>{(catalog.data??[]).map(c=><option key={c.id} value={c.id}>{c.name??c.id}</option>)}</select></label></div><p className="text-sm text-muted-foreground">{tr("A follow-up is held when the parent send or reply evidence is unavailable.","הודעת המשך מושהית כשאין מידע מספיק על השליחה הקודמת או התשובה.","Η συνέχεια αναμένει όταν δεν υπάρχουν επαρκή στοιχεία αποστολής ή απάντησης.")}</p><div className="grid gap-3 sm:grid-cols-2"><label className="grid gap-1 text-sm">{tr("Template language","שפת התבנית","Γλώσσα προτύπου")}<select className={field} value={templateLanguage} disabled={anyMediaPending} onChange={e=>setTemplateLanguage(e.target.value)}>{Object.keys(templates).map(code=><option key={code} value={code}>{code}</option>)}</select></label><label className="grid gap-1 text-sm">{tr("Fallback language","שפת גיבוי","Εναλλακτική γλώσσα")}<select className={field} value={fallbackLanguage} onChange={e=>setFallbackLanguage(e.target.value)}>{Object.keys(templates).map(code=><option key={code} value={code}>{code}</option>)}</select></label></div><div className="flex flex-wrap items-end gap-2"><label className="grid gap-1 text-sm">{tr("Add language code","הוספת קוד שפה","Προσθήκη κωδικού γλώσσας")}<input className={field} dir="ltr" value={newLanguage} placeholder="he" onChange={e=>setNewLanguage(e.target.value)}/></label><Button type="button" disabled={!canAddLanguage||anyMediaPending} onClick={addLanguage}>{tr("Add language","הוספת שפה","Προσθήκη γλώσσας")}</Button><Button type="button" variant="outline" disabled={Object.keys(templates).length<=1||anyMediaPending} onClick={removeLanguage}>{tr("Remove language","הסרת שפה","Αφαίρεση γλώσσας")} {templateLanguage}</Button></div><CampaignMediaFields key={"media:"+templateLanguage} language={templateLanguage} template={creationTemplate} policy={mediaPolicy} policyLoading={mediaPolicyQuery.loading} reviewScope={savedId} reviewDisabled={saveBusy} onSelection={changeCreationMedia} onPending={pending=>updateMediaPending(templateLanguage,pending)}/>{anyMediaPending&&<p role="status" className="text-sm">{tr("Upload and verify the selected file, or cancel the file selection, before switching languages or saving.","העלו ואמתו את הקובץ שנבחר, או בטלו את הבחירה, לפני מעבר שפה או שמירה.","Μεταφορτώστε και επαληθεύστε το επιλεγμένο αρχείο ή ακυρώστε την επιλογή πριν αλλάξετε γλώσσα ή αποθηκεύσετε.")}</p>}<div className="grid items-start gap-4 lg:grid-cols-2"><label className="grid gap-1 text-sm">{creationMediaCaption?tr("Caption","כיתוב","Λεζάντα"):tr("Message template","תבנית הודעה","Πρότυπο μηνύματος")}<textarea ref={templateRef} aria-label={creationMediaCaption?tr("Caption","כיתוב","Λεζάντα"):tr("Message template","תבנית הודעה","Πρότυπο μηνύματος")} maxLength={creationMediaCaption?campaignMediaCaptionLimit:undefined} data-composer-key={"template:"+templateLanguage} className={field} dir="auto" lang={templateLanguage} rows={4} value={creationDraft.text} onSelect={e=>rememberSelection("template:"+templateLanguage,e.currentTarget)} onChange={e=>setTemplates(previous=>({...previous,[templateLanguage]:e.target.value}))}/></label><CampaignOptOutLineField language={templateLanguage} value={shownOptOutLine} defaultUnavailable={optOutDefaults.isError&&!Object.prototype.hasOwnProperty.call(optOutLines,templateLanguage)} onChange={value=>setOptOutLines(previous=>({...previous,[templateLanguage]:value}))}/><aside aria-label={tr("Message preview","תצוגת הודעה","Προεπισκόπηση μηνύματος")} className="rounded-xl border bg-muted/40 p-4"><h3 className="mb-3 text-sm font-medium">{tr("Message preview","תצוגה מקדימה של ההודעה","Προεπισκόπηση μηνύματος")}</h3><div className="ms-auto max-w-[85%] rounded-2xl rounded-tr-sm bg-emerald-100 p-3 text-sm text-slate-950 shadow-sm" dir="auto" lang={templateLanguage}><CampaignMediaPreview template={creationTemplate} policy={mediaPolicy}/><p dir="auto" className="whitespace-pre-wrap break-words">{previewBody||tr("Your message will appear here.","ההודעה תופיע כאן.","Το μήνυμά σας θα εμφανιστεί εδώ.")}</p>{previewLine&&<p dir="auto" className="whitespace-pre-wrap break-words">{previewLine}</p>}{creationMessageType==="text"&&(templateButtons[templateLanguage]??[]).map(button=><div key={button.id} className="mt-2 border-t border-emerald-300 pt-2 text-center">{renderDraftPreview(button.label)}</div>)}{creationMessageType==="text"&&creationTemplate.list&&<CampaignListPreview value={creationTemplate.list} render={renderDraftPreview}/>}</div><p className="mt-2 text-xs text-muted-foreground">{tr("Sample preview. The server resolves actual recipient and sender values.","תצוגה לדוגמה. השרת קובע את ערכי הנמען והשולח בפועל.","Ενδεικτική προεπισκόπηση. Ο διακομιστής προσδιορίζει τις πραγματικές τιμές παραλήπτη και αποστολέα.")}</p></aside></div>{creationMediaCaption&&(creationDraft.text.length>campaignMediaCaptionLimit||mediaCaptionPreviewLength(previewBody,previewLine)>campaignMediaCaptionLimit)&&<p role="alert" className="text-sm">{tr("This media caption or its rendered sample including the opt-out line exceeds 1024 characters. Shorten it before delivery; the server checks each actual recipient.","כיתוב המדיה או התצוגה לדוגמה כולל שורת ההסרה חורגים מ־1024 תווים. קצרו לפני שליחה; השרת בודק כל נמען בפועל.","Η λεζάντα ή το ενδεικτικό αποτέλεσμα μαζί με τη γραμμή εξαίρεσης υπερβαίνει τους 1024 χαρακτήρες. Συντομεύστε πριν την παράδοση· ο διακομιστής ελέγχει κάθε παραλήπτη.")}</p>}<LinkPreviewOption languageCode={templateLanguage} value={templatePreviews[templateLanguage]} hasButtons={(templateButtons[templateLanguage]?.length??0)>0||!!templateLists[templateLanguage]} messageType={creationMessageType} onChange={value=>setTemplatePreviews(previous=>({...previous,[templateLanguage]:value}))}/>{creationMessageType==="text"&&<>{!templateLists[templateLanguage]&&<CampaignButtons key={"buttons:"+templateLanguage} language={templateLanguage} buttons={templateButtons[templateLanguage]??[]} onChange={buttons=>setTemplateButtons(previous=>({...previous,[templateLanguage]:buttons}))}/>}<CampaignListFields language={templateLanguage} value={templateLists[templateLanguage]} disabled={(templateButtons[templateLanguage]?.length??0)>0} onChange={list=>{setTemplateLists(previous=>({...previous,[templateLanguage]:list}));if(list)setTemplatePreviews(previous=>({...previous,[templateLanguage]:false}));}}/></> }{variableFields.isError&&<div role="alert">{tr("Could not load database fields:","לא ניתן לטעון שדות ממסד הנתונים:","Δεν ήταν δυνατή η φόρτωση πεδίων βάσης δεδομένων:")} {tr("Request failed","הבקשה נכשלה","Το αίτημα απέτυχε")} <Button type="button" onClick={()=>variableFields.refetch()}>{tr("Retry database fields","נסה שוב לטעון שדות","Δοκιμή ξανά για τα πεδία")}</Button></div>}<CampaignVariablePicker key={"variables:"+templateLanguage} catalog={variableFields.data?{available:true,fields:[...recipientVariables,...advancedVariables].map(key=>({key,label:variableLabel(key,i18n.language)+" · "+variableExample(key,i18n.language)}))}:{available:false}} draft={creationDraft} onInsert={insertTemplateVariable}/><CampaignLimits value={limits} onChange={setLimits}/><fieldset className="space-y-3 rounded-lg border p-4"><legend className="px-1 font-semibold">{tr("Distribution rules","כללי חלוקה","Κανόνες κατανομής")}</legend><p className="text-sm text-muted-foreground">{tr("Prefer matching numbers when available, or require a match. Existing conversation assignments and number eligibility remain subject to server rules.","ניתן להעדיף מספר תואם או לחייב התאמה. שיוכי שיחות קיימים וזכאות המספרים כפופים לכללי השרת.","Επιλέξτε προτίμηση ή υποχρεωτική αντιστοίχιση. Οι υπάρχουσες αναθέσεις και η επιλεξιμότητα ακολουθούν τους κανόνες του διακομιστή.")}</p>{(["language","region"] as const).map(rule=><label key={rule} className="grid gap-1 text-sm">{rule==="language"?tr("Language matching","התאמת שפה","Αντιστοίχιση γλώσσας"):tr("Region matching","התאמת אזור","Αντιστοίχιση περιοχής")}<select className={field} value={routing[rule]} onChange={e=>setRouting(previous=>({...previous,[rule]:e.target.value==="mandatory"?"mandatory":"prefer"}))}><option value="prefer">{tr("Prefer match","העדפת התאמה","Προτίμηση αντιστοίχισης")}</option><option value="mandatory">{tr("Require match","חובת התאמה","Υποχρεωτική αντιστοίχιση")}</option></select></label>)}<p className="text-sm text-muted-foreground">{tr("Optional: enter both values to add a matching rule. Empty pairs create no rule.","אפשר להזין את שני הערכים להוספת כלל התאמה. זוג ריק לא ייצור כלל.","Προαιρετικά εισάγετε και τις δύο τιμές για κανόνα αντιστοίχισης. Κενό ζεύγος δεν δημιουργεί κανόνα.")}</p>{(["language","region"] as const).map(rule=><div key={rule} className="grid gap-2 sm:grid-cols-2">{(["recipientValue","senderValue"] as const).map(part=><label key={part} className="grid gap-1 text-sm">{part==="recipientValue"?(rule==="language"?tr("Recipient language","שפת הנמען","Γλώσσα παραλήπτη"):tr("Recipient region","אזור הנמען","Περιοχή παραλήπτη")):(rule==="language"?tr("Sender language","שפת השולח","Γλώσσα αποστολέα"):tr("Sender region","אזור השולח","Περιοχή αποστολέα"))}<input className={field} dir="ltr" value={ruleValues[rule][part]} onChange={e=>{const value=e.target.value;setRuleValues(old=>({...old,[rule]:{...old[rule],[part]:value}}));}}/></label>)}</div>)}{!rulesValid&&<p role="alert">{tr("Enter both recipient and sender values for each rule.","הזינו ערכי נמען ושולח לכל כלל.","Εισάγετε τιμές παραλήπτη και αποστολέα για κάθε κανόνα.")}</p>}</fieldset><fieldset className="space-y-3 rounded-lg border p-4"><legend className="px-1 font-semibold">{tr("Audience sources","מקורות קהל","Πηγές κοινού")}</legend>{(["imported","contacts"] as const).map(source=><label key={source} className="flex items-center gap-2 text-sm"><input type="checkbox" checked={audience.sources.includes(source)} disabled={audience.sources.length===1&&audience.sources.includes(source)} onChange={e=>{const checked=e.target.checked;setAudience(previous=>({...previous,sources:checked?[...previous.sources,source]:previous.sources.filter(item=>item!==source)}));}}/>{source==="imported"?tr("Imported recipient list","רשימת נמענים מיובאת","Εισαγόμενη λίστα παραληπτών"):tr("Existing contacts and chats","אנשי קשר ושיחות קיימים","Υπάρχουσες επαφές και συνομιλίες")}</label>)}{audience.sources.length===2&&<label className="grid gap-1 text-sm">{tr("Combine sources","שילוב מקורות","Συνδυασμός πηγών")}<select className={field} value={audience.combine} onChange={e=>setAudience(previous=>({...previous,combine:e.target.value==="AND"?"AND":"OR"}))}><option value="OR">{tr("Either source (OR)","אחד המקורות (OR)","Οποιαδήποτε πηγή (OR)")}</option><option value="AND">{tr("Both sources (AND)","שני המקורות (AND)","Και οι δύο πηγές (AND)")}</option></select></label>}<p className="text-sm text-muted-foreground">{tr("Source selection does not import or assign recipients.","בחירת המקור אינה מייבאת או משייכת נמענים.","Η επιλογή πηγής δεν εισάγει ούτε αναθέτει παραλήπτες.")}</p></fieldset><fieldset className="space-y-3 rounded-lg border p-4"><legend className="px-1 font-semibold">{tr("Recipient safety","בטיחות נמענים","Ασφάλεια παραληπτών")}</legend><CampaignOptOutKeywordsField language={templateLanguage} value={optOutKeywords[templateLanguage]??""} defaultKeyword={optOutDefault(optOutDefaults.data,templateLanguage,fallbackLanguage)?.keyword} onChange={value=>setOptOutKeywords(previous=>({...previous,[templateLanguage]:value}))}/><label className="grid gap-1 text-sm">{tr("Cross-campaign cooldown (days)","השהיה בין קמפיינים (ימים)","Αναμονή μεταξύ καμπανιών (ημέρες)")}<input className={field} type="number" min={0} step={1} value={cooldownDays} aria-invalid={cooldownDays!==""&&(!Number.isSafeInteger(Number(cooldownDays))||Number(cooldownDays)<0)} onChange={e=>setCooldownDays(e.target.value)}/></label>{cooldownDays!==""&&(!Number.isSafeInteger(Number(cooldownDays))||Number(cooldownDays)<0)&&<p role="alert">{tr("Enter a nonnegative whole number of days.","הזינו מספר שלם לא שלילי של ימים.","Εισάγετε μη αρνητικό ακέραιο αριθμό ημερών.")}</p>}<p className="text-sm text-muted-foreground">{tr("No messages are sent when these settings are saved.","שמירת ההגדרות אינה שולחת הודעות.","Η αποθήκευση αυτών των ρυθμίσεων δεν στέλνει μηνύματα.")}</p></fieldset></fieldset><Button type="button" disabled={!canSave} onClick={saveCampaign}>{tr("Save campaign","שמירת קמפיין","Αποθήκευση καμπάνιας")}</Button>{!canSave&&!saveBusy&&!savedId&&!saveUncertain&&<p className="text-sm text-muted-foreground">{tr("Enter a name, daily cap, cooldown and text for each language; complete both sides of any routing rule.","הזינו שם, מכסה יומית, השהיה וטקסט לכל שפה; השלימו את שני צדי כל כלל ניתוב.","Εισάγετε όνομα, ημερήσιο όριο, αναμονή και κείμενο ανά γλώσσα· συμπληρώστε και τις δύο πλευρές κάθε κανόνα.")}</p>}{saveBusy&&<p role="status">{tr("Saving campaign…","שומר קמפיין…","Αποθήκευση καμπάνιας…")}</p>}{savedId&&<p role="status">{tr("Campaign saved and templates verified:","הקמפיין נשמר והתבניות אומתו:","Η καμπάνια αποθηκεύτηκε και τα πρότυπα επαληθεύτηκαν:")} <bdi dir="ltr">{savedId}</bdi>. {tr("Sending has not started.","השליחה טרם התחילה.","Η αποστολή δεν έχει ξεκινήσει.")}{hasCampaignMediaTemplate(creationTemplates)&&mediaPolicy?.dispatchAvailable!==true&&<> {tr("Media campaign sending is not enabled. This is a saved draft only.","שליחת קמפיין מדיה אינה מופעלת. זו טיוטה שמורה בלבד.","Η αποστολή καμπάνιας πολυμέσων δεν είναι ενεργή. Αυτό είναι μόνο αποθηκευμένο πρόχειρο.")}</>}</p>}{saveError&&<p role="alert">{saveError}</p>}</section>:view==="replies"?<div className="grid min-w-0 gap-4 xl:grid-cols-[minmax(240px,320px)_minmax(0,1fr)]">
      <aside className={selected?"hidden xl:block":"block"} aria-label={tr("Campaign conversations","שיחות קמפיין","Συνομιλίες καμπάνιας")}>
        <fieldset className="mb-2 min-w-0 space-y-1">
          <legend className="sr-only">{tr("Conversation filter","סינון שיחות","Φίλτρο συνομιλιών")}</legend>
          <div className="grid min-w-0 grid-cols-2 gap-2">
            <label className={"flex min-h-11 cursor-pointer items-center gap-2 rounded-md border p-2 text-sm "+(!repliedOnly?"bg-muted font-medium ring-1 ring-border":"")}><input type="radio" name="campaign-conversation-replies" checked={!repliedOnly} onChange={()=>updateFilters({...filters,repliedOnly:false})}/> {tr("All","הכול","Όλες")}</label>
            <label className={"flex min-h-11 cursor-pointer items-center gap-2 rounded-md border p-2 text-sm "+(repliedOnly?"bg-muted font-medium ring-1 ring-border":"")}><input type="radio" name="campaign-conversation-replies" checked={repliedOnly} onChange={()=>updateFilters({...filters,repliedOnly:true})}/> {tr("With replies","עם תשובות","Με απαντήσεις")}</label>
          </div>
          <p className="text-xs text-muted-foreground">{tr("At least one incoming reply, including answered conversations and opt-out replies.","לפחות תשובה נכנסת אחת, גם בשיחות שכבר נענו וגם בבקשות הסרה.","Τουλάχιστον μία εισερχόμενη απάντηση, ακόμη και αν έχει απαντηθεί ή αφορά εξαίρεση.")}</p>
        </fieldset>
        <div className="grid min-w-0 grid-cols-2 gap-2">
          <label className="grid min-w-0 gap-1 text-sm">{tr("Campaign","קמפיין","Καμπάνια")}<select aria-label={tr("Campaign","קמפיין","Καμπάνια")} className={field+" w-full min-h-11"} value={campaign} onChange={e=>updateFilters({...filters,campaign:e.target.value})}><option value="">{tr("All campaigns","כל הקמפיינים","Όλες οι καμπάνιες")}</option>{campaign&&!ids.includes(campaign)&&<option value={campaign}>{campaign} {tr("(unavailable)","(לא זמין)","(μη διαθέσιμο)")}</option>}{ids.map(id=><option key={id} value={id}>{catalog.data?.find(c=>c.id===id)?.name??id}</option>)}</select></label>
          <label className="grid min-w-0 gap-1 text-sm">{tr("Sending number","מספר שולח","Αριθμός αποστολής")}<select aria-label={tr("Sending number","מספר שולח","Αριθμός αποστολής")} className={field+" w-full min-h-11"} value={sender} onChange={e=>updateFilters({...filters,sender:e.target.value})}><option value="">{tr("All numbers","כל המספרים","Όλοι οι αριθμοί")}</option>{sender&&!rows.some(r=>r.instanceId===sender)&&<option value={sender}>{sender} {tr("(unavailable)","(לא זמין)","(μη διαθέσιμο)")}</option>}{[...new Set(rows.map(r=>r.instanceId))].map(id=><option key={id} value={id}>{instances.data?.find(i=>i.id===id)?.name??id}</option>)}</select></label>
          <label className="grid min-w-0 gap-1 text-sm">{tr("Language","שפה","Γλώσσα")}<select aria-label={tr("Language","שפה","Γλώσσα")} className={field+" w-full min-h-11"} value={language} onChange={e=>updateFilters({...filters,language:e.target.value})}><option value="">{tr("All languages","כל השפות","Όλες οι γλώσσες")}</option>{language&&!rows.some(r=>r.language===language)&&<option value={language}>{language} {tr("(unavailable)","(לא זמין)","(μη διαθέσιμο)")}</option>}{[...new Set(rows.map(r=>r.language))].map(l=><option key={l}>{l}</option>)}</select></label>
          <label className="grid min-w-0 gap-1 text-sm">{tr("Search phone or name","חיפוש שם או מספר טלפון","Αναζήτηση ονόματος ή τηλεφώνου")}<input type="search" className={field+" w-full min-h-11"} value={phoneSearch} onChange={event=>{setPhoneSearch(event.target.value);setReplyPage(1);}} /></label>
          <label className="col-span-2 grid min-w-0 gap-1 text-sm">{tr("Status","סטטוס","Κατάσταση")}<select aria-label={tr("Status","סטטוס","Κατάσταση")} className={field+" w-full min-h-11"} value={statusFilter} onChange={event=>{setStatusFilter(event.target.value);setStatusFilterName(event.target.selectedOptions[0]?.textContent??"");setReplyPage(1);}}><option value="">{tr("All statuses","כל הסטטוסים","Όλες οι καταστάσεις")}</option>{[...statusLabels].map(([value,names])=><option key={value} value={value}>{[...names].join(" / ")}</option>)}</select></label>
          <label className="flex min-h-11 items-center gap-2 rounded-md border px-3 text-sm"><input type="checkbox" checked={unread} onChange={e=>updateFilters({...filters,unread:e.target.checked})}/> {tr("Unread","לא נקראו","Μη αναγνωσμένα")}</label>
          <label className="flex min-h-11 items-center gap-2 rounded-md border px-3 text-sm"><input type="checkbox" checked={waiting} onChange={e=>updateFilters({...filters,waiting:e.target.checked})}/> {tr("Last message: incoming (not opted out)","הודעה אחרונה: נכנסת (ללא הסרה)","Τελευταίο μήνυμα: εισερχόμενο (χωρίς εξαίρεση)")}</label>
        </div>
        {(campaign||sender||language||waiting||unread||repliedOnly||phoneSearch||statusFilter)&&visible.length>0&&<Button variant="outline" onClick={()=>{setPhoneSearch("");setStatusFilter("");updateFilters({...emptyReplyFilters});}}>{tr("Clear filters","ניקוי סינון","Εκκαθάριση φίλτρων")}</Button>}
        {unread&&<div className="my-2 space-y-1 text-xs text-muted-foreground">
          <p>{tr("Unread counts are for the whole chat. Opening a conversation here does not mark it read.","מספר ההודעות שלא נקראו מתייחס לכל השיחה. פתיחת השיחה כאן אינה מסמנת אותה כנקראה.","Οι μη αναγνωσμένες μετρήσεις αφορούν ολόκληρη τη συνομιλία. Το άνοιγμά της εδώ δεν τη σημειώνει ως αναγνωσμένη.")}</p>
          {unreadQuery.isFetching?<p role="status">{tr("Loading unread counts…","טוען נתוני הודעות שלא נקראו…","Φόρτωση μετρήσεων μη αναγνωσμένων…")}</p>:rows.some(r=>unreadCount(r)===undefined)?<p role="status">{tr("Unread status is unavailable for some conversations; they are excluded from this filter.","נתוני הודעות שלא נקראו אינם זמינים בחלק מהשיחות; הן אינן מוצגות בסינון זה.","Η κατάσταση μη αναγνωσμένων δεν είναι διαθέσιμη για ορισμένες συνομιλίες· εξαιρούνται από αυτό το φίλτρο.")}</p>:null}
          <Button type="button" variant="outline" disabled={unreadQuery.isFetching||unreadInstances.length===0} onClick={()=>unreadQuery.refetch()}>{tr("Refresh unread counts","רענון נתוני הודעות שלא נקראו","Ανανέωση μετρήσεων μη αναγνωσμένων")}</Button>
        </div>}
        {!replies.isFetching&&!replies.isError&&<div className="my-2 space-y-1">
          <p role="status" aria-live="polite" className="text-sm text-muted-foreground">{tr(`${formatCount(visible.length)} of ${formatCount(rows.length)} conversations`,`${formatCount(visible.length)} מתוך ${formatCount(rows.length)} שיחות`,`${formatCount(visible.length)} από ${formatCount(rows.length)} συνομιλίες`)}</p>
          {replyPageCount>1&&<nav aria-label={tr("Conversation pages","עמודי שיחות","Σελίδες συνομιλιών")} className="flex min-w-0 flex-wrap items-center justify-between gap-1">
            <Button type="button" variant="outline" className="min-h-11 min-w-11 px-2" disabled={currentReplyPage===1} onClick={()=>changeReplyPage(currentReplyPage-1)}>{tr("Previous","הקודם","Προηγούμενη")}</Button>
            <small>{tr(`Page ${formatCount(currentReplyPage)} of ${formatCount(replyPageCount)}`,`עמוד ${formatCount(currentReplyPage)} מתוך ${formatCount(replyPageCount)}`,`Σελίδα ${formatCount(currentReplyPage)} από ${formatCount(replyPageCount)}`)}</small>
            <Button type="button" variant="outline" className="min-h-11 min-w-11 px-2" disabled={currentReplyPage===replyPageCount} onClick={()=>changeReplyPage(currentReplyPage+1)}>{tr("Next","הבא","Επόμενη")}</Button>
          </nav>}
        </div>}
        {replies.isFetching?<p role="status">{tr("Loading conversations…","טוען שיחות…","Φόρτωση συνομιλιών…")}</p>:replies.isError?<><p role="alert">{tr("Could not load conversations.","לא ניתן לטעון שיחות.","Δεν ήταν δυνατή η φόρτωση συνομιλιών.")}</p><Button onClick={()=>replies.refetch()}>{tr("Retry","נסה שוב","Δοκιμή ξανά")}</Button></>:!visible.length?<div className="rounded-lg border border-dashed p-4 text-sm text-muted-foreground" role="status">{rows.length?tr("No conversations match your filters.","אין שיחות התואמות לסינון.","Καμία συνομιλία δεν ταιριάζει στα φίλτρα.") :tr("No campaign conversations.","אין שיחות בקמפיינים.","Δεν υπάρχουν συνομιλίες καμπάνιας.")}{rows.length>0&&<div className="mt-2"><Button variant="outline" onClick={()=>{setPhoneSearch("");setStatusFilter("");updateFilters({...emptyReplyFilters});}}>{tr("Clear filters","ניקוי סינון","Εκκαθάριση φίλτρων")}</Button></div>}</div>:pageRows.map(r=><button key={threadKey(r)} className="block w-full rounded border p-3 text-start" aria-pressed={selected===threadKey(r)} onClick={()=>setSelected(threadKey(r))}><span className="flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-1">{r.name&&<bdi dir="auto" className="break-words">{r.name}</bdi>}<bdi dir="ltr" className="whitespace-nowrap">{r.phone}</bdi></span><p className="text-xs">{label(r)} · {r.language} · {catalog.data?.find(item=>item.id===r.campaignId)?.name??r.campaignId}</p><p dir="auto">{r.replies.at(-1)?.text.split(/(\+\d[\d -]{5,}\d)/g).map((part,index)=>part.startsWith("+")?<bdi key={index} dir="ltr">{part}</bdi>:part)}</p><p className={"text-xs "+(effectiveThreadOutcomeId(r)?"font-medium":"text-muted-foreground")}>{threadStatusLabel(r)}</p>{r.outcomeLabelPending&&<p className="text-xs text-muted-foreground">{tr("Outcome label pending","עדכון תווית הסטטוס ממתין","Εκκρεμεί ενημέρωση ετικέτας αποτελέσματος")}</p>}{r.replyEvidence==="activity"&&<p className="text-xs text-muted-foreground">{tr("Recipient wrote after the campaign send; source campaign not confirmed.","הנמען כתב לאחר שליחת הקמפיין; לא ניתן לשייך את התשובה לקמפיין מסוים.","Ο παραλήπτης έγραψε μετά την αποστολή· δεν έχει επιβεβαιωθεί σε ποια καμπάνια απάντησε.")}</p>}{optOutBadges(r)}</button>)}
      </aside>
      <article className={active?"min-w-0 space-y-3 rounded border p-3":"hidden rounded border p-3 xl:block"} aria-label={tr("Selected conversation","השיחה שנבחרה","Επιλεγμένη συνομιλία")} onKeyDown={e=>{if(e.key==="Escape"&&!e.nativeEvent.isComposing)setSelected("");}}>
        {!active?<div className="flex min-h-40 items-center justify-center p-4 text-center text-sm text-muted-foreground"><p>{replies.isFetching?tr("Loading conversations…","טוען שיחות…","Φόρτωση συνομιλιών…"):replies.isError?tr("Conversations unavailable.","השיחות אינן זמינות.","Οι συνομιλίες δεν είναι διαθέσιμες."):!visible.length?tr("No conversations to display.","אין שיחות להצגה.","Δεν υπάρχουν συνομιλίες για εμφάνιση."):tr("Choose a conversation.","בחרו שיחה.","Επιλέξτε συνομιλία.")}</p></div>:<>
          <header className="flex flex-wrap items-center gap-2"><Button variant="outline" onClick={()=>setSelected("")}>{tr("Back","חזרה","Πίσω")}</Button>{active.name&&<bdi dir="auto" className="font-semibold break-words">{active.name}</bdi>}<bdi dir="ltr" className="font-semibold">{active.phone}</bdi><span>{label(active)}</span>{optOutBadges(active)}{detailStatusId?<span style={{borderInlineStart:"4px solid "+(statuses.data?.find(s=>s.id===detailStatusId)?.color??"currentColor"),paddingInlineStart:6}}>{outcomeStatusLabel(detailStatusId,detailStatusName,tr)}</span>:<span className="rounded border bg-muted/40 px-2 py-1 text-xs">{hasActualReply(active)?repliedLabel:unmarkedLabel}</span>}</header>
          {outcomeLabelPending&&<p role="status" className="text-sm text-muted-foreground">{tr("A previous outcome label update is pending. Reconcile it before saving another outcome.","עדכון תווית הסטטוס הקודם עדיין ממתין. יש להשלים את ההתאמה לפני שמירת סטטוס נוסף.","Εκκρεμεί προηγούμενη ενημέρωση ετικέτας αποτελέσματος. Πρέπει να συμφωνηθεί πριν αποθηκευτεί νέο αποτέλεσμα.")}</p>}
          {statuses.isFetching||outcomes.isFetching?<p role="status">{tr("Loading outcomes…","טוען תוצאות…","Φόρτωση αποτελεσμάτων…")}</p>:statuses.isError||outcomes.isError?<><p role="alert">{unavailable}</p><Button type="button" onClick={()=>{statuses.refetch();outcomes.refetch();}}>{tr("Retry outcomes","נסה שוב לטעון תוצאות","Δοκιμή ξανά για τα αποτελέσματα")}</Button></>:outcomes.data&&Array.isArray(statuses.data)?<div className="grid min-w-0 grid-cols-1 gap-2 sm:grid-cols-2">
            <label className="grid min-w-0 gap-1 text-sm">{tr("Outcome status","סטטוס טיפול","Κατάσταση αποτελέσματος")}<select className={field+" w-full min-h-11"} aria-label={tr("Outcome status","סטטוס טיפול","Κατάσταση αποτελέσματος")} value={edit.statusId} onChange={e=>setEdits(v=>({...v,[selected]:{...edit,statusId:e.target.value}}))}><option value="">{tr("Select status","בחירת סטטוס","Επιλογή κατάστασης")}</option>{statuses.data.map(s=><option key={s.id} value={s.id} style={{color:s.color}}>{outcomeStatusLabel(s.id,s.name,tr)}</option>)}</select></label>
            <input className={field} aria-label={tr("Outcome note","הערת תוצאה","Σημείωση αποτελέσματος")} placeholder={tr("Optional note","הערה (לא חובה)","Προαιρετική σημείωση")} value={edit.note} onChange={e=>setEdits(v=>({...v,[selected]:{...edit,note:e.target.value}}))}/><div className="flex min-w-0 flex-wrap items-end gap-2 sm:col-span-2"><input className={field+" min-h-11 min-w-[min(100%,12rem)] flex-1"} aria-label={tr("Marked by","סומן על ידי","Σημειώθηκε από")} placeholder={tr("Your name","שמך","Το όνομά σας")} value={actor} onChange={e=>setActor(e.target.value)}/><Button className="min-h-11 max-w-full whitespace-normal" disabled={!canMark} onClick={()=>mark()}>{tr("Save outcome","שמירה","Αποθήκευση αποτελέσματος")}</Button></div>
            <small className="sm:col-span-2">{current?.markedBy} {current?.markedAt&&<bdi dir="ltr">{timestamp(current.markedAt)}</bdi>}</small>
          </div>:<p>{unavailable}</p>}
          {history.isFetching?<p role="status">{tr("Loading history…","טוען היסטוריה…","Φόρτωση ιστορικού…")}</p>:history.isError?<><p role="alert">{tr("Could not load history.","לא ניתן לטעון היסטוריה.","Δεν ήταν δυνατή η φόρτωση του ιστορικού.")}</p><Button onClick={()=>history.refetch()}>{tr("Retry history","נסה שוב לטעון היסטוריה","Δοκιμή ξανά για το ιστορικό")}</Button></>:null}
          {((selected in cursors?cursors[selected]:history.data?.nextCursor))&&<Button variant="outline" disabled={busy} onClick={()=>loadOlder()}>{tr("Load older messages","טעינת הודעות קודמות","Φόρτωση παλαιότερων μηνυμάτων")}</Button>}
          {history.data&&!messages.some(m=>m.campaignStart)&&<p className="text-xs text-muted-foreground">{tr("Campaign start marker has not been found in the loaded archive history.","סמן תחילת הקמפיין לא נמצא בהיסטוריה שנטענה.","Η ένδειξη έναρξης καμπάνιας δεν βρέθηκε στο φορτωμένο ιστορικό.")}</p>}
          <div role="log" className="max-h-[50vh] space-y-2 overflow-auto rounded bg-muted/30 p-3">{messages.map((m)=>{
            const marker=m.campaignStart;
            return <div key={m.id}>{marker&&<p className="my-2 border-y py-1 text-center text-xs">{tr("Campaign started","תחילת הקמפיין","Έναρξη καμπάνιας")} · <bdi dir="auto">{catalog.data?.find(item=>item.id===active.campaignId)?.name??active.campaignId}</bdi></p>}<div className={"max-w-[85%] rounded border bg-card p-2 "+(m.direction==="outbound"?"ms-auto":"me-auto")}><p dir="auto" className="whitespace-pre-wrap break-words">{m.text.split(/(\+\d[\d -]{5,}\d)/g).map((part,index)=>part.startsWith("+")?<bdi key={index} dir="ltr">{part}</bdi>:part)}</p><small><bdi dir="ltr">{timestamp(m.createdAt)}</bdi></small></div></div>;
          })}</div>
          {!active.optedOut&&<ReplyVariables key={selected} campaignId={active.campaignId} instanceName={instanceName} phone={active.phone} disabled={busy||replyKnownAccepted} onInsert={insertReplyValue}/>}
          {!active.optedOut&&<QuickReplies key={active.language} language={active.language} items={quickReplies} disabled={busy||replyKnownAccepted} onAdd={item=>updateQuickReplies(quickReplies.some(x=>x.language===item.language&&x.text===item.text)?quickReplies:[...quickReplies,item])} onRemove={item=>updateQuickReplies(quickReplies.filter(x=>x.language!==item.language||x.text!==item.text))} onInsert={text=>setDrafts(old=>({...old,[selected]:old[selected]?old[selected]+"\n"+text:text}))}/>}
          <div data-reply-composer role="group" className="space-y-2" aria-label={tr("Reply composer","כתיבת תשובה","Σύνταξη απάντησης")}>
            {!active.optedOut&&<p id="campaign-reply-protection-help" className="text-sm break-words text-muted-foreground">{tr("A pause on automated campaign sending does not, by itself, block an authorized campaign reply. The server still checks the recipient and number's safety limits.","השהיה של שליחת קמפיינים אוטומטית אינה כשלעצמה חוסמת תשובת קמפיין מורשית. השרת עדיין בודק את הנמען ואת מגבלות הבטיחות של המספר.","Η παύση της αυτόματης αποστολής καμπάνιας δεν αποκλείει από μόνη της μια εξουσιοδοτημένη απάντηση καμπάνιας. Ο διακομιστής εξακολουθεί να ελέγχει τον παραλήπτη και τα όρια ασφαλείας του αριθμού.")}</p>}
            {active.optedOut?<p>{tr("Opted out · Replies disabled","הוסר · התשובות מושבתות","Εξαιρέθηκε · Οι απαντήσεις απενεργοποιήθηκαν")}</p>:<div className="flex min-w-0 flex-wrap items-end gap-2"><textarea ref={replyRef} data-composer-key={"reply:"+selected} onSelect={e=>rememberSelection("reply:"+selected,e.currentTarget)} aria-label={tr("Write a reply","כתיבת תשובה","Γράψτε απάντηση")} aria-describedby={["campaign-reply-protection-help",replyNotice?"campaign-reply-send-notice":replyWork?.key===selected?"campaign-reply-work-status":""].filter(Boolean).join(" ")} dir="auto" className={field+" min-h-11 min-w-[min(100%,12rem)] flex-1"} value={drafts[selected]??""} disabled={busy} readOnly={replyKnownAccepted} onChange={e=>setDrafts(d=>({...d,[selected]:e.target.value}))} onKeyDown={e=>{if(e.key==="Enter"&&!e.shiftKey&&!e.nativeEvent.isComposing){e.preventDefault();send();}}}/><Button type="button" className="min-h-11 max-w-full whitespace-normal" disabled={busy||replyBlocked||!(drafts[selected]??"").trim()} onClick={()=>send()}>{tr("Send from","שליחה מ־","Αποστολή από")} {label(active)}</Button></div>}
            {replyWork?.key===selected&&<p id="campaign-reply-work-status" role="status" className="text-sm break-words">{replyWork.kind==="send"?tr("Sending reply… Wait for confirmation.","שולח תשובה… המתינו לאישור.","Αποστολή απάντησης… Περιμένετε επιβεβαίωση."):tr("Refreshing conversation… No message will be sent.","מרענן את השיחה… לא תישלח הודעה.","Ανανέωση συνομιλίας… Δεν θα σταλεί μήνυμα.")}</p>}
            {replyCopy&&replyNotice&&<div id="campaign-reply-send-notice" className={"space-y-2 rounded border p-3 break-words text-foreground "+(replyNotice.kind==="recorded"?"bg-muted/40":"border-destructive bg-background dark:border-red-400")} role={replyNotice.kind==="recorded"?"status":"alert"}><p className="font-medium">{replyCopy.title}</p><p className="text-sm">{replyCopy.detail}</p>{replyCopy.wait&&<p className="text-sm">{replyCopy.wait}</p>}
              {replyNotice.kind!=="recorded"&&<div className="flex min-w-0 flex-wrap gap-2"><Button type="button" variant="outline" className="min-h-11 max-w-full whitespace-normal text-foreground" disabled={busy} onClick={refreshReply}>{tr("Refresh conversation","רענון השיחה","Ανανέωση συνομιλίας")}</Button>
                {replyNotice.kind==="uncertain"&&replyNotice.review==="refreshed"&&!replyKnownAccepted&&!active.optedOut&&<Button type="button" variant="outline" className="min-h-11 max-w-full whitespace-normal text-foreground" disabled={busy} onClick={allowReplyAfterVerifiedCheck}>{tr("I verified this reply was not sent","אימתתי שהתשובה הזו לא נשלחה","Επαλήθευσα ότι αυτή η απάντηση δεν στάλθηκε")}</Button>}
                {replyKnownAccepted&&replyNotice.kind==="uncertain"&&replyNotice.review==="refreshed"&&typeof replyNotice.attemptedDraft==="string"&&drafts[selected]===replyNotice.attemptedDraft&&<Button type="button" variant="outline" className="min-h-11 max-w-full whitespace-normal text-foreground" disabled={busy} onClick={clearAcceptedReplyDraft}>{tr("Clear accepted draft (no send)","ניקוי הטיוטה שהתקבלה (ללא שליחה)","Εκκαθάριση αποδεκτού προχείρου (χωρίς αποστολή)")}</Button>}</div>}
            </div>}
          </div>
        </>}
      </article>
    </div>:<section className="space-y-3" aria-label={tr("Campaign statistics","סטטיסטיקת קמפיין","Στατιστικά καμπάνιας")}>
      <select className={field} aria-label={tr("Statistics campaign","קמפיין לסטטיסטיקה","Καμπάνια στατιστικών")} value={statsId} onChange={e=>setStatsId(e.target.value)}>{ids.map(id=><option key={id} value={id}>{catalog.data?.find(c=>c.id===id)?.name??id}</option>)}</select>
      {stats.isFetching?<p role="status">{tr("Loading statistics…","טוען סטטיסטיקה…","Φόρτωση στατιστικών…")}</p>:stats.isError?<><p role="alert">{unavailable}</p><Button onClick={()=>stats.refetch()}>{tr("Retry statistics","נסה שוב לטעון סטטיסטיקה","Δοκιμή ξανά για τα στατιστικά")}</Button></>:stats.data?.totals?<><StatisticsTotals totals={stats.data.totals} language={i18n.language}/>
      <h2>{tr("Outcomes by status","תוצאות לפי סטטוס","Αποτελέσματα ανά κατάσταση")}</h2>{stats.data.byStatus?.map(s=><p key={s.status.id===null?"system:unmarked":outcomeFilterKey(s.status.id)} style={{borderInlineStart:"4px solid "+s.status.color,paddingInlineStart:8}}>{s.status.id===null?unmarkedLabel:outcomeStatusLabel(s.status.id,s.status.name,tr)}: {s.count} · <bdi>{campaignPercentFormatter(i18n.language).format(s.rate/100)}</bdi></p>)}
      <StatisticsBreakdown bySender={stats.data.bySender} byLanguage={stats.data.byLanguage} instances={instances.data??[]} language={i18n.language}/>
      <h2>{tr("Activity over time","פעילות לאורך זמן","Δραστηριότητα στον χρόνο")}</h2>
      {stats.data.timeline?.map(day=>{
        const date=formatCampaignDate(day.day,i18n.language);
        const metrics=[
          ["sent",tr("Sent","נשלחו","Εστάλησαν")],
          ["replied",tr("Replied","השיבו","Απάντησαν")],
          ["optedOut",tr("Opted out","הוסרו","Εξαιρέθηκαν")],
          ["successes",tr("Successful","הצלחות","Επιτυχίες")],
        ] as const;
        return <div key={day.day}><time dateTime={day.day}><bdi>{date}</bdi></time>
          {metrics.map(([key,label])=><div key={key}>{label} <progress aria-label={label+" · "+date} max={timelineMax} value={day[key]} aria-valuetext={day[key].toLocaleString(i18n.language)}/> {day[key]}</div>)}
        </div>;
      })}
      <div aria-label={tr("Results exports","ייצוא תוצאות","Εξαγωγές αποτελεσμάτων")} role="group" className="flex flex-wrap gap-2"><Button className="min-h-11" onClick={()=>download("csv")}>{tr("Export CSV","ייצוא CSV","Εξαγωγή CSV")}</Button><Button className="min-h-11" onClick={()=>download("json")}>{tr("Export JSON","ייצוא JSON","Εξαγωγή JSON")}</Button></div></>:<p>{statsId?unavailable:tr("No campaign selected.","לא נבחר קמפיין.","Δεν επιλέχθηκε καμπάνια.")}</p>}
    </section>}
  </section>;
}
