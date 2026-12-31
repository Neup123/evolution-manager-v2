export function formatCampaignDateTime(value:string, language:string):string {
  const date=new Date(value);
  const locale=language.toLowerCase().split("-")[0];
  if(!Number.isFinite(date.getTime())) return locale==="he"?"תאריך לא זמין":locale==="el"?"Η ημερομηνία δεν είναι διαθέσιμη":"Date unavailable";
  try { return new Intl.DateTimeFormat(language,{dateStyle:"medium",timeStyle:"short"}).format(date); }
  catch { return new Intl.DateTimeFormat("en",{dateStyle:"medium",timeStyle:"short"}).format(date); }
}

export function formatCampaignDate(value:string, language:string):string {
  const date=new Date(value+"T00:00:00Z");
  const locale=language.toLowerCase().split("-")[0];
  if(!/^\d{4}-\d{2}-\d{2}$/.test(value)||!Number.isFinite(date.getTime())||date.toISOString().slice(0,10)!==value)
    return locale==="he"?"תאריך לא זמין":locale==="el"?"Η ημερομηνία δεν είναι διαθέσιμη":"Date unavailable";
  try { return new Intl.DateTimeFormat(language,{dateStyle:"medium",timeZone:"UTC"}).format(date); }
  catch { return new Intl.DateTimeFormat("en",{dateStyle:"medium",timeZone:"UTC"}).format(date); }
}
