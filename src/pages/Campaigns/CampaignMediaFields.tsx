import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@evoapi/design-system/button";
import {
  campaignMediaTypes, campaignTemplateType, expectedCampaignMediaMime, readCampaignMediaReference,
  type CampaignMediaPolicy, type CampaignMediaReference, type CampaignMediaSelection, type CampaignMediaType, type CampaignMessageTemplate,
  type CampaignMessageType, validateCampaignLocalFile,
} from "@/lib/campaign-media";
import { CampaignMediaUploadError, campaignMediaScopeKey, uploadCampaignMediaFile, verifyCampaignMediaReference, verifyLocalCampaignMediaFile } from "@/lib/queries/campaign-media";

type Translate = (en:string,he:string,el:string)=>string;
const typeLabel=(type:CampaignMessageType,tr:Translate)=>type==="text"?tr("Text","טקסט","Κείμενο"):
  type==="image"?tr("Image","תמונה","Εικόνα"):type==="video"?tr("Video","וידאו","Βίντεο"):tr("Document","מסמך","Έγγραφο");
const safeFileSize=(size:number,locale:string)=>{
  const unit=size>=1024*1024?{divisor:1024*1024,label:"MB"}:size>=1024?{divisor:1024,label:"KB"}:{divisor:1,label:"B"};
  return new Intl.NumberFormat(locale,{maximumFractionDigits:2}).format(size/unit.divisor)+" "+unit.label;
};

function MediaAvailability({policy,tr}:{policy?:CampaignMediaPolicy;tr:Translate}){
  return <p className="text-sm" role="status" data-campaign-media-availability>{!policy?
    tr("Media sending availability is not verified. Do not start a media campaign.",
      "זמינות שליחת מדיה לא אומתה. אין להפעיל קמפיין מדיה.",
      "Η διαθεσιμότητα αποστολής πολυμέσων δεν έχει επαληθευτεί. Μην ξεκινήσετε καμπάνια πολυμέσων."):
    !policy.dispatchAvailable?tr("Media campaign sending is not enabled. Saving a valid draft does not send anything. Do not start this campaign.",
      "שליחת קמפייני מדיה אינה מופעלת. שמירת טיוטה תקינה אינה שולחת דבר. אין להפעיל קמפיין זה.",
      "Η αποστολή καμπάνιας πολυμέσων δεν είναι ενεργή. Η αποθήκευση έγκυρου προχείρου δεν αποστέλλει τίποτα. Μην ξεκινήσετε αυτή την καμπάνια."):
    tr("A stored file reference is required. Actual delivery remains subject to all server safety checks.",
      "נדרשת הפניה לקובץ שמור. השליחה בפועל כפופה לכל בדיקות הבטיחות של השרת.",
      "Απαιτείται αναφορά αποθηκευμένου αρχείου. Η πραγματική παράδοση υπόκειται σε όλους τους ελέγχους ασφαλείας του διακομιστή.")}</p>;
}

function MediaStorageCapacity({policy,tr,locale}:{policy?:CampaignMediaPolicy;tr:Translate;locale:string}){
  const capacity=policy?.storageCapacity;
  if(capacity===undefined)return null;
  if(!capacity)return <p className="text-sm" role="status" data-campaign-media-storage-capacity>{tr(
    "Media storage capacity is not verified. Existing file references may still be checked.",
    "קיבולת אחסון המדיה לא אומתה. עדיין ניתן לבדוק הפניות לקבצים קיימים.",
    "Η χωρητικότητα αποθήκευσης πολυμέσων δεν έχει επαληθευτεί. Οι υπάρχουσες αναφορές αρχείων μπορούν ακόμη να ελεγχθούν.")}</p>;
  const number=new Intl.NumberFormat(locale);
  return <div className="min-w-0 space-y-1 rounded border p-2 text-sm" data-campaign-media-storage-capacity>
    <p>{tr("Last reported media storage use","שימוש באחסון המדיה לפי הדיווח האחרון","Τελευταία αναφερόμενη χρήση αποθήκευσης πολυμέσων")}: <bdi dir="ltr">{safeFileSize(capacity.usedBytes,locale)} / {safeFileSize(capacity.maxBytes,locale)}</bdi></p>
    <p>{tr("Stored files","קבצים שמורים","Αποθηκευμένα αρχεία")}: <bdi dir="ltr">{number.format(capacity.assetCount)} / {number.format(capacity.maxAssets)}</bdi></p>
    {!capacity.newAssetsAvailable&&<p role="status">{tr(
      "New files cannot be added at the reported capacity. An exact previously stored file may still be reused; the server checks this.",
      "לא ניתן להוסיף קבצים חדשים בקיבולת שדווחה. ייתכן שניתן להשתמש שוב בקובץ זהה שכבר נשמר; השרת בודק זאת.",
      "Δεν μπορούν να προστεθούν νέα αρχεία στην αναφερόμενη χωρητικότητα. Ένα ακριβώς ίδιο ήδη αποθηκευμένο αρχείο μπορεί να επαναχρησιμοποιηθεί· το ελέγχει ο διακομιστής.")}</p>}
  </div>;
}

