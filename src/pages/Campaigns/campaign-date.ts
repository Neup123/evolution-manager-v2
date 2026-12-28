export function formatCampaignDateTime(value:string, language:string):string {
  const date=new Date(value);
  const locale=language.toLowerCase().split("-")[0];
  if(!Number.isFinite(date.getTime())) return locale==="he"?"תאריך לא זמין":locale==="el"?"Η ημερομηνία δεν είναι διαθέσιμη":"Date unavailable";
  try { return new Intl.DateTimeFormat(language,{dateStyle:"medium",timeStyle:"short"}).format(date); }
  catch { return new Intl.DateTimeFormat("en",{dateStyle:"medium",timeStyle:"short"}).format(date); }
}
