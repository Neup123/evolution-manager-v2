// Input-only validation shared by number-template and campaign editors.
// An exactly empty field means inherit/default; malformed input must never
// become that state. The server alone determines the effective threshold.
export type OptOutPercent = {valid:true;value:number|undefined}|{valid:false;value:undefined};
export function parseOptOutPercent(input:unknown):OptOutPercent {
  if(input==="")return {valid:true,value:undefined};
  if(typeof input!=="string")return {valid:false,value:undefined};
  // Keep support for finite existing fractional values (including exponent
  // notation from Number.toString()) and decimal keyboards using a comma.
  if(!/^(?:\d+(?:[.,]\d*)?|[.,]\d+)(?:[eE][+-]?\d+)?$/.test(input))return {valid:false,value:undefined};
  const value=Number(input.replace(",","."));
  return Number.isFinite(value)&&value>0&&value<=100?{valid:true,value}:{valid:false,value:undefined};
}
// Only an absent persisted property means inherit. A malformed explicit legacy
// value must be deliberately replaced or cleared, never silently normalized
// during an unrelated edit. The neutral marker fails validation until edited.
export function storedOptOutPercent(settings:unknown):string {
  if(!settings||typeof settings!=="object"||!Object.prototype.hasOwnProperty.call(settings,"optOutPausePercent"))return "";
  const value=(settings as {optOutPausePercent?:unknown}).optOutPausePercent;
  return typeof value==="number"?String(value):"—";
}
export function thresholdPercentValid(value:unknown):value is number {
  return typeof value==="number"&&Number.isFinite(value)&&value>0&&value<=100;
}
type Translate=(en:string,he:string,el:string)=>string;
export const thresholdPlaceholder=(tr:Translate)=>tr("Default 5%","ברירת מחדל 5%","Προεπιλογή 5%");
export const thresholdValidation=(tr:Translate)=>tr("Enter a percentage greater than 0 and at most 100","יש להזין אחוז גדול מ־0 ועד 100","Εισαγάγετε ποσοστό μεγαλύτερο από 0 και έως 100");
export const campaignThresholdHelp=(tr:Translate)=>tr(
  "Leave blank to inherit the number threshold (5% when the number has no explicit threshold). A campaign can only make it stricter; it cannot raise the number threshold.",
  "השאירו ריק כדי לרשת את סף המספר (5% כשלא הוגדר סף למספר). קמפיין יכול רק להחמיר את הסף; לא להעלות את סף המספר.",
  "Αφήστε κενό για να κληρονομηθεί το όριο του αριθμού (5% όταν δεν έχει οριστεί ρητό όριο). Η καμπάνια μπορεί μόνο να το μειώσει· δεν μπορεί να αυξήσει το όριο του αριθμού."
);
export const numberThresholdHelp=(tr:Translate)=>tr(
  "Leave blank to use the 5% default. A campaign may only lower this threshold.",
  "השאירו ריק לשימוש בברירת המחדל (5%). קמפיין יכול רק להחמיר את הסף.",
  "Αφήστε κενό για την προεπιλογή 5%. Μια καμπάνια μπορεί μόνο να μειώσει το όριο."
);