/** Metadata-only presentation; never uses a server-supplied URL or downloads
 * a file per recipient. Actual local image/video preview is separate below.
 */
export function CampaignMediaPreview({template,policy,showAvailability=false}:{template:CampaignMessageTemplate;policy?:CampaignMediaPolicy;showAvailability?:boolean}){
  const {i18n}=useTranslation();
  const locale=i18n.language.toLowerCase().split("-")[0];
  const tr:Translate=(en,he,el)=>locale==="he"?he:locale==="el"?el:en;
  const type=campaignTemplateType(template);
  if(type==="text")return null;
  const media=type?readCampaignMediaReference(template.media,policy):undefined;
  return <div data-campaign-media-preview className="min-w-0 max-w-full space-y-1 rounded border p-2 text-sm" aria-label={tr("Media file preview","תצוגה מקדימה של קובץ מדיה","Προεπισκόπηση αρχείου πολυμέσων")}>
    <p className="font-medium">{type?typeLabel(type,tr):tr("Message type unavailable","סוג ההודעה אינו זמין","Μη διαθέσιμος τύπος μηνύματος")}</p>
    {media&&type===media.type?<><p className="break-all"><bdi dir="auto">{media.fileName}</bdi></p>
      <p className="flex flex-wrap gap-x-2 gap-y-1"><bdi dir="ltr">{media.mimeType}</bdi><bdi dir="ltr">{safeFileSize(media.sizeBytes,locale==="he"?"he":locale==="el"?"el":"en")}</bdi></p>
      <p>{tr("Stored file reference. File content is not reloaded here; review the original file before starting.",
        "הפניה לקובץ שמור. תוכן הקובץ אינו נטען מחדש כאן; בדקו את הקובץ המקורי לפני הפעלה.",
        "Αναφορά αποθηκευμένου αρχείου. Το περιεχόμενο δεν επαναφορτώνεται εδώ· ελέγξτε το αρχικό αρχείο πριν από την έναρξη.")}</p></>:
      <p role="status">{tr("No verified file is attached yet.","טרם צורף קובץ מאומת.","Δεν έχει επισυναφθεί επαληθευμένο αρχείο.")}</p>}
    {showAvailability&&<MediaAvailability policy={policy} tr={tr}/>}
  </div>;
}

