const $ = id => document.getElementById(id);
const show = (name, text) => { $(name === "Workspace" ? "workspace" : name.toLowerCase()+"-status").textContent = text; };
let bound = [];
let busy = false;
const reopened = new Set();
function reset() {
  bound = [];
  for (const name of ["muse", "exrem"]) $(name+"-thread").textContent = "";
  for (const id of ["dry","send","tile"]) $(id).disabled=true;
}
for (const id of ["muse","dot"]) $(id).oninput=reset;
import {operate} from "./operation.js";
const {agentDotUrl, rememberedMuse, embeddedPanels} = await chrome.storage.local.get(["agentDotUrl", "rememberedMuse", "embeddedPanels"]);
$("embedded").checked = embeddedPanels !== false;
$("dot").value = agentDotUrl || "";
function action(id,fn) {
  $(id).onclick=()=>runAction(fn);
}
async function runAction(fn) {
    if (busy) return;
    busy = true;
    const buttons=[...document.querySelectorAll("button,input,textarea,select")];
    buttons.forEach(e=>e.disabled=true);
    $("workspace").textContent = "";
    try {await fn()} catch(e){show("Workspace",e.message)}
    finally {
      buttons.forEach(e=>e.disabled=false);
      for(const key of ["dry","send"]) $(key).disabled=!bound.length;
      $("tile").disabled=!bound.length || $("embedded").checked;
      busy = false;
    }
}
async function findMuse() {
  reset();
  $("muse").replaceChildren(new Option("Select an open tab",""));
  const tabs = await chrome.tabs.query({url:"https://muse.ai/*"});
  for (const tab of tabs) {
    $("muse").add(new Option(tab.title + " (tab " + tab.id + ")", tab.id));
  }
  return tabs;
}
action("list", detectAndBind);
$("embedded").onchange = () => runAction(async () => {
  await chrome.storage.local.set({embeddedPanels:$("embedded").checked});
  reset();
  await detectAndBind();
});
action("view",async()=>{
  if ($("embedded").checked) return bindFrames();
  if(!$("muse").value) throw Error("Select a Muse tab");
  const t=await chrome.tabs.update(Number($("muse").value),{active:true});
  await chrome.windows.update(t.windowId,{focused:true});
});
async function step(route,phase,prompt="",replaceDraft=false) {
  const target=route.documentId ? {tabId:route.id,documentIds:[route.documentId]} : {tabId:route.id};
  const [frame]=await chrome.scripting.executeScript({target,func:operate,args:[route.name,route.url,phase,route.token,prompt,replaceDraft,route.expectedTitle ?? null]});
  if(frame?.result?.error) throw Error(frame.result.error);
  if(!frame?.result) throw Error(frame?.error?.message || "Destination check failed");
  route.documentId=frame.documentId;
  if (phase === "snapshot") return frame.result.text;
  if (frame.result.conflict) {
    show(route.name,"Draft will be replaced by Send All");
    return false;
  }
  show(route.name,frame.result);
  return true;
}
async function all(routes,phase,prompt, replaceDraft=false) {
  const result=await Promise.allSettled(routes.map(route=>step(route,phase,prompt,replaceDraft)));
  result.forEach((r,i)=>{if(r.status==="rejected")show(routes[i].name,r.reason.message)});
  return result.every(r=>r.status==="fulfilled" && r.value !== false);
}
function exactDotUrl() {
  const url = $("dot").value.trim();
  if (!/^https:\/\/chatgpt\.com\/dots\/[A-Za-z0-9~_-]+$/.test(url)) throw Error("Enter the exact Dot URL");
  return url;
}
action("open-dot", async () => {
  if ($("embedded").checked) return bindFrames();
  const url = exactDotUrl();
  const existing = (await chrome.tabs.query({url:"https://chatgpt.com/*"})).find(t=>t.url===url);
  if (existing) {
    await chrome.tabs.update(existing.id,{active:true});
    await chrome.windows.update(existing.windowId,{focused:true});
  } else {
    await chrome.tabs.create({url});
  }
});
async function bind() {
  if ($("embedded").checked) return bindFrames();
  reset();
  const url=exactDotUrl();
  if (!$("muse").value) throw Error("Select the Muse conversation first");
  const muse=await chrome.tabs.get(Number($("muse").value));
  const matches=(await chrome.tabs.query({url:"https://chatgpt.com/*"})).filter(t=>t.url===url && t.title==="Exrem");
  if(matches.length!==1)throw Error("Exactly one matching Exrem tab required");
  const tabs=[["Muse",muse],["Exrem",matches[0]]];
  const routes=tabs.map(([name,t])=>({name,id:t.id,url:t.url,token:crypto.randomUUID()}));
    if (await all(routes,"bind")) {
    await chrome.storage.local.set({
      agentDotUrl:url,
      rememberedMuse:{id:muse.id, url:muse.url, title:muse.title}
    });
    bound=routes;
    await refreshPanels();
  }
}
action("bind", bind);

