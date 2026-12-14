import React, { useState } from "react";
import { createRoot } from "react-dom/client";
import { TemplateTargetPicker } from "../../src/pages/instance/Settings/TemplateTargetPicker";
import { templateTargetOptions, type TemplateTargetScope } from "../../src/lib/template-targets";
const options = templateTargetOptions([
 {instanceId:"a",remoteJid:"123@s.whatsapp.net",pushName:"Alice"},
 {instanceId:"a",remoteJid:"456@lid",pushName:"Alice"},
 {instanceId:"a",remoteJid:"789@g.us",pushName:"Community"},
 {instanceId:"b",remoteJid:"999@s.whatsapp.net",pushName:"Foreign"}
], "a");
function Fixture() {
 const [scope,setScope] = useState<TemplateTargetScope>("contact");
 const [value,setValue] = useState("");
 const [failed,setFailed] = useState(false);
 return <><button onClick={()=>{setScope("group");setValue("");}}>Group mode</button><button onClick={()=>setFailed(true)}>Simulate load failure</button><TemplateTargetPicker key={scope} scope={scope} value={value} onChange={setValue} options={failed?[]:options} loading={false} failed={failed}/><output data-testid="selected">{value}</output></>;
}
createRoot(document.getElementById("root")!).render(<Fixture/>);