function LocalFilePreview({file,type,tr,locale,verifiedMime}:{file:File;type:CampaignMediaType;tr:Translate;locale:string;verifiedMime?:string}){
  const [url,setUrl]=useState<string|null>(null);
  const [failed,setFailed]=useState(false);
  useEffect(()=>{
    setFailed(false);
    // Only the already bounded locally selected inert image/video formats may
    // be decoded by a browser object URL. Documents are never embedded.
    if(type==="document"||(verifiedMime??file.type)!==expectedCampaignMediaMime(file.name)){
      setUrl(null);return;
    }
    const local=URL.createObjectURL(verifiedMime&&file.type!==verifiedMime?new Blob([file],{type:verifiedMime}):file);
    setUrl(local);
    return ()=>{URL.revokeObjectURL(local);};
  },[file,type,verifiedMime]);
  return <div className="min-w-0 max-w-full space-y-2 rounded border bg-muted/40 p-3" data-campaign-local-file-preview>
    <p className="text-sm font-medium">{tr("Local file preview","תצוגה מקומית של הקובץ","Τοπική προεπισκόπηση αρχείου")}</p>
    <p className="break-all text-sm"><bdi dir="auto">{file.name}</bdi> · <bdi dir="ltr">{safeFileSize(file.size,locale)}</bdi></p>
    {url&&!failed&&(type==="image"?<img src={url} alt={tr("Selected image","התמונה שנבחרה","Επιλεγμένη εικόνα")} onError={()=>setFailed(true)}
      className="max-h-48 w-auto max-w-full rounded object-contain"/>:
      type==="video"?<video src={url} controls preload="metadata" onError={()=>setFailed(true)} className="max-h-48 w-full max-w-full rounded"/>:null)}
    {type==="document"&&<p className="text-sm">{tr("PDF content is not embedded here; only file metadata is shown.",
      "תוכן ה־PDF אינו מוצג כאן; מוצגים רק פרטי הקובץ.",
      "Το περιεχόμενο PDF δεν ενσωματώνεται εδώ· εμφανίζονται μόνο τα μεταδεδομένα του αρχείου.")}</p>}
    {failed&&<p role="status" className="text-sm">{verifiedMime?tr(
      "The original file matches, but this browser could not display it.",
      "קובץ המקור תואם, אך הדפדפן לא הצליח להציג אותו.",
      "Το αρχικό αρχείο ταιριάζει, αλλά το πρόγραμμα περιήγησης δεν μπόρεσε να το εμφανίσει."):
      tr("The browser could not display this file. Server verification is still required.",
      "הדפדפן לא הצליח להציג את הקובץ. עדיין נדרש אימות בשרת.",
      "Το πρόγραμμα περιήγησης δεν μπόρεσε να εμφανίσει το αρχείο. Απαιτείται ακόμη επαλήθευση διακομιστή.")}</p>}
    <p className="text-xs">{tr("This preview uses only the local file; it does not send anything.",
      "התצוגה משתמשת רק בקובץ המקומי; היא אינה שולחת דבר.",
      "Η προεπισκόπηση χρησιμοποιεί μόνο το τοπικό αρχείο· δεν αποστέλλει τίποτα.")}</p>
  </div>;
}

/** A saved media descriptor is not a server image/video URL. The operator may
 * explicitly review a local original; a matching hash and fresh metadata GET
 * are required before decoding. It never replaces/uploads the stored reference. */