function showLivePanels(enabled) {
  for (const name of ["muse", "exrem"]) {
    const frame = $(name+"-frame");
    frame.hidden = !enabled;
    $(name+"-thread").hidden = enabled;
    if (!enabled) frame.removeAttribute("src");
  }
}

async function bindFrames() {
  showLivePanels(true);
  const {rememberedMuse: saved} = await chrome.storage.local.get("rememberedMuse");
  const muse = new URL(saved?.url ?? "https://muse.ai/");
  if (muse.origin !== "https://muse.ai") throw Error("Saved Muse URL is invalid.");
  if (!$("dot").value.trim()) {
    show("Exrem","Enter your exact Dot URL and click Bind.");
    return;
  }
  const dot = exactDotUrl();
  const definitions = [["Muse",muse.href],["Exrem",dot]];
  const headers = ["x-frame-options","content-security-policy"].map(header=>({header,operation:"remove"}));
  const tab = await chrome.tabs.getCurrent();
  if (!tab?.id) throw Error("Open the workspace in a Chrome tab.");
  const rules = definitions.map(([name,url],index)=>({
    id:100+index, priority:1,
    action:{type:"modifyHeaders",responseHeaders:headers},
    condition:{
      urlFilter:"|"+url+"|",
      initiatorDomains:[chrome.runtime.id],
      tabIds:[tab.id],
      resourceTypes:["sub_frame"]
    }
  }));
  const changed = definitions.some(([name,url])=>$(name.toLowerCase()+"-frame").getAttribute("src")!==url);
  if (changed) {
    reset();
    await chrome.declarativeNetRequest.updateSessionRules({removeRuleIds:[100,101],addRules:rules});
    for (const [name,url] of definitions) {
      const element = $(name.toLowerCase()+"-frame");
      if (element.getAttribute("src")!==url) element.src=url;
      show(name,"Loading live chat.");
    }
    return;
  }
  const frames = await chrome.webNavigation.getAllFrames({tabId:tab.id});
  const routes = [];
  for (const [name,url] of definitions) {
    const matches = frames.filter(frame=>frame.parentFrameId===0 && frame.url===url && !frame.errorOccurred);
    if (matches.length!==1) {
      show(name,"Waiting for the exact live chat.");
      continue;
    }
    routes.push({name,url,id:tab.id,documentId:matches[0].documentId,expectedTitle:name==="Muse" && saved?.title !== "Muse" ? saved?.title : null,token:crypto.randomUUID()});
  }
  if (routes.length!==2) return;
  if (await all(routes,"bind")) {
    await chrome.storage.local.set({agentDotUrl:dot});
    bound=routes;
  }
}

async function openInBackground(url) {
  if (reopened.has(url)) return;
  reopened.add(url);
  try {
    await chrome.tabs.create({url, active:false});
  } catch (error) {
    reopened.delete(url);
    throw error;
  }
}

