const $ = id => document.getElementById(id);
const show = (name, text) => { $(name === "Workspace" ? "workspace" : name.toLowerCase()+"-status").textContent = text; };
let bound = [];
let busy = false;
const reopened = new Set();
let settingsDirty = false;
let pendingFrameBind = null;
function reset() {
  bound = [];
  for (const name of ["muse", "exrem", "chatgpt"]) $(name+"-thread").textContent = "";
  for (const id of ["dry","send","tile"]) $(id).disabled=true;
}
const isChatgptChatUrl = url => /^https:\/\/chatgpt\.com\/c\/[A-Za-z0-9-]+$/.test(url ?? "");
for (const id of ["muse","dot"]) $(id).oninput=()=>{ settingsDirty=true; pendingFrameBind=null; reset(); };
import {operate} from "./operation.js";
const isDotTitle = title => /^(?:Exrem|Dot)$/i.test(title ?? "");
// A saved Muse title is only a hint. Titles drift as a conversation loads,
// gets renamed, or was stored as the generic placeholder "Muse" by the
// live-panel path. The saved URL is the identity; a missing or generic
// title must never block automatic binding.
const realMuseTitle = saved => {
  const title = saved?.title?.trim();
  return title && title !== "Muse" ? title : null;
};
const {agentDotUrl, embeddedPanels} = await chrome.storage.local.get(["agentDotUrl", "embeddedPanels"]);
$("embedded").checked = embeddedPanels !== false;
$("dot").value = agentDotUrl || "";
// Self-update: page code is read from disk on every open, but the loaded
// extension (manifest, injected scripts, service worker) refreshes only
// on an extension reload. Browsers do not reload an unpacked extension
// when its files change on disk; Edge kept serving the old build after a
// file update, so panels bound with stale code. The installer drops
// update.json beside the package; when its version differs from the
// loaded manifest, reload once so everything runs the files on disk.
let reloading = false;
try {
  const target = await (await fetch("update.json", {cache:"no-store"})).json();
  if (target?.version && target.version !== chrome.runtime.getManifest().version &&
      sessionStorage.getItem("musedotReloadTarget") !== target.version) {
    sessionStorage.setItem("musedotReloadTarget", target.version);
    reloading = true;
    chrome.runtime.reload();
  }
} catch {}
if (reloading) throw Error("Reloading the extension to apply the update on disk.");
function action(id,fn) {
  $(id).onclick=()=>runAction(fn);
}
async function runAction(fn) {
    if (busy) return;
    busy = true;
    const buttons=[...document.querySelectorAll("button:not([data-layout]):not(#full-screen),input,textarea,select")];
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
  $("muse").replaceChildren(new Option("Choose a Muse conversation",""));
  const tabs = await chrome.tabs.query({url:"https://muse.ai/*"});
  for (const tab of tabs) {
    $("muse").add(new Option(tab.title + " (tab " + tab.id + ")", tab.id));
  }
  return tabs;
}
// In live-panel mode the Muse dropdown lists conversations, not tabs:
// open Muse tabs plus the chats in the bound Muse page sidebar (his
// Muse chats and side chats). Picking one loads it into the panel and
// saves it, like the ChatGPT dropdown. It was empty before because
// nothing ever filled it in this mode.
async function recordMuseHistory(entry) {
  if (!entry?.url) return;
  try {
    const {museChatHistory: history = []} = await chrome.storage.local.get("museChatHistory");
    const next = [entry, ...history.filter(item => item.url !== entry.url)].slice(0, 30);
    await chrome.storage.local.set({museChatHistory: next});
  } catch {}
}
async function populateMuseDropdown() {
  if (!$("embedded").checked) return;
  try {
    const {rememberedMuse: saved, museChatHistory: history = []} = await chrome.storage.local.get(["rememberedMuse","museChatHistory"]);
    const byUrl = new Map();
    for (const item of history) {
      if (item?.url && !byUrl.has(item.url)) byUrl.set(item.url, item.title || item.url);
    }
    const route = bound.find(r => r.name === "Muse");
    if (route) {
      try {
        const result = await step(route, "list");
        for (const chat of result?.chats ?? []) {
          if (chat?.url && !byUrl.has(chat.url)) byUrl.set(chat.url, chat.title || chat.url);
        }
        if (result?.current?.url) {
          if (!byUrl.has(result.current.url)) byUrl.set(result.current.url, result.current.title || result.current.url);
          void recordMuseHistory(result.current);
        }
      } catch {}
    }
    const tabs = await chrome.tabs.query({url:"https://muse.ai/*"});
    for (const tab of tabs) {
      if (tab.url && tab.url !== "https://muse.ai/" && !byUrl.has(tab.url)) byUrl.set(tab.url, tab.title || tab.url);
    }
    if (saved?.url && saved.url !== "https://muse.ai/" && !byUrl.has(saved.url)) {
      byUrl.set(saved.url, realMuseTitle(saved) ?? "Saved Muse conversation");
    }
    const current = $("muse").value;
    $("muse").replaceChildren(new Option("Choose a Muse conversation",""));
    for (const [url, title] of byUrl) $("muse").add(new Option(title, url));
    const wanted = current && byUrl.has(current) ? current : saved?.url;
    if (wanted && byUrl.has(wanted)) $("muse").value = wanted;
  } catch {}
}
$("muse").addEventListener("change", () => {
  if (!$("embedded").checked) return;
  void runAction(async () => {
    const url = $("muse").value;
    if (!url) return;
    const title = $("muse").selectedOptions?.[0]?.textContent ?? "";
    await chrome.storage.local.set({rememberedMuse:{url, ...(title && title !== "Muse" ? {title} : {})}});
    await bindFrames();
  });
});
// The ChatGPT panel remembers the last conversation it showed. When Gev
// opens a different chat inside the panel, the frame navigates without
// any bind; sync the saved chat from the live frame so the next open
// reloads the conversation he was actually on.
async function syncChatgptMemory() {
  if (!$("embedded").checked) return;
  try {
    const tab = await chrome.tabs.getCurrent();
    if (!tab?.id) return;
    const frames = await chrome.webNavigation.getAllFrames({tabId: tab.id});
    const frame = frames.find(f => f.parentFrameId === 0 && isChatgptChatUrl(f.url) && !f.errorOccurred);
    if (!frame) return;
    const {rememberedChatgpt: saved} = await chrome.storage.local.get("rememberedChatgpt");
    if (saved?.url !== frame.url) {
      await chrome.storage.local.set({rememberedChatgpt:{url: frame.url}});
    }
  } catch {}
}
chrome.webNavigation?.onCommitted?.addListener(details => {
  if (details.tabId && isChatgptChatUrl(details.url)) void syncChatgptMemory();
});
// The Muse panel remembers its last chat the same way. Muse side
// chats live at muse.ai/thread/<id> and the main chat at muse.ai/; he
// switches through the app chat switcher inside the panel. A frame URL
// is saved only after two sightings, so a passing redirect at load
// never overwrites the saved chat.
let museUrlCandidate = null;
const isMuseChatUrl = url => {
  try {
    const parsed = new URL(url ?? "");
    return parsed.origin === "https://muse.ai" && (parsed.pathname === "/" || /^\/thread\/[A-Za-z0-9-]+$/.test(parsed.pathname));
  } catch { return false; }
};
async function syncMuseMemory() {
  if (!$("embedded").checked) return;
  try {
    const tab = await chrome.tabs.getCurrent();
    if (!tab?.id) return;
    const frames = await chrome.webNavigation.getAllFrames({tabId: tab.id});
    const frame = frames.find(f => f.parentFrameId === 0 && isMuseChatUrl(f.url) && !f.errorOccurred);
    if (!frame) return;
    if (museUrlCandidate !== frame.url) {
      museUrlCandidate = frame.url;
      return;
    }
    const {rememberedMuse: saved} = await chrome.storage.local.get("rememberedMuse");
    if (saved?.url === frame.url) return;
    await chrome.storage.local.set({rememberedMuse:{url: frame.url}});
    const isThread = frame.url.includes("/thread/");
    void recordMuseHistory({url: frame.url, title: isThread ? "Muse side chat" : "Main chat"});
  } catch {}
}
async function findChatgpt() {
  const current = $("chatgpt").value;
  $("chatgpt").replaceChildren(new Option("Select a ChatGPT conversation",""));
  const tabs = (await chrome.tabs.query({url:"https://chatgpt.com/*"})).filter(tab => isChatgptChatUrl(tab.url) || tab.url === "https://chatgpt.com/");
  for (const tab of tabs) {
    $("chatgpt").add(new Option(tab.title + " (tab " + tab.id + ")", tab.id));
  }
  if (current && tabs.some(tab => String(tab.id) === current)) $("chatgpt").value = current;
  return tabs;
}
$("chatgpt").addEventListener("change", () => {
  if (!$("embedded").checked) {
    settingsDirty = true;
    pendingFrameBind = null;
    reset();
    return;
  }
  void runAction(async () => {
    const id = Number($("chatgpt").value);
    if (!id) return;
    const tab = await chrome.tabs.get(id);
    if (!isChatgptChatUrl(tab.url) && tab.url !== "https://chatgpt.com/") throw Error("Select a ChatGPT conversation tab");
    await chrome.storage.local.set({rememberedChatgpt:{id:tab.id, url:tab.url, title:tab.title}});
    await bindFrames();
  });
});
action("list", detectAndBind);
action("list-chatgpt", detectAndBind);
$("embedded").onchange = () => runAction(async () => {
  pendingFrameBind=null;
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
action("view-chatgpt",async()=>{
  if ($("embedded").checked) return bindFrames();
  if(!$("chatgpt").value) throw Error("Select a ChatGPT tab");
  const t=await chrome.tabs.update(Number($("chatgpt").value),{active:true});
  await chrome.windows.update(t.windowId,{focused:true});
});
async function step(route,phase,prompt="",replaceDraft=false) {
  const target=route.documentId ? {tabId:route.id,documentIds:[route.documentId]} : {tabId:route.id};
  const [frame]=await chrome.scripting.executeScript({target,func:operate,args:[route.name,route.url,phase,route.token,prompt,replaceDraft,route.expectedTitle ?? null]});
  if(frame?.result?.error) throw Error(frame.result.error);
  if(!frame?.result) throw Error(frame?.error?.message || "Destination check failed");
  route.documentId=frame.documentId;
  if (phase === "snapshot") return frame.result.text;
  if (phase === "list") return frame.result;
  if (phase === "health") return frame.result.healthy === true;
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
async function bind(savedMuse = null, savedChatgpt = null) {
  if ($("embedded").checked) return bindFrames();
  reset();
  const url=exactDotUrl();
  if (!$("muse").value) throw Error("Select the Muse conversation first");
  const muse=await chrome.tabs.get(Number($("muse").value));
  const matches=(await chrome.tabs.query({url:"https://chatgpt.com/*"})).filter(t=>t.url===url && isDotTitle(t.title));
  if(matches.length!==1)throw Error("Exactly one matching Dot tab required");
  if (savedMuse && muse.url !== savedMuse.url) throw Error("Saved Muse route changed.");
  const tabs=[["Muse",muse],["Exrem",matches[0]]];
  let gptTab = null;
  if ($("chatgpt").value) {
    gptTab = await chrome.tabs.get(Number($("chatgpt").value));
    if (!isChatgptChatUrl(gptTab.url) && gptTab.url !== "https://chatgpt.com/") throw Error("Select a ChatGPT conversation tab");
    if (savedChatgpt && gptTab.url !== savedChatgpt.url) throw Error("Saved ChatGPT route changed.");
    tabs.push(["ChatGPT", gptTab]);
  }
  const routes=tabs.map(([name,t])=>({name,id:t.id,url:t.url,expectedTitle:name === "ChatGPT" ? null : t.title,token:crypto.randomUUID()}));
    if (await all(routes,"bind")) {
    await chrome.storage.local.set({
      agentDotUrl:url,
      rememberedMuse:{id:muse.id, url:muse.url, title:muse.title},
      ...(gptTab ? {rememberedChatgpt:{id:gptTab.id, url:gptTab.url, title:gptTab.title}} : {})
    });
    bound=routes;
    settingsDirty=false;
    await refreshPanels();
  }
}
action("bind", async () => {
  if ($("embedded").checked) pendingFrameBind=exactDotUrl();
  await bind();
});

function showLivePanels(enabled) {
  for (const name of ["muse", "exrem", "chatgpt"]) {
    const frame = $(name+"-frame");
    frame.hidden = !enabled;
    $(name+"-thread").hidden = enabled;
    if (!enabled) frame.removeAttribute("src");
  }
}

// A saved ChatGPT conversation can be one ChatGPT itself cannot open
// ("We couldn't open this chat"): its page has no composer, so the panel
// would retry that dead chat forever. After repeated failures over two
// minutes, drop the saved chat and fall back to ChatGPT home.
let gptFailUrl = null;
let gptFailCount = 0;
let gptFailSince = 0;
async function noteChatgptOutcome(savedGpt) {
  if (!isChatgptChatUrl(savedGpt?.url)) return;
  if (bound.some(route => route.name === "ChatGPT" && route.url === savedGpt.url)) {
    gptFailUrl = null;
    gptFailCount = 0;
    return;
  }
  if (gptFailUrl !== savedGpt.url) {
    gptFailUrl = savedGpt.url;
    gptFailCount = 0;
    gptFailSince = Date.now();
  }
  gptFailCount += 1;
  if (gptFailCount >= 5 && Date.now() - gptFailSince >= 120000) {
    await chrome.storage.local.remove("rememberedChatgpt");
    gptFailUrl = null;
    gptFailCount = 0;
    show("ChatGPT", "Saved chat would not open. Switched to a new chat.");
  }
}

async function bindFrames() {
  showLivePanels(true);
  const {rememberedMuse: saved, rememberedChatgpt: savedGpt} = await chrome.storage.local.get(["rememberedMuse","rememberedChatgpt"]);
  const muse = new URL(saved?.url ?? "https://muse.ai/");
  if (muse.origin !== "https://muse.ai") throw Error("Saved Muse URL is invalid.");
  if (!$("dot").value.trim()) {
    show("Exrem","Enter your exact Dot URL and click Bind.");
    return;
  }
  const dot = exactDotUrl();
  const definitions = [["Muse",muse.href],["Exrem",dot]];
  // The ChatGPT panel binds on its own: the saved conversation when one
  // is saved, otherwise ChatGPT home (a new chat) with no pick needed.
  definitions.push(["ChatGPT", isChatgptChatUrl(savedGpt?.url) ? new URL(savedGpt.url).href : "https://chatgpt.com/"]);
  const gptTabs = await findChatgpt();
  if (savedGpt?.url) {
    const match = gptTabs.find(tab => tab.url === savedGpt.url);
    if (match) $("chatgpt").value = String(match.id);
  }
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
    await chrome.declarativeNetRequest.updateSessionRules({removeRuleIds:[100,101,102],addRules:rules});
    for (const [name,url] of definitions) {
      const element = $(name.toLowerCase()+"-frame");
      if (element.getAttribute("src")!==url) element.src=url;
      show(name,"Loading live chat.");
    }
    return;
  }
  const frames = await chrome.webNavigation.getAllFrames({tabId:tab.id});
  const sameUrl = (a,b) => typeof a === "string" && a.replace(/\/$/,"") === b.replace(/\/$/,"");
  const routes = [];
  for (const [name,url] of definitions) {
    // With no saved conversation the ChatGPT frame may sit at home or at
    // a /c/ URL (a prompt sent from home lands in a new conversation).
    const matches = frames.filter(frame=>frame.parentFrameId===0 && !frame.errorOccurred &&
      (sameUrl(frame.url,url) || (name==="ChatGPT" && url==="https://chatgpt.com/" && (frame.url.replace(/\/$/,"")==="https://chatgpt.com" || isChatgptChatUrl(frame.url)))));
    if (matches.length!==1) {
      show(name,"Waiting for the exact live chat.");
      continue;
    }
    routes.push({name,url:matches[0].url,id:tab.id,documentId:matches[0].documentId,expectedTitle:name==="Muse" ? realMuseTitle(saved) : null,token:crypto.randomUUID()});
  }
  // The Muse and Dot pair is required. The ChatGPT route joins when its
  // frame is ready and never blocks the pair.
  if (routes.filter(route=>route.name!=="ChatGPT").length!==2) return;
  const gptRoute = routes.find(route=>route.name==="ChatGPT");
  void noteChatgptOutcome(savedGpt);
  const pairStable = ["Muse","Exrem"].every(name => {
    const current = bound.find(route=>route.name===name);
    const next = routes.find(route=>route.name===name);
    return current && next && current.documentId === next.documentId;
  });
  if (pairStable) {
    void populateMuseDropdown();
    // The pair is already bound to these frames. Only the ChatGPT route
    // can be new; bind it alone instead of rebinding the pair.
    if (!gptRoute || bound.some(route=>route.name==="ChatGPT")) return;
    if (await all([gptRoute],"bind")) {
      if (isChatgptChatUrl(gptRoute.url)) await chrome.storage.local.set({rememberedChatgpt:{url:gptRoute.url}});
      bound=[...bound, gptRoute];
      settingsDirty=false;
      pendingFrameBind=null;
    }
    return;
  }
  if (await all(routes,"bind")) {
    const rememberedMuse = {url:muse.href, ...(saved?.id ? {id:saved.id} : {}), ...(realMuseTitle(saved) ? {title:realMuseTitle(saved)} : {})};
    await chrome.storage.local.set({agentDotUrl:dot, rememberedMuse,
      ...(gptRoute && isChatgptChatUrl(gptRoute.url) ? {rememberedChatgpt:{url:gptRoute.url}} : {})});
    bound=routes;
    settingsDirty=false;
    pendingFrameBind=null;
    void populateMuseDropdown();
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
  await chrome.declarativeNetRequest.updateSessionRules({removeRuleIds:[100,101,102]});
  const tabs = await findMuse();
  const {rememberedMuse:saved} = await chrome.storage.local.get("rememberedMuse");
  const matching = tabs.filter(tab => tab.url === saved?.url);
  const selected = matching.find(tab => tab.id === saved?.id)
    ?? (matching.length === 1 ? matching[0] : null);
  if (saved && !tabs.some(tab => tab.url === saved.url || tab.pendingUrl === saved.url) && new URL(saved.url).origin === "https://muse.ai") {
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
  const exactTabs = dotTabs.filter(tab => tab.url === url && isDotTitle(tab.title));
  if (exactTabs.length !== 1) {
    show("Exrem", exactTabs.length ? "Close duplicate tabs for the exact Dot." : "Waiting for the exact Dot.");
    return;
  }
  if (!selected || !saved) return;
  reopened.delete(url);
  reopened.delete(selected.url);
  // Restore the saved ChatGPT chat the same way: reopen it if needed and
  // preselect its tab. It joins the bind only when its exact tab is here.
  // With nothing saved, auto-select an open ChatGPT tab: a conversation
  // first, then the ChatGPT home tab. No pick is needed from the user.
  const gptTabs = await findChatgpt();
  const {rememberedChatgpt: savedGpt} = await chrome.storage.local.get("rememberedChatgpt");
  let gptReady = null;
  if (!isChatgptChatUrl(savedGpt?.url)) {
    const auto = gptTabs.find(tab => isChatgptChatUrl(tab.url)) ?? gptTabs.find(tab => tab.url === "https://chatgpt.com/");
    if (auto) $("chatgpt").value = String(auto.id);
  }
  if (isChatgptChatUrl(savedGpt?.url)) {
    const matching = gptTabs.filter(tab => tab.url === savedGpt.url);
    const gptSelected = matching.find(tab => tab.id === savedGpt.id) ?? (matching.length === 1 ? matching[0] : null);
    if (!gptTabs.some(tab => tab.url === savedGpt.url || tab.pendingUrl === savedGpt.url)) {
      await openInBackground(savedGpt.url);
    }
    if (gptSelected) {
      $("chatgpt").value = String(gptSelected.id);
      gptReady = savedGpt;
      reopened.delete(savedGpt.url);
    } else if (matching.length > 1) {
      show("ChatGPT", "Close duplicate tabs for the saved ChatGPT chat.");
    }
  }
  await bind(saved, gptReady);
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
// Only recover already saved destinations. Never send prompts or change drafts.
let checking = false;
async function checkBindings() {
  if (busy || checking || (settingsDirty && !pendingFrameBind) || document.activeElement === $("muse") || document.activeElement === $("dot") || document.activeElement === $("chatgpt")) return;
  checking = true;
  try {
    if (pendingFrameBind && $("embedded").checked && pendingFrameBind === $("dot").value.trim()) {
      await runAction(bindFrames);
      return;
    }
    const {agentDotUrl:savedDot, rememberedMuse:savedMuse, rememberedChatgpt:savedGpt} = await chrome.storage.local.get(["agentDotUrl","rememberedMuse","rememberedChatgpt"]);
    if (!savedMuse?.url || !savedDot || savedDot !== $("dot").value.trim()) return;
    if (busy || settingsDirty) return;
    const chatgptPending = $("embedded").checked && !bound.some(route => route.name === "ChatGPT");
    await syncChatgptMemory();
    await syncMuseMemory();
    const snapshot = [...bound];
    if (snapshot.length >= 2) {
      const results = await Promise.allSettled(snapshot.map(route => step(route,"health")));
      if (busy || settingsDirty || snapshot.some((route,i) => bound[i] !== route)) return;
      if (results.every(result => result.status === "fulfilled" && result.value === true)) {
        if (!chatgptPending) {
          void populateMuseDropdown();
          await refreshPanels();
          return;
        }
      } else {
        reset();
        show("Workspace","Binding lost. Reconnecting to the saved conversations.");
      }
    }
    if (!busy && !settingsDirty) await runAction(detectAndBind);
  } catch (error) {
    if (!busy && !settingsDirty) show("Workspace",error.message);
  } finally {
    checking = false;
  }
}
// Saved destinations already survive reloads in chrome.storage.local.
// The first check may have just opened the saved pages. Probe for their
// composers during startup rather than waiting through the steady-state timer.
// A cold standalone window can need far longer than the first fast window:
// sign-in redirects and slow first paints routinely pass 20 seconds. Keep
// probing at a slower pace until the pair binds, the settings change, or
// the long startup budget ends; the 30-second check remains after that.
const STARTUP_RETRY_MS = 500;
const STARTUP_SLOW_MS = 3000;
const STARTUP_FAST_ATTEMPTS = 40;
const STARTUP_MAX_ATTEMPTS = 240;
const bindingComplete = () =>
  bound.some(route => route.name === "Muse") && bound.some(route => route.name === "Exrem") &&
  (!$("embedded").checked || bound.some(route => route.name === "ChatGPT"));
async function bindOnPageLoad(attempts = STARTUP_MAX_ATTEMPTS, elapsed = 0) {
  const saved = await chrome.storage.local.get(["rememberedMuse","rememberedChatgpt"]);
  if (settingsDirty || bindingComplete()) return;
  // No auto-select for a first-use install with an empty or incomplete pair.
  if (!$("dot").value.trim()) return;
  if (!saved.rememberedMuse?.url) return;
  await checkBindings();
  if (settingsDirty || bindingComplete() || attempts <= 1) return;
  const delay = elapsed < STARTUP_FAST_ATTEMPTS ? STARTUP_RETRY_MS : STARTUP_SLOW_MS;
  setTimeout(() => { void bindOnPageLoad(attempts - 1, elapsed + 1).catch(reportStartupError); }, delay);
}
function reportStartupError(error) {
  if (!busy && !settingsDirty) show("Workspace",error.message);
}
setInterval(checkBindings,30000);
await bindOnPageLoad().catch(reportStartupError);