function StoredCampaignMediaReview({reference,policy,tr,locale,language}:{reference:CampaignMediaReference;policy?:CampaignMediaPolicy;tr:Translate;locale:string;language:string}){
  const initialScope=useRef(campaignMediaScopeKey());
  const current=useRef<AbortController|null>(null);
  const inputRef=useRef<HTMLInputElement>(null);
  const [verifiedFile,setVerifiedFile]=useState<File|null>(null);
  const [status,setStatus]=useState<"idle"|"checking"|"verified"|"mismatch"|"unavailable">("idle");
  function clear(){
    current.current?.abort();current.current=null;setVerifiedFile(null);setStatus("idle");
    if(inputRef.current)inputRef.current.value="";
  }
  useEffect(()=>{
    // Cross-tab sign-in/settings changes also invalidate an open local review.
    const invalidate=()=>{
      if(campaignMediaScopeKey()===initialScope.current)return;
      current.current?.abort();current.current=null;setVerifiedFile(null);setStatus("idle");
      if(inputRef.current)inputRef.current.value="";
    };
    window.addEventListener("storage",invalidate);
    window.addEventListener("focus",invalidate);
    return ()=>{
      current.current?.abort();current.current=null;
      window.removeEventListener("storage",invalidate);
      window.removeEventListener("focus",invalidate);
    };
  },[]);
  async function review(file:File|undefined){
    if(!file||current.current||campaignMediaScopeKey()!==initialScope.current)return;
    const controller=new AbortController();
    current.current=controller;setVerifiedFile(null);setStatus("checking");
    try{
      const result=await verifyLocalCampaignMediaFile(file,reference,policy,controller.signal);
      if(controller.signal.aborted||current.current!==controller||campaignMediaScopeKey()!==initialScope.current)return;
      setStatus(result);if(result==="verified")setVerifiedFile(file);
    }finally{
      if(current.current===controller){
        current.current=null;if(inputRef.current)inputRef.current.value="";
      }
    }
  }
  return <div className="min-w-0 space-y-2 rounded border p-3 text-sm" data-campaign-original-file-review>
    <label className="grid min-w-0 gap-1">{tr("Review original file (local only)","בדיקת קובץ המקור (במכשיר בלבד)","Έλεγχος αρχικού αρχείου (μόνο τοπικά)")} ({language})
      <input ref={inputRef} type="file" aria-label={tr("Review original file (local only)","בדיקת קובץ המקור (במכשיר בלבד)","Έλεγχος αρχικού αρχείου (μόνο τοπικά)")+" ("+language+")"}
        accept={reference.mimeType} disabled={status==="checking"} className="min-h-11 w-full min-w-0 rounded border bg-background p-2 text-sm file:me-2 file:max-w-full"
        onChange={async event=>{await review(event.currentTarget.files?.[0]);}}/>
    </label>
    <p>{tr("Select the original file to check it against the immutable stored reference. No file is uploaded or changed. If you no longer have it, only the saved metadata is available here.",
      "בחרו את קובץ המקור כדי להשוות אותו להפניה השמורה שאינה ניתנת לשינוי. שום קובץ אינו מועלה או משתנה. אם אין לכם עוד את הקובץ, זמינים כאן רק פרטי הקובץ השמורים.",
      "Επιλέξτε το αρχικό αρχείο για σύγκριση με την αμετάβλητη αποθηκευμένη αναφορά. Κανένα αρχείο δεν μεταφορτώνεται ή αλλάζει. Αν δεν το έχετε πλέον, εδώ είναι διαθέσιμα μόνο τα αποθηκευμένα μεταδεδομένα.")}</p>
    {status==="checking"&&<p role="status">{tr("Checking the local file and stored metadata…","בודק את הקובץ המקומי ואת פרטי הקובץ השמורים…","Έλεγχος τοπικού αρχείου και αποθηκευμένων μεταδεδομένων…")}</p>}
    {status==="mismatch"&&<p role="alert" className="rounded border border-destructive bg-background p-2 text-foreground">{tr(
      "This local file does not exactly match the stored reference. No preview or replacement was made.",
      "הקובץ המקומי אינו תואם בדיוק להפניה השמורה. לא הוצגה תצוגה ולא הוחלף קובץ.",
      "Το τοπικό αρχείο δεν ταιριάζει ακριβώς με την αποθηκευμένη αναφορά. Δεν έγινε προεπισκόπηση ή αντικατάσταση.")}</p>}
    {status==="unavailable"&&<p role="alert" className="rounded border border-destructive bg-background p-2 text-foreground">{tr(
      "The original file could not be verified against fresh stored metadata. No file preview is shown.",
      "לא ניתן לאמת את קובץ המקור מול פרטי הקובץ העדכניים בשרת. לא מוצגת תצוגת קובץ.",
      "Το αρχικό αρχείο δεν επαληθεύτηκε με τα πρόσφατα αποθηκευμένα μεταδεδομένα. Δεν εμφανίζεται προεπισκόπηση αρχείου.")}</p>}
    {status==="verified"&&verifiedFile&&<><p role="status">{tr(
      "The original file matches the stored reference. Only this local copy is reviewed.",
      "קובץ המקור תואם להפניה השמורה. נבדק רק העותק המקומי הזה.",
      "Το αρχικό αρχείο ταιριάζει με την αποθηκευμένη αναφορά. Ελέγχεται μόνο αυτό το τοπικό αντίγραφο.")}</p>
      <LocalFilePreview file={verifiedFile} type={reference.type} verifiedMime={reference.mimeType} tr={tr} locale={locale}/>
    </>}
    {status!=="idle"&&<Button type="button" variant="outline" className="min-h-11 max-w-full whitespace-normal" onClick={clear}>{tr(
      "Clear local review","ניקוי הבדיקה המקומית","Εκκαθάριση τοπικού ελέγχου")}</Button>}
  </div>;
}