async function detectAndBind() {
  if ($("embedded").checked) return bindFrames();
  showLivePanels(false);
  await chrome.declarativeNetRequest.updateSessionRules({removeRuleIds:[100,101]});
  const tabs = await findMuse();
  const saved = (await chrome.storage.local.get("rememberedMuse")).rememberedMuse ?? rememberedMuse;
  const matching = tabs.filter(tab => tab.url === saved?.url && tab.title === saved.title);
  const selected = matching.find(tab => tab.id === saved?.id)
    ?? (matching.length === 1 ? matching[0] : null)
    ?? (!saved && tabs.length === 1 ? tabs[0] : null);
  if (saved && !tabs.length && new URL(saved.url).origin === "https://muse.ai") {
    await openInBackground(saved.url);
  }
  if (selected) $("muse").value = String(selected.id);
  else show("Muse", tabs.length ? "Choose your saved Muse conversation." : "Waiting for the saved Muse conversation.");
  if (!$("dot").value.trim()) {
    show("Exrem", "Enter your exact Dot URL once to enable automatic binding.");
    return;
  }
  const url = exactDotUrl();
  const dotTabs = (await chrome.tabs.query({url:"https://chatgpt.com/*"})).filter(tab => tab.url === url || tab.pendingUrl === url);
  if (!dotTabs.length) await openInBackground(url);
  const exactTabs = dotTabs.filter(tab => tab.url === url && tab.title === "Exrem");
  if (exactTabs.length !== 1) {
    show("Exrem", exactTabs.length ? "Close duplicate tabs for the exact Exrem Dot." : "Waiting for the exact Exrem Dot.");
    return;
  }
  if (!selected) return;
  reopened.delete(url);
  reopened.delete(selected.url);
  await bind();
}
action("tile",async()=>{
  const pair=bound.slice(0,2);
  if(!await all(pair,"inspect"))return;
  const half=Math.floor(screen.availWidth/2);
  for(const [i,r] of pair.entries()){
    const t=await chrome.tabs.get(r.id);
    const bounds={left:(screen.availLeft||0)+half*i,top:screen.availTop||0,width:i?screen.availWidth-half:half,height:screen.availHeight};
    if (t.pinned) throw Error("Select an unpinned conversation tab for tiling");
    const w=await chrome.windows.get(t.windowId,{populate:true});
    if(w.tabs.length===1){await chrome.windows.update(w.id,{state:"normal"});await chrome.windows.update(w.id,bounds);}
    else await chrome.windows.create({tabId:t.id,...bounds});
  }
});
action("dry",()=>all(bound,"inspect",$("prompt").value));
action("send",async()=>{
  const prompt=$("prompt").value;
  if(!prompt.trim())throw Error("Enter a prompt");
  const checks = await Promise.allSettled(bound.map(route => step(route,"inspect",prompt)));
  const failures = checks.filter(result => result.status === "rejected");
  if (failures.length) {
    checks.forEach((result,index) => {
      if (result.status === "rejected") show(bound[index].name,result.reason.message);
    });
    return;
  }
  if(!await all(bound,"prepare",prompt,true))return;
  for (let attempt = 0; attempt < 10; attempt++) {
    if (await all(bound,"verify",prompt)) {
      await all(bound,"send",prompt);
      return;
    }
    await new Promise(resolve=>setTimeout(resolve,250));
  }
  show("Workspace","Neither message was sent. A destination was unable to accept the shared prompt.");
});


async function refreshPanels() {
  if ($("embedded").checked) return;
  for (const route of bound) {
    const panel = $(route.name.toLowerCase()+"-thread");
    try {
      const text = await step(route, "snapshot");
      if (!bound.includes(route)) continue;
      const next = text || "Waiting for conversation messages.";
      if (panel.textContent === next) continue;
      const atBottom = panel.scrollHeight - panel.scrollTop - panel.clientHeight < 32;
      panel.textContent = next;
      if (atBottom) panel.scrollTop = panel.scrollHeight;
    } catch (error) {
      if (bound.includes(route)) panel.textContent = error.message;
    }
  }
}
setInterval(async () => {
  if (busy) return;
  if (bound.length) {
    const results = await Promise.allSettled(bound.map(route => step(route, "snapshot")));
    if (results.some(result => result.status === "rejected")) {
      reset();
    } else {
      await refreshPanels();
    }
    return;
  }
  if (document.activeElement === $("muse") || document.activeElement === $("dot")) return;
  await runAction(detectAndBind);
}, 5000);

await runAction(detectAndBind);