type Props={
  language:string; template:CampaignMessageTemplate; policy?:CampaignMediaPolicy; policyLoading?:boolean; readOnly?:boolean;
  onSelection?: (selection:CampaignMediaSelection)=>void; onPending?: (pending:boolean)=>void; reviewScope?:string; reviewDisabled?:boolean;
};
type Phase="idle"|"selected"|"uploading"|"verify"|"failed"|"attached";
export function CampaignMediaFields({language,template,policy,policyLoading=false,readOnly=false,onSelection,onPending,reviewScope,reviewDisabled=false}:Props){
  const {i18n}=useTranslation();
  const locale=i18n.language.toLowerCase().split("-")[0];
  const tr:Translate=(en,he,el)=>locale==="he"?he:locale==="el"?el:en;
  const type=campaignTemplateType(template);
  const kind=type&&type!=="text"?type:null;
  const storedReference=kind?readCampaignMediaReference(template.media,policy):undefined;
  const locked=readOnly||!onSelection;
  const hasButtons=(template.buttons?.length??0)>0||!!template.list;
  const [file,setFile]=useState<File|null>(null);
  const [phase,setPhase]=useState<Phase>("idle");
  const [error,setError]=useState("");
  const [candidate,setCandidate]=useState<CampaignMediaReference|null>(null);
  const [attachedId,setAttachedId]=useState<string|null>(null);
  const inputRef=useRef<HTMLInputElement>(null);
  const work=useRef<AbortController|null>(null);
  const mounted=useRef(true);
  const latest=useRef({type,locked,onSelection,onPending});latest.current={type,locked,onSelection,onPending};
  const notify=(pending:boolean)=>latest.current.onPending?.(pending);
  useEffect(()=>{
    mounted.current=true;
    return ()=>{mounted.current=false;work.current?.abort();work.current=null;latest.current.onPending?.(false);};
  },[]);
  useEffect(()=>{
    // A current form reset or independently changed saved descriptor must not
    // leave the previous local thumbnail shown as the new attachment.
    if(phase==="attached"&&template.media?.id!==attachedId){setFile(null);setAttachedId(null);setPhase("idle");}
  },[phase,template.media?.id,attachedId]);
  const clear=()=>{
    work.current?.abort();work.current=null;setFile(null);setCandidate(null);setAttachedId(null);setError("");setPhase("idle");
    if(inputRef.current)inputRef.current.value="";notify(false);
  };
  function choose(next:CampaignMessageType){
    if(locked||work.current||next===type||(next!=="text"&&(!campaignMediaTypes.includes(next)||!policy?.uploadAvailable||hasButtons)))return;
    clear();onSelection?.({type:next});
  }
  function selectFile(next:File|undefined){
    if(!next||!kind||locked||work.current)return;
    const failure=validateCampaignLocalFile(next,kind,policy);
    clear();
    if(failure){
      setPhase("failed");notify(true);
      setError(failure==="size"?tr("The file is empty or exceeds the server's allowed size.",
        "הקובץ ריק או גדול מהמגבלה שהשרת מתיר.","Το αρχείο είναι κενό ή υπερβαίνει το επιτρεπόμενο μέγεθος."):
        failure==="name"?tr("Choose a safe file name with the matching file extension.",
          "בחרו שם קובץ תקין עם סיומת מתאימה.","Επιλέξτε ασφαλές όνομα αρχείου με τη σωστή επέκταση."):
          failure==="type"?tr("This file type or extension is not allowed for the selected message.",
            "סוג הקובץ או הסיומת אינם מותרים להודעה שנבחרה.","Ο τύπος ή η επέκταση του αρχείου δεν επιτρέπεται για αυτό το μήνυμα."):
            tr("The server has not enabled media uploads.","השרת לא הפעיל העלאת מדיה.","Ο διακομιστής δεν έχει ενεργοποιήσει μεταφορτώσεις πολυμέσων."));
      return;
    }
    setFile(next);setPhase("selected");notify(true);
  }
  function stillCurrent(controller:AbortController,selectedType:CampaignMediaType,selectedScope:string){
    return mounted.current&&work.current===controller&&!controller.signal.aborted&&!latest.current.locked&&latest.current.type===selectedType&&campaignMediaScopeKey()===selectedScope;
  }
  async function attach(verifyOnly=false){
    if(!kind||!policy||locked||work.current||!file||
      (verifyOnly?phase!=="verify"||!candidate:phase!=="selected"||!policy.uploadAvailable))return;
    const controller=new AbortController();
    const selectedScope=campaignMediaScopeKey();work.current=controller;setPhase("uploading");setError("");notify(true);
    let uploaded:CampaignMediaReference|null=verifyOnly?candidate:null;
    try{
      if(!uploaded)uploaded=await uploadCampaignMediaFile(file,kind,policy,controller.signal);
      if(!stillCurrent(controller,kind,selectedScope))return;
      setCandidate(uploaded);
      const verified=await verifyCampaignMediaReference(uploaded,policy,controller.signal);
      if(!stillCurrent(controller,kind,selectedScope))return;
      if(!verified)throw new Error("Campaign media readback mismatch");
      latest.current.onSelection?.({type:kind,media:uploaded});
      setAttachedId(uploaded.id);setCandidate(null);setPhase("attached");notify(false);
      if(inputRef.current)inputRef.current.value="";
    }catch(error){
      if(!stillCurrent(controller,kind,selectedScope))return;
      if(uploaded){
        setCandidate(uploaded);setPhase("verify");
        setError(tr("The upload was acknowledged, but the file reference could not be verified. Verify it again without uploading another file.",
          "ההעלאה התקבלה, אך ההפניה לקובץ לא אומתה. נסו לאמת אותה שוב בלי להעלות קובץ נוסף.",
          "Η μεταφόρτωση έγινε αποδεκτή, αλλά η αναφορά αρχείου δεν επαληθεύτηκε. Επαληθεύστε ξανά χωρίς νέα μεταφόρτωση."));
      }else{
        setPhase("failed");
        setError(error instanceof CampaignMediaUploadError&&error.kind==="capacity"?
          tr("The server's media storage capacity has been reached. This file was not attached; existing references are unchanged. Cancel this selection before another explicit attempt.",
            "הגעתם למגבלת אחסון המדיה בשרת. הקובץ לא צורף; הפניות קיימות לא השתנו. בטלו את הבחירה לפני ניסיון מפורש נוסף.",
            "Έχει εξαντληθεί η χωρητικότητα αποθήκευσης πολυμέσων στον διακομιστή. Το αρχείο δεν επισυνάφθηκε· οι υπάρχουσες αναφορές δεν άλλαξαν. Ακυρώστε την επιλογή πριν από άλλη ρητή προσπάθεια."):
          error instanceof CampaignMediaUploadError&&error.kind==="validation"?
          tr("The file could not be validated. Use a secure browser connection and choose a supported file.",
            "לא ניתן לאמת את הקובץ. השתמשו בחיבור דפדפן מאובטח ובחרו קובץ נתמך.",
            "Το αρχείο δεν επαληθεύτηκε. Χρησιμοποιήστε ασφαλή σύνδεση και επιλέξτε υποστηριζόμενο αρχείο."):
          tr("The upload could not be confirmed. No new file was attached. Cancel this selection before another explicit attempt.",
            "לא ניתן לאשר את ההעלאה. לא צורף קובץ חדש. בטלו את הבחירה לפני ניסיון מפורש נוסף.",
            "Η μεταφόρτωση δεν επιβεβαιώθηκε. Δεν επισυνάφθηκε νέο αρχείο. Ακυρώστε αυτή την επιλογή πριν από άλλη ρητή προσπάθεια."));
      }
    }finally{if(work.current===controller)work.current=null;}
  }
  if(locked&&type==="text")return null;
  return <fieldset className="min-w-0 space-y-2 rounded border p-3" aria-label={tr("Campaign message type","סוג הודעת הקמפיין","Τύπος μηνύματος καμπάνιας")} data-campaign-media-fields>
    <legend className="px-1 text-sm font-medium">{tr("Message type","סוג הודעה","Τύπος μηνύματος")} ({language})</legend>
    {locked?<p className="text-sm">{type?typeLabel(type,tr):tr("Message type unavailable","סוג ההודעה אינו זמין","Μη διαθέσιμος τύπος μηνύματος")} · {tr("Locked for this campaign revision","נעול בגרסת הקמפיין הזו","Κλειδωμένο για αυτή την αναθεώρηση καμπάνιας")}</p>:
      <label className="grid min-w-0 gap-1 text-sm">{tr("Message type","סוג הודעה","Τύπος μηνύματος")} ({language})
        <select aria-label={tr("Message type","סוג הודעה","Τύπος μηνύματος")+" ("+language+")"} value={type??"unavailable"} disabled={phase==="uploading"}
          className="min-h-11 w-full min-w-0 rounded border bg-background p-2" onChange={event=>choose(event.target.value as CampaignMessageType)}>
          {!type&&<option value="unavailable" disabled>{tr("Message type unavailable","סוג ההודעה אינו זמין","Μη διαθέσιμος τύπος μηνύματος")}</option>}
          <option value="text">{typeLabel("text",tr)}</option>
          {campaignMediaTypes.map(value=><option key={value} value={value} disabled={hasButtons||!policy?.uploadAvailable}>{typeLabel(value,tr)}</option>)}
        </select>
      </label>}
    {!locked&&!policy?.uploadAvailable&&<p className="text-sm">{policyLoading?
      tr("Checking media upload availability…","בודק זמינות העלאת מדיה…","Έλεγχος διαθεσιμότητας μεταφόρτωσης…"):
      tr("Media uploads are unavailable on this server. Text remains available.",
        "העלאת מדיה אינה זמינה בשרת זה. הודעות טקסט עדיין זמינות.",
        "Οι μεταφορτώσεις πολυμέσων δεν είναι διαθέσιμες στον διακομιστή. Το κείμενο παραμένει διαθέσιμο.")}</p>}
    {!locked&&hasButtons&&<p className="text-sm">{tr("Remove this language's buttons or list before choosing a media message.",
      "הסירו את הכפתורים או הרשימה בשפה זו לפני בחירת הודעת מדיה.","Αφαιρέστε τα κουμπιά ή τη λίστα αυτής της γλώσσας πριν επιλέξετε μήνυμα πολυμέσων.")}</p>}
    {kind&&<>
      <CampaignMediaPreview template={template} policy={policy}/>
      <MediaAvailability policy={policy} tr={tr}/>
      <MediaStorageCapacity policy={policy} tr={tr} locale={locale==="he"?"he":locale==="el"?"el":"en"}/>
      {!file&&!reviewDisabled&&storedReference&&storedReference.type===kind&&<StoredCampaignMediaReview
        key={JSON.stringify([campaignMediaScopeKey(),reviewScope??null,storedReference])} reference={storedReference} policy={policy}
        tr={tr} locale={locale==="he"?"he":locale==="el"?"el":"en"} language={language}/>}
      {!locked&&<>
        {policy?.uploadAvailable&&<label className="grid min-w-0 gap-1 text-sm">{tr("Choose media file","בחירת קובץ מדיה","Επιλογή αρχείου πολυμέσων")} ({language})
          <input ref={inputRef} type="file" aria-label={tr("Choose media file","בחירת קובץ מדיה","Επιλογή αρχείου πολυμέσων")+" ("+language+")"}
            accept={[...policy.types[kind].mimeTypes,...policy.types[kind].extensions].join(",")}
            className="min-h-11 w-full min-w-0 rounded border bg-background p-2 text-sm file:me-2 file:max-w-full" disabled={phase==="uploading"||phase==="verify"||phase==="failed"}
            onChange={event=>selectFile(event.currentTarget.files?.[0])}/>
        </label>}
        {policy&&<p className="text-xs">{tr("Allowed files","קבצים מותרים","Επιτρεπόμενα αρχεία")}: <bdi dir="ltr">{policy.types[kind].extensions.join(", ")}</bdi> · {tr("Maximum","מקסימום","Μέγιστο")} <bdi dir="ltr">{safeFileSize(policy.types[kind].maxBytes,locale==="he"?"he":locale==="el"?"el":"en")}</bdi></p>}
        {file&&<LocalFilePreview key={file.name+":"+file.lastModified+":"+file.size} file={file} type={kind} tr={tr} locale={locale==="he"?"he":locale==="el"?"el":"en"}/>}
        <div className="flex flex-wrap gap-2">
          {phase==="selected"&&<Button type="button" className="min-h-11 max-w-full whitespace-normal" disabled={!policy?.uploadAvailable} onClick={async()=>{await attach();}}>
            {tr("Upload and verify file","העלאת הקובץ ואימותו","Μεταφόρτωση και επαλήθευση αρχείου")}
          </Button>}
          {phase==="verify"&&<Button type="button" className="min-h-11 max-w-full whitespace-normal" disabled={!policy} onClick={async()=>{await attach(true);}}>
            {tr("Verify upload again","אימות ההעלאה מחדש","Επαλήθευση μεταφόρτωσης ξανά")}
          </Button>}
          {(file&&phase!=="attached"||phase==="failed")&&<Button type="button" variant="outline" className="min-h-11 max-w-full whitespace-normal" onClick={clear}>
            {tr("Cancel selected file","ביטול הקובץ שנבחר","Ακύρωση επιλεγμένου αρχείου")}
          </Button>}
          {template.media&&phase!=="uploading"&&<Button type="button" variant="outline" className="min-h-11 max-w-full whitespace-normal"
            onClick={()=>{clear();onSelection?.({type:kind});}}>
            {tr("Remove attached file","הסרת הקובץ המצורף","Αφαίρεση συνημμένου αρχείου")}
          </Button>}
        </div>
        {phase==="uploading"&&<p role="status" className="text-sm">{tr("Uploading the source file to private application storage and verifying its reference…",
          "מעלה את קובץ המקור לאחסון הפרטי של המערכת ומאמת את ההפניה…","Μεταφόρτωση του αρχείου στον ιδιωτικό χώρο της εφαρμογής και επαλήθευση της αναφοράς…")}</p>}
        {phase==="attached"&&<p role="status" className="text-sm">{tr("File verified and attached to this language's unsaved draft.",
          "הקובץ אומת וצורף לטיוטה שטרם נשמרה בשפה זו.","Το αρχείο επαληθεύτηκε και επισυνάφθηκε στο μη αποθηκευμένο πρόχειρο αυτής της γλώσσας.")}</p>}
        <p className="text-xs">{tr("Uploading stores a private immutable source file, not a WhatsApp message. Only saving the campaign attaches its reference. Canceling does not send; an explicitly uploaded unused file may remain in private storage.",
          "העלאה שומרת קובץ מקור פרטי וקבוע, לא הודעת WhatsApp. רק שמירת הקמפיין מצרפת את ההפניה. ביטול אינו שולח; קובץ שהועלה במפורש ולא נוצל עשוי להישאר באחסון פרטי.",
          "Η μεταφόρτωση αποθηκεύει αμετάβλητο ιδιωτικό αρχείο, όχι μήνυμα WhatsApp. Μόνο η αποθήκευση της καμπάνιας συνδέει την αναφορά. Η ακύρωση δεν αποστέλλει τίποτα· ένα ήδη μεταφορτωμένο αχρησιμοποίητο αρχείο μπορεί να παραμείνει στην ιδιωτική αποθήκευση.")}</p>
      </>}
    </>}
    {error&&<p role="alert" className="rounded border border-destructive bg-background p-2 text-sm text-foreground">{error}</p>}
  </fieldset>;
}
