const $ = id => document.getElementById(id);
const show = (name, text) => { const node = $(name === "Workspace" ? "workspace" : name.toLowerCase()+"-status"); node.textContent = text; node.title = text; };
let bound = [];
let busy = false;
const reopened = new Set();
let settingsDirty = false;
let pendingFrameBind = null;
function reset() {
  bound = [];
  for (const name of ["muse", "exrem", "chatgpt", "panel4"]) $(name+"-thread").textContent = "";
  for (const id of ["send","tile"]) $(id).disabled=true;
}
const isChatgptChatUrl = url => /^https:\/\/chatgpt\.com\/c\/[A-Za-z0-9-]+$/.test(url ?? "");
const isDotUrl = url => /^https:\/\/chatgpt\.com\/dots\/[A-Za-z0-9~_-]+/.test(url ?? "");
const isGeminiChatUrl = url => /^https:\/\/gemini\.google\.com\/app\/[A-Za-z0-9_-]+$/.test(url ?? "");
const GEMINI_HOME = "https://gemini.google.com/app";
const isDeepseekChatUrl = url => /^https:\/\/chat\.deepseek\.com\/a\/chat\/s\/[A-Za-z0-9_-]+$/.test(url ?? "");
const DEEPSEEK_HOME = "https://chat.deepseek.com/a/chat";
const isClaudeAiChatUrl = url => /^https:\/\/claude\.ai\/chat\/[A-Za-z0-9-]+$/.test(url ?? "");
const CLAUDEAI_HOME = "https://claude.ai/new";
for (const id of ["dot"]) $(id).oninput=()=>{ settingsDirty=true; pendingFrameBind=null; reset(); };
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
const {agentDotUrl, panel4Provider: savedP4Provider, panel4Visible: savedP4Visible, agentDotUrl2, panel4NewsUrl, customProviders: savedCustoms} = await chrome.storage.local.get(["agentDotUrl", "panel4Provider", "panel4Visible", "agentDotUrl2", "panel4NewsUrl", "customProviders"]);
// Live panels are the only mode now (Gev, 1.24.0): the checkbox is
// gone and embedded panels are always on. embeddedBox pins the old
// toggle value so every bind path takes the live-panel route.
const embeddedBox = {checked: true};
$("dot").value = agentDotUrl || "";
// The optional fourth panel: Gev shows or hides it, and picks what it
// holds (a second ChatGPT, a second Muse, a second Dot, or a news
// page). Both choices persist. It binds only in live-panel mode and
// never blocks the main panels.
// Custom providers (1.18.0): user-added view-only panels, each a
// name, a URL, and a color, stored under customProviders. They join
// every provider dropdown as "custom:<id>" and load in panel four.
let customProviders = Array.isArray(savedCustoms) ? savedCustoms.filter(c => c?.id && c?.url && c?.name) : [];
let panel4Provider = ["chatgpt", "Muse", "dot", "news", "gemini", "deepseek", "claude"].includes(savedP4Provider) || customProviders.some(c => "custom:" + c.id === savedP4Provider) ? savedP4Provider : "chatgpt";
let panel4Visible = savedP4Visible === true;
$("panel4-provider").value = panel4Provider;
$("panel4-dot").value = agentDotUrl2 || "";
$("panel4-news").value = panel4NewsUrl || "https://news.google.com/";
function applyPanel4Chrome() {
  const appEl = $("app");
  if (appEl?.dataset) appEl.dataset.panel4 = panel4Visible ? "on" : "off";
  const addButton = $("panel4-add");
  if (addButton?.setAttribute) {
    addButton.setAttribute("aria-pressed", String(panel4Visible));
    addButton.title = panel4Visible ? "Hide the fourth panel" : "Show the fourth panel";
  }
  const p4AddIcon = $("panel4-add-icon");
  if (p4AddIcon) p4AddIcon.innerHTML = panel4Visible ? '<svg class="p-icon" aria-hidden="true"><use href="#ic-close"/></svg>' : '<svg class="p-icon" aria-hidden="true"><use href="#ic-add"/></svg>';
  const p4IconUse = document.getElementById("panel4-icon-use");
  if (p4IconUse?.setAttribute) {
    const iconFor = {chatgpt: "ic-chatgpt", Muse: "ic-muse", dot: "ic-dot", news: "ic-news", gemini: "ic-gemini", deepseek: "ic-deepseek", claude: "ic-claude"};
    p4IconUse.setAttribute("href", "#" + (panel4Provider.startsWith("custom:") ? "ic-grid" : (iconFor[panel4Provider] ?? "ic-chatgpt")));
  }
  const p4Custom = panel4Provider.startsWith("custom:");
  $("panel4-dot").hidden = panel4Provider !== "dot";
  $("panel4-news").hidden = panel4Provider !== "news";
  $("list-panel4").hidden = panel4Provider === "news" || p4Custom;
  $("view-panel4").hidden = panel4Provider === "news" || p4Custom;
  const p4Select = $("panel4-provider");
  if (p4Select?.dataset) p4Select.dataset.provider = panel4Provider;
  const p4Colors = {chatgpt: "#8fe3c0", Muse: "#ff9ec7", gemini: "#ffdf8a", deepseek: "#a5a0ff", dot: "#c9a7ff", news: "#b8aec4", claude: "#ffb38a"};
  const p4Color = p4Custom ? (customProviders.find(c => "custom:" + c.id === panel4Provider)?.color ?? "#ffdf8a") : (p4Colors[panel4Provider] ?? "#6fe3b4");
  const p4Section = $("panel-section-panel4");
  if (p4Section?.style?.setProperty) p4Section.style.setProperty("--provider", p4Color);
  try { window.__multichatLayout?.rerender?.(); } catch {}
}
applyPanel4Chrome();
async function setPanel4Visible(next) {
  panel4Visible = next;
  await chrome.storage.local.set({panel4Visible});
  applyPanel4Chrome();
  if (!panel4Visible) {
    bound = bound.filter(route => route.name !== "Panel4");
    $("panel4-frame").removeAttribute("src");
    show("Panel4", "");
    return;
  }
  await bindFrames();
}
// The plus button beside the ChatGPT layout button expands the fourth
// panel; while the panel is open the same button reads as a close
// control, and the panel header carries its own close button too.
$("panel4-add").addEventListener("click", () => {
  void runAction(async () => { await setPanel4Visible(!panel4Visible); });
});
$("panel4-close").addEventListener("click", () => {
  void runAction(async () => { await setPanel4Visible(false); });
});
// Every main panel has a close button too (1.11.0, per Gev: "let me
// close any panel"). layout.js owns the visual hide and the persisted
// closed set, marking each section dataset.closed; this side owns the
// binding: a closed panel loses its route and its frame, so the shared
// prompt never reaches it, and bind paths skip it until it reopens.
const PANEL_SECTIONS = {Muse: "muse", Exrem: "exrem", ChatGPT: "chatgpt"};
function panelIsClosed(routeName) {
  try {
    return document.getElementById("panel-section-" + PANEL_SECTIONS[routeName])?.dataset?.closed === "true";
  } catch { return false; }
}
function unbindPanel(routeName) {
  bound = bound.filter(route => route.name !== routeName);
  try { $(PANEL_SECTIONS[routeName] + "-frame")?.removeAttribute?.("src"); } catch {}
  show(routeName, "");
}
for (const [buttonId, routeName] of [["muse-close", "Muse"], ["exrem-close", "Exrem"], ["chatgpt-close", "ChatGPT"]]) {
  $(buttonId)?.addEventListener?.("click", () => {
    void runAction(async () => { unbindPanel(routeName); });
  });
}
if (typeof document.addEventListener === "function") {
  document.addEventListener("musedot-panels-changed", () => {
    refreshSetupMenu();
    void runAction(async () => {
      for (const routeName of Object.keys(PANEL_SECTIONS)) {
        if (panelIsClosed(routeName)) unbindPanel(routeName);
      }
      if (embeddedBox.checked) await bindFrames();
      else if (!panelIsClosed("Muse") && !panelIsClosed("Exrem")) await detectAndBind();
    });
  });
}
$("panel4-provider").addEventListener("change", () => {
  void runAction(async () => {
    panel4Provider = $("panel4-provider").value;
    await chrome.storage.local.set({panel4Provider});
    applyPanel4Chrome();
    bound = bound.filter(route => route.name !== "Panel4");
    $("panel4-frame").removeAttribute("src");
    reset();
    if (panel4Visible) await bindFrames();
  });
});
$("panel4-dot").addEventListener("change", () => {
  void runAction(async () => {
    await chrome.storage.local.set({agentDotUrl2: $("panel4-dot").value.trim()});
    bound = bound.filter(route => route.name !== "Panel4");
    if (panel4Visible) await bindFrames();
  });
});
$("panel4-news").addEventListener("change", () => {
  void runAction(async () => {
    await chrome.storage.local.set({panel4NewsUrl: $("panel4-news").value.trim()});
    bound = bound.filter(route => route.name !== "Panel4");
    $("panel4-frame").removeAttribute("src");
    if (panel4Visible) await bindFrames();
  });
});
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
      for(const key of ["send"]) $(key).disabled=!bound.length;
      $("tile").disabled=!bound.length || embeddedBox.checked;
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
async function recordHistory(key, entry) {
  if (!entry?.url) return;
  try {
    const stored = await chrome.storage.local.get(key);
    const history = stored[key] ?? [];
    const existing = history.find(item => item.url === entry.url);
    const title = entry.title && entry.title !== "ChatGPT conversation" && entry.title !== "Muse side chat" ? entry.title : existing?.title ?? entry.title;
    const next = [{url: entry.url, title}, ...history.filter(item => item.url !== entry.url)].slice(0, 30);
    await chrome.storage.local.set({[key]: next});
  } catch {}
}
async function recordMuseHistory(entry) {
  await recordHistory("museChatHistory", entry);
}
let museDbRetryArmed = true;
let gptDbRetryArmed = true;
async function populateMuseSelect(selectEl, savedKey, routeName) {
  if (!selectEl) return;
  if (!embeddedBox.checked) return;
  try {
    const stored = await chrome.storage.local.get([savedKey, "museChatHistory"]);
    const saved = stored[savedKey];
    const history = stored.museChatHistory ?? [];
    const byUrl = new Map();
    for (const item of history) {
      if (item?.url && !byUrl.has(item.url)) byUrl.set(item.url, item.title || item.url);
    }
    const route = bound.find(r => r.name === routeName);
    if (route) {
      try {
        const result = await step(route, "list");
        for (const chat of result?.chats ?? []) {
          if (chat?.url && !byUrl.has(chat.url)) byUrl.set(chat.url, chat.title || chat.url);
        }
        // The in-page side-chat cache read is async: when this ask
        // started it, ask once more shortly after so the full list
        // lands in the dropdown.
        if (result?.dbPending && museDbRetryArmed) {
          museDbRetryArmed = false;
          setTimeout(() => { void populateMuseSelect(selectEl, savedKey, routeName); }, 900);
        } else if (result && !result.dbPending) museDbRetryArmed = true;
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
    const current = selectEl.value;
    selectEl.replaceChildren(new Option("Choose a Muse conversation",""));
    for (const [url, title] of byUrl) selectEl.add(new Option(title, url));
    const wanted = current && byUrl.has(current) ? current : saved?.url;
    if (wanted && byUrl.has(wanted)) selectEl.value = wanted;
  } catch {}
}
async function populateMuseDropdown() {
  await populateMuseSelect($("muse"), "rememberedMuse", "Muse");
}
function refreshPanelDropdowns() {
  void populateMuseDropdown();
  void populateChatgptDropdown();
  void populatePanel4Select();
}
// One-call provider choice for the fourth panel, shared by the top
// shortcut buttons and the ChatGPT header dropdown.
async function choosePanel4Provider(value) {
  panel4Provider = value;
  $("panel4-provider").value = value;
  await chrome.storage.local.set({panel4Provider: value});
  applyPanel4Chrome();
  if (panel4Visible) await bindFrames();
}
// Top provider buttons grow the workspace (Gev, 1.22.0, Panelize
// style): a click opens the provider in a NEW panel until three
// panels stand. From the default pair, the fourth panel is that new
// panel. Once three panels stand, the new provider takes the
// flexible panel's seat: if the fourth panel is still hidden,
// ChatGPT closes to make room, so the count stays three.
async function openProviderPanel(value) {
  let takeSeat = false;
  await runAction(async () => {
    await choosePanel4Provider(value);
    if (!panel4Visible) {
      const closed = window.__multichatLayout?.getClosed?.() ?? ["chatgpt"];
      takeSeat = 3 - closed.length >= 3;
      await setPanel4Visible(true);
    }
  });
  if (takeSeat) $("chatgpt-close")?.click();
}
for (const shortcut of document.querySelectorAll("[data-shortcut-provider]")) {
  shortcut.addEventListener("click", () => {
    void openProviderPanel(shortcut.dataset.shortcutProvider);
  });
}
// Panel layouts (Gev, 1.22.0, reshaped 1.23.0): the grid button in
// the toolbar opens a tile picker like the Panelize Select Layout
// dialog. Seats fill in slot order: Muse, Dot, ChatGPT, then the
// fourth panel. 2x2 stacks the four panels in two rows.
const LAYOUT_CHOICES = {
  "1x1": {closed: ["exrem", "chatgpt"], panel4: false, rows: 1},
  "1x2": {closed: ["chatgpt"], panel4: false, rows: 1},
  "1x3": {closed: [], panel4: false, rows: 1},
  "1x4": {closed: [], panel4: true, rows: 1},
  "2x2": {closed: [], panel4: true, rows: 2}
};
function currentLayoutKey() {
  const closed = (window.__multichatLayout?.getClosed?.() ?? []).slice().sort().join(",");
  const rows = window.__multichatLayout?.getRows?.() ?? 1;
  for (const [key, choice] of Object.entries(LAYOUT_CHOICES)) {
    if (choice.closed.slice().sort().join(",") === closed && choice.panel4 === panel4Visible && choice.rows === rows) return key;
  }
  return null;
}
function refreshSetupMenu() {
  try {
    const key = currentLayoutKey();
    for (const btn of document.querySelectorAll("[data-layout-choice]")) btn.setAttribute?.("aria-pressed", String(btn.dataset.layoutChoice === key));
  } catch {}
}
async function applyLayoutChoice(key) {
  const choice = LAYOUT_CHOICES[key];
  if (!choice) return;
  await runAction(async () => {
    window.__multichatLayout?.setClosed?.(choice.closed);
    window.__multichatLayout?.setRows?.(choice.rows);
    if (panel4Visible !== choice.panel4) await setPanel4Visible(choice.panel4);
  });
  // The panels-changed event from setClosed fires while this action
  // holds the busy guard, so send it once more while idle.
  try { document.dispatchEvent(new CustomEvent("musedot-panels-changed")); } catch {}
  refreshSetupMenu();
}
$("setup-button")?.addEventListener?.("click", () => {
  const menu = $("setup-menu");
  if (!menu) return;
  menu.hidden = !menu.hidden;
  $("setup-button").setAttribute?.("aria-expanded", String(!menu.hidden));
  if (!menu.hidden) refreshSetupMenu();
});
for (const layoutBtn of document.querySelectorAll("[data-layout-choice]")) {
  layoutBtn.addEventListener("click", () => {
    const menu = $("setup-menu");
    if (menu) menu.hidden = true;
    void applyLayoutChoice(layoutBtn.dataset.layoutChoice);
  });
}
// Every main panel name is a provider dropdown (Gev, 1.16.0 for
// ChatGPT, 1.18.0 for Muse and Dot too): picking another provider
// opens it in the fourth panel and closes this panel, so the chosen
// provider takes its place on screen. The close runs after this
// action ends, so the panels-changed handler is not swallowed by
// the busy guard.
function wireProviderSwap(selectId, ownValue, closeId) {
  $(selectId)?.addEventListener?.("change", event => {
    const value = event.target.value;
    event.target.value = ownValue;
    if (value === ownValue) return;
    void (async () => {
      await runAction(async () => {
        await choosePanel4Provider(value);
        if (!panel4Visible) await setPanel4Visible(true);
      });
      $(closeId)?.click();
    })();
  });
}
wireProviderSwap("chatgpt-provider", "chatgpt", "chatgpt-close");
wireProviderSwap("muse-provider", "Muse", "muse-close");
wireProviderSwap("exrem-provider", "dot", "exrem-close");
// Custom providers: the + Custom button opens a small form (name,
// URL, color). Saving adds the provider to every dropdown at once.
// A chip in the form removes a provider again; removing the one in
// use resets the fourth panel to ChatGPT.
function renderCustomOptions() {
  for (const selectId of ["panel4-provider", "chatgpt-provider", "muse-provider", "exrem-provider"]) {
    const sel = $(selectId);
    if (!sel?.querySelectorAll) continue;
    for (const opt of [...sel.querySelectorAll("option.opt-custom")]) opt.remove();
    for (const custom of customProviders) {
      const opt = new Option(custom.name, "custom:" + custom.id);
      opt.className = "opt-custom";
      opt.style.color = custom.color;
      sel.add(opt);
    }
  }
  if ($("panel4-provider")) $("panel4-provider").value = panel4Provider;
}
function renderCustomList() {
  const list = $("custom-list");
  if (!list) return;
  list.replaceChildren();
  for (const custom of customProviders) {
    const chip = document.createElement("button");
    chip.type = "button";
    chip.className = "custom-chip";
    chip.style.color = custom.color;
    chip.textContent = custom.name + " ✕";
    chip.title = "Remove " + custom.name;
    chip.addEventListener("click", () => {
      void runAction(async () => {
        customProviders = customProviders.filter(c => c.id !== custom.id);
        await chrome.storage.local.set({customProviders});
        if (panel4Provider === "custom:" + custom.id) await choosePanel4Provider("chatgpt");
        renderCustomOptions();
        renderCustomList();
      });
    });
    list.appendChild(chip);
  }
}
$("custom-add")?.addEventListener?.("click", () => {
  const form = $("custom-form");
  if (form) form.hidden = !form.hidden;
  renderCustomList();
});
$("custom-cancel")?.addEventListener?.("click", () => {
  const form = $("custom-form");
  if (form) form.hidden = true;
});
$("custom-save")?.addEventListener?.("click", () => {
  void runAction(async () => {
    const name = $("custom-name").value.trim();
    const urlText = $("custom-url").value.trim();
    const color = $("custom-color").value || "#ffdf8a";
    if (!name) throw Error("Give the custom provider a name");
    let parsed;
    try { parsed = new URL(urlText); } catch { throw Error("Give the custom provider a full URL"); }
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") throw Error("The custom provider URL must start with http:// or https://");
    customProviders = [...customProviders, {id: "cp" + Date.now().toString(36), name, url: parsed.href, color}];
    await chrome.storage.local.set({customProviders});
    renderCustomOptions();
    renderCustomList();
    $("custom-name").value = "";
    $("custom-url").value = "";
    show("Workspace", "Custom provider " + name + " added. Pick it in any panel dropdown.");
  });
});
renderCustomOptions();
async function populateGeminiSelect(selectEl, savedKey, historyKey, routeName) {
  if (!selectEl) return;
  if (!embeddedBox.checked) return;
  try {
    const stored = await chrome.storage.local.get([savedKey, historyKey]);
    const saved = stored[savedKey];
    const history = stored[historyKey] ?? [];
    const byUrl = new Map();
    for (const item of history) {
      if (item?.url && !byUrl.has(item.url)) byUrl.set(item.url, item.title || item.url);
    }
    const route = bound.find(r => r.name === routeName);
    if (route) {
      try {
        const result = await step(route, "list");
        for (const chat of result?.chats ?? []) {
          if (chat?.url && !byUrl.has(chat.url)) byUrl.set(chat.url, chat.title || chat.url);
        }
        if (result?.current?.url) {
          if (!byUrl.has(result.current.url)) byUrl.set(result.current.url, result.current.title || result.current.url);
          void recordHistory(historyKey, result.current);
        }
      } catch {}
    }
    const tabs = (await chrome.tabs.query({url: "https://gemini.google.com/*"})).filter(tab => isGeminiChatUrl(tab.url));
    for (const tab of tabs) {
      if (tab.url && !byUrl.has(tab.url)) byUrl.set(tab.url, tab.title || tab.url);
    }
    if (saved?.url && saved.url !== GEMINI_HOME && !byUrl.has(saved.url)) {
      byUrl.set(saved.url, saved.title && saved.title !== "Gemini" ? saved.title : "Saved Gemini conversation");
    }
    const current = selectEl.value;
    selectEl.replaceChildren(new Option("Choose a Gemini conversation", ""));
    for (const [url, title] of byUrl) selectEl.add(new Option(title, url));
    const wanted = current && byUrl.has(current) ? current : saved?.url;
    if (wanted && byUrl.has(wanted)) selectEl.value = wanted;
  } catch {}
}
async function populateDeepseekSelect(selectEl, savedKey, historyKey, routeName) {
  if (!selectEl) return;
  if (!embeddedBox.checked) return;
  try {
    const stored = await chrome.storage.local.get([savedKey, historyKey]);
    const saved = stored[savedKey];
    const history = stored[historyKey] ?? [];
    const byUrl = new Map();
    for (const item of history) {
      if (item?.url && !byUrl.has(item.url)) byUrl.set(item.url, item.title || item.url);
    }
    const route = bound.find(r => r.name === routeName);
    if (route) {
      try {
        const result = await step(route, "list");
        for (const chat of result?.chats ?? []) {
          if (chat?.url && !byUrl.has(chat.url)) byUrl.set(chat.url, chat.title || chat.url);
        }
        if (result?.current?.url) {
          if (!byUrl.has(result.current.url)) byUrl.set(result.current.url, result.current.title || result.current.url);
          void recordHistory(historyKey, result.current);
        }
      } catch {}
    }
    const tabs = (await chrome.tabs.query({url: "https://chat.deepseek.com/*"})).filter(tab => isDeepseekChatUrl(tab.url));
    for (const tab of tabs) {
      if (tab.url && !byUrl.has(tab.url)) byUrl.set(tab.url, tab.title || tab.url);
    }
    if (saved?.url && saved.url !== DEEPSEEK_HOME && !byUrl.has(saved.url)) {
      byUrl.set(saved.url, saved.title || "Saved DeepSeek conversation");
    }
    const current = selectEl.value;
    selectEl.replaceChildren(new Option("Choose a DeepSeek conversation", ""));
    for (const [url, title] of byUrl) selectEl.add(new Option(title, url));
    const wanted = current && byUrl.has(current) ? current : saved?.url;
    if (wanted && byUrl.has(wanted)) selectEl.value = wanted;
  } catch {}
}
async function populateClaudeAiSelect(selectEl, savedKey, historyKey, routeName) {
  if (!selectEl) return;
  if (!embeddedBox.checked) return;
  try {
    const stored = await chrome.storage.local.get([savedKey, historyKey]);
    const saved = stored[savedKey];
    const history = stored[historyKey] ?? [];
    const byUrl = new Map();
    for (const item of history) {
      if (item?.url && !byUrl.has(item.url)) byUrl.set(item.url, item.title || item.url);
    }
    const route = bound.find(r => r.name === routeName);
    if (route) {
      try {
        const result = await step(route, "list");
        for (const chat of result?.chats ?? []) {
          if (chat?.url && !byUrl.has(chat.url)) byUrl.set(chat.url, chat.title || chat.url);
        }
        if (result?.current?.url) {
          if (!byUrl.has(result.current.url)) byUrl.set(result.current.url, result.current.title || result.current.url);
          void recordHistory(historyKey, result.current);
        }
      } catch {}
    }
    const tabs = (await chrome.tabs.query({url: "https://claude.ai/*"})).filter(tab => isClaudeAiChatUrl(tab.url));
    for (const tab of tabs) {
      if (tab.url && !byUrl.has(tab.url)) byUrl.set(tab.url, tab.title || tab.url);
    }
    if (saved?.url && saved.url !== CLAUDEAI_HOME && !byUrl.has(saved.url)) {
      byUrl.set(saved.url, saved.title || "Saved Claude conversation");
    }
    const current = selectEl.value;
    selectEl.replaceChildren(new Option("Choose a Claude conversation", ""));
    for (const [url, title] of byUrl) selectEl.add(new Option(title, url));
    const wanted = current && byUrl.has(current) ? current : saved?.url;
    if (wanted && byUrl.has(wanted)) selectEl.value = wanted;
  } catch {}
}
async function populatePanel4Select() {
  if (!panel4Visible || !embeddedBox.checked) return;
  try {
    if (panel4Provider === "chatgpt") {
      await populateChatgptSelect($("panel4"), "rememberedChatgpt2", "chatgptChatHistory2", "Panel4");
    } else if (panel4Provider === "Muse") {
      await populateMuseSelect($("panel4"), "rememberedClaude2", "Panel4");
    } else if (panel4Provider === "gemini") {
      await populateGeminiSelect($("panel4"), "rememberedGemini", "geminiChatHistory", "Panel4");
    } else if (panel4Provider === "deepseek") {
      await populateDeepseekSelect($("panel4"), "rememberedDeepseek", "deepseekChatHistory", "Panel4");
    } else if (panel4Provider === "claude") {
      await populateClaudeAiSelect($("panel4"), "rememberedClaudeAi", "claudeAiHistory", "Panel4");
    }
  } catch {}
}
// The conversation dropdowns are gone (Gev, 1.25.0): every live
// panel carries its own full sidebar, so chats are picked inside
// the panel on every platform. The remembered-conversation syncs
// below keep each panel on the chat it last showed.
// The ChatGPT panel remembers the last conversation it showed. When Gev
// opens a different chat inside the panel, the frame navigates without
// any bind; sync the saved chat from the live frame so the next open
// reloads the conversation he was actually on.
// Each chat panel remembers the last conversation it showed. Syncs run
// per bound route and match frames by documentId, so two ChatGPT or
// two Muse panels never overwrite each other's saved chat.
async function frameForRoute(route) {
  const tab = await chrome.tabs.getCurrent();
  if (!tab?.id || !route?.documentId) return null;
  const frames = await chrome.webNavigation.getAllFrames({tabId: tab.id});
  return frames.find(f => f.documentId === route.documentId && !f.errorOccurred) ?? null;
}
async function syncRouteChatgpt(route, key, historyKey) {
  if (!embeddedBox.checked || !route) return;
  try {
    const frame = await frameForRoute(route);
    if (!frame || !isChatgptChatUrl(frame.url)) return;
    const saved = (await chrome.storage.local.get(key))[key];
    if (saved?.url !== frame.url) {
      await chrome.storage.local.set({[key]: {url: frame.url}});
    }
    // Every conversation opened inside the panel lands in the panel
    // dropdown history, so it stays selectable later even after its
    // tab closes. The title starts as a placeholder; the dropdown
    // refresh replaces it with the real conversation title.
    void recordHistory(historyKey, {url: frame.url, title: "ChatGPT conversation"});
  } catch {}
}
async function syncChatgptMemory() {
  await syncRouteChatgpt(bound.find(route => route.name === "ChatGPT"), "rememberedChatgpt", "chatgptChatHistory");
  await syncRouteChatgpt(bound.find(route => route.name === "Panel4" && route.slot === "gpt2"), "rememberedChatgpt2", "chatgptChatHistory2");
}
// The Gemini panel4 slot remembers its last conversation the same
// way: a prompt sent from Gemini home lands in a /app/<id> chat, and
// that address is saved for the next open.
async function syncGeminiMemory() {
  const route = bound.find(r => r.name === "Panel4" && r.slot === "gemini");
  if (!embeddedBox.checked || !route) return;
  try {
    const frame = await frameForRoute(route);
    if (!frame || !isGeminiChatUrl(frame.url)) return;
    const saved = (await chrome.storage.local.get("rememberedGemini")).rememberedGemini;
    if (saved?.url !== frame.url) {
      await chrome.storage.local.set({rememberedGemini: {url: frame.url}});
    }
    void recordHistory("geminiChatHistory", {url: frame.url, title: "Gemini conversation"});
  } catch {}
}
async function syncDeepseekMemory() {
  const route = bound.find(r => r.name === "Panel4" && r.slot === "deepseek");
  if (!embeddedBox.checked || !route) return;
  try {
    const frame = await frameForRoute(route);
    if (!frame || !isDeepseekChatUrl(frame.url)) return;
    const saved = (await chrome.storage.local.get("rememberedDeepseek")).rememberedDeepseek;
    if (saved?.url !== frame.url) {
      await chrome.storage.local.set({rememberedDeepseek: {url: frame.url}});
    }
    void recordHistory("deepseekChatHistory", {url: frame.url, title: "DeepSeek conversation"});
  } catch {}
}
async function syncClaudeAiMemory() {
  const route = bound.find(r => r.name === "Panel4" && r.slot === "claudeai");
  if (!embeddedBox.checked || !route) return;
  try {
    const frame = await frameForRoute(route);
    if (!frame || !isClaudeAiChatUrl(frame.url)) return;
    const saved = (await chrome.storage.local.get("rememberedClaudeAi")).rememberedClaudeAi;
    if (saved?.url !== frame.url) {
      await chrome.storage.local.set({rememberedClaudeAi: {url: frame.url}});
    }
    void recordHistory("claudeAiHistory", {url: frame.url, title: "Claude conversation"});
  } catch {}
}
chrome.webNavigation?.onCommitted?.addListener(details => {
  if (details.tabId && isChatgptChatUrl(details.url)) void syncChatgptMemory();
  if (details.tabId && isGeminiChatUrl(details.url)) void syncGeminiMemory();
  if (details.tabId && isDeepseekChatUrl(details.url)) void syncDeepseekMemory();
  if (details.tabId && isClaudeAiChatUrl(details.url)) void syncClaudeAiMemory();
});
// The Muse panels remember their last chat the same way. Muse side
// chats live at muse.ai/thread/<id> and the main chat at muse.ai/; he
// switches through the app chat switcher inside the panel. A frame URL
// is saved only after two sightings, so a passing redirect at load
// never overwrites the saved chat.
const museCandidates = new Map();
const isMuseChatUrl = url => {
  try {
    const parsed = new URL(url ?? "");
    return parsed.origin === "https://muse.ai" && (parsed.pathname === "/" || /^\/(?:thread|conversation)\/[^/]+$/.test(parsed.pathname));
  } catch { return false; }
};
async function syncRouteClaude(route, key, candidateId) {
  if (!embeddedBox.checked || !route) return;
  try {
    const frame = await frameForRoute(route);
    if (!frame || !isMuseChatUrl(frame.url)) return;
    if (museCandidates.get(candidateId) !== frame.url) {
      museCandidates.set(candidateId, frame.url);
      return;
    }
    const saved = (await chrome.storage.local.get(key))[key];
    if (saved?.url === frame.url) return;
    await chrome.storage.local.set({[key]: {url: frame.url}});
    const isThread = frame.url.includes("/thread/");
    void recordMuseHistory({url: frame.url, title: isThread ? "Muse side chat" : "Main chat"});
  } catch {}
}
async function syncMuseMemory() {
  await syncRouteClaude(bound.find(route => route.name === "Muse"), "rememberedMuse", "primary");
  await syncRouteClaude(bound.find(route => route.name === "Panel4" && route.slot === "claude2"), "rememberedClaude2", "panel4");
}
// In live-panel mode the ChatGPT dropdown lists conversations by URL:
// the panel history (every conversation ever opened in the panel), the
// bound page sidebar chats, the chat the panel is on, open ChatGPT
// tabs, and the saved chat. Picking one loads it into the panel and
// saves it, like the Muse dropdown.
async function populateChatgptSelect(selectEl, savedKey, historyKey, routeName) {
  if (!selectEl) return;
  if (!embeddedBox.checked) return;
  try {
    const stored = await chrome.storage.local.get([savedKey, historyKey]);
    const saved = stored[savedKey];
    const history = stored[historyKey] ?? [];
    const byUrl = new Map();
    for (const item of history) {
      if (item?.url && !byUrl.has(item.url)) byUrl.set(item.url, item.title || item.url);
    }
    const route = bound.find(r => r.name === routeName);
    if (route) {
      try {
        const result = await step(route, "list");
        for (const chat of result?.chats ?? []) {
          if (chat?.url && !byUrl.has(chat.url)) byUrl.set(chat.url, chat.title || chat.url);
        }
        if (result?.current?.url) {
          if (!byUrl.has(result.current.url)) byUrl.set(result.current.url, result.current.title || result.current.url);
          void recordHistory(historyKey, result.current);
        }
        // The recent-conversations fetch is async: when this ask
        // started it, ask once more shortly after so the seven most
        // recent chats land in the dropdown.
        if (result?.dbPending && gptDbRetryArmed) {
          gptDbRetryArmed = false;
          setTimeout(() => { void populateChatgptSelect(selectEl, savedKey, historyKey, routeName); }, 900);
        } else if (result && !result.dbPending) gptDbRetryArmed = true;
      } catch {}
    }
    const tabs = (await chrome.tabs.query({url:"https://chatgpt.com/*"})).filter(tab => isChatgptChatUrl(tab.url) || tab.url === "https://chatgpt.com/");
    for (const tab of tabs) {
      if (tab.url && tab.url !== "https://chatgpt.com/" && !byUrl.has(tab.url)) byUrl.set(tab.url, tab.title || tab.url);
    }
    if (saved?.url && saved.url !== "https://chatgpt.com/" && !byUrl.has(saved.url)) {
      byUrl.set(saved.url, saved.title && saved.title !== "ChatGPT" ? saved.title : "Saved ChatGPT conversation");
    }
    const current = selectEl.value;
    selectEl.replaceChildren(new Option("Choose a ChatGPT conversation",""));
    for (const [url, title] of byUrl) selectEl.add(new Option(title, url));
    const wanted = current && byUrl.has(current) ? current : saved?.url;
    if (wanted && byUrl.has(wanted)) selectEl.value = wanted;
  } catch {}
}
async function populateChatgptDropdown() {
  await populateChatgptSelect($("chatgpt"), "rememberedChatgpt", "chatgptChatHistory", "ChatGPT");
}
async function findChatgpt() {
  if (embeddedBox.checked) {
    await populateChatgptDropdown();
    return [];
  }
  const current = $("chatgpt").value;
  $("chatgpt").replaceChildren(new Option("Select a ChatGPT conversation",""));
  const tabs = (await chrome.tabs.query({url:"https://chatgpt.com/*"})).filter(tab => isChatgptChatUrl(tab.url) || tab.url === "https://chatgpt.com/");
  for (const tab of tabs) {
    $("chatgpt").add(new Option(tab.title + " (tab " + tab.id + ")", tab.id));
  }
  if (current && tabs.some(tab => String(tab.id) === current) && $("chatgpt")) $("chatgpt").value = current;
  return tabs;
}

const refreshPanel = async name => {
  const element = $(name.toLowerCase() + "-frame");
  if (!element) return;
  show(name, "Reloading the panel.");
  const route = bound.find(r => r.name === name);
  bound = bound.filter(r => r.name !== name);
  let reloaded = false;
  try { element.contentWindow.location.reload(); reloaded = true; } catch {}
  if (!reloaded) element.src = route?.url ?? element.getAttribute("src");
  for (const delay of [2000, 5000, 9000]) setTimeout(() => { void checkBindings(); }, delay);
};
action("list", () => refreshPanel("Muse"));
action("list-chatgpt", () => refreshPanel("ChatGPT"));

action("view",async()=>{
  if (embeddedBox.checked) return bindFrames();
  if(!$("muse").value) throw Error("Select a Muse tab");
  const t=await chrome.tabs.update(Number($("muse").value),{active:true});
  await chrome.windows.update(t.windowId,{focused:true});
});
action("view-chatgpt",async()=>{
  if (embeddedBox.checked) return bindFrames();
  if(!$("chatgpt").value) throw Error("Select a ChatGPT tab");
  const t=await chrome.tabs.update(Number($("chatgpt").value),{active:true});
  await chrome.windows.update(t.windowId,{focused:true});
});
action("list-panel4", () => refreshPanel("Panel4"));
action("view-panel4",async()=>{
  if (embeddedBox.checked) return bindFrames();
});
// Copy body (1.12.0, per Gev; images added 1.13.0): every panel
// header carries a copy button that copies ALL text and images
// available in that panel to the clipboard in one click, so he can
// paste it into other agents. The content comes from the bound page
// itself through the copy phase (full conversation, no snapshot
// limits); an unbound panel falls back to the text already shown in
// its thread area.
async function copyTextToClipboard(text) {
  try {
    await navigator.clipboard.writeText(text);
    return;
  } catch {}
  const area = document.createElement("textarea");
  area.value = text;
  area.style.position = "fixed";
  area.style.opacity = "0";
  document.body.appendChild(area);
  area.select();
  try {
    if (!document.execCommand("copy")) throw Error("Copy failed. The browser blocked clipboard access.");
  } finally {
    area.remove();
  }
}
async function copyRichToClipboard(text, html, images) {
  // Rich copy first: the clipboard carries the plain text and the
  // HTML together, so a paste into another agent keeps the images,
  // and a paste into a plain field still gets the full text.
  if (html && images > 0 && typeof ClipboardItem !== "undefined") {
    try {
      await navigator.clipboard.write([new ClipboardItem({
        "text/plain": new Blob([text], {type: "text/plain"}),
        "text/html": new Blob([html], {type: "text/html"})
      })]);
      return true;
    } catch {}
  }
  await copyTextToClipboard(text);
  return false;
}
async function copyPanelBody(routeName, threadId) {
  const route = bound.find(r => r.name === routeName);
  let text = "", html = "", images = 0;
  if (route) {
    const result = await step(route, "copy");
    text = result?.text ?? "";
    html = result?.html ?? "";
    images = result?.images ?? 0;
  }
  if (!text?.trim()) {
    text = $(threadId)?.textContent ?? "";
    html = "";
    images = 0;
  }
  if (!text?.trim()) throw Error("Nothing to copy in this panel yet");
  const rich = await copyRichToClipboard(text, html, images);
  show("Workspace", "Copied the full " + routeName + " panel: " + text.length + " characters" +
    (images ? " and " + images + " image" + (images === 1 ? "" : "s") + (rich ? "" : " (text only; the browser blocked rich copy)") : "") +
    ". Paste it anywhere.");
}
action("muse-copy", () => copyPanelBody("Muse", "muse-thread"));
action("exrem-copy", () => copyPanelBody("Exrem", "exrem-thread"));
action("chatgpt-copy", () => copyPanelBody("ChatGPT", "chatgpt-thread"));
action("panel4-copy", () => copyPanelBody("Panel4", "panel4-thread"));
async function step(route,phase,prompt="",replaceDraft=false) {
  const target=route.documentId ? {tabId:route.id,documentIds:[route.documentId]} : {tabId:route.id};
  const [frame]=await chrome.scripting.executeScript({target,func:operate,args:[route.operateName ?? route.name,route.url,phase,route.token,prompt,replaceDraft,route.expectedTitle ?? null]});
  if(frame?.result?.error) throw Error(frame.result.error);
  if(!frame?.result) throw Error(frame?.error?.message || "Destination check failed");
  route.documentId=frame.documentId;
  if (phase === "snapshot") return frame.result.text;
  if (phase === "copy") return frame.result;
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
  if (embeddedBox.checked) return bindFrames();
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
  if (embeddedBox.checked) return bindFrames();
  reset();
  const museClosed = panelIsClosed("Muse");
  const exremClosed = panelIsClosed("Exrem");
  const url = exremClosed ? $("dot").value.trim() : exactDotUrl();
  let muse = null;
  if (!museClosed) {
    if (!$("muse").value) throw Error("Select the Muse conversation first");
    muse = await chrome.tabs.get(Number($("muse").value));
  }
  const matches = exremClosed ? [] : (await chrome.tabs.query({url:"https://chatgpt.com/*"})).filter(t=>t.url===url && isDotTitle(t.title));
  if (!exremClosed && matches.length!==1) throw Error("Exactly one matching Dot tab required");
  if (savedMuse && muse && muse.url !== savedMuse.url) throw Error("Saved Muse route changed.");
  const tabs=[];
  if (muse) tabs.push(["Muse",muse]);
  if (!exremClosed) tabs.push(["Exrem",matches[0]]);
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
      ...(url ? {agentDotUrl:url} : {}),
      ...(muse ? {rememberedMuse:{id:muse.id, url:muse.url, title:muse.title}} : {}),
      ...(gptTab ? {rememberedChatgpt:{id:gptTab.id, url:gptTab.url, title:gptTab.title}} : {})
    });
    bound=routes;
    settingsDirty=false;
    await refreshPanels();
  }
}
action("bind", async () => {
  if (embeddedBox.checked) {
    const value = $("dot").value.trim();
    pendingFrameBind = isDotUrl(value) ? value : null;
  }
  await bind();
});

function showLivePanels(enabled) {
  for (const name of ["muse", "exrem", "chatgpt", "panel4"]) {
    const frame = $(name+"-frame");
    frame.hidden = !enabled;
    $(name+"-thread").hidden = enabled;
    if (!enabled) frame.removeAttribute("src");
  }
}

// A saved ChatGPT conversation can be one ChatGPT itself cannot open
// ("We couldn't open this chat"): its page has no composer, so a panel
// would retry that dead chat forever. After repeated failures over two
// minutes, drop the saved chat and fall back to ChatGPT home.
const deadChatByKey = new Map();
async function noteDeadChat(savedUrl, key, routeName) {
  if (!isChatgptChatUrl(savedUrl)) return;
  if (bound.some(route => route.name === routeName && route.url === savedUrl)) {
    deadChatByKey.delete(key);
    return;
  }
  let record = deadChatByKey.get(key);
  if (!record || record.url !== savedUrl) {
    record = {url:savedUrl, count:0, since:Date.now()};
    deadChatByKey.set(key, record);
  }
  record.count += 1;
  if (record.count >= 5 && Date.now() - record.since >= 120000) {
    await chrome.storage.local.remove(key);
    deadChatByKey.delete(key);
    show(routeName, "Saved chat would not open. Switched to a new chat.");
  }
}
// Persist what a freshly bound fourth-panel route is showing, per slot.
async function saveRouteMemory(route, savedClaude2 = null) {
  if (route.name === "Panel4" && route.slot === "gpt2" && isChatgptChatUrl(route.url)) {
    await chrome.storage.local.set({rememberedChatgpt2:{url:route.url}});
  } else if (route.name === "Panel4" && route.slot === "claude2") {
    await chrome.storage.local.set({rememberedClaude2:{url:route.url, ...(realMuseTitle(savedClaude2) && savedClaude2.url === route.url ? {title:realMuseTitle(savedClaude2)} : {})}});
  } else if (route.name === "Panel4" && route.slot === "dot2") {
    await chrome.storage.local.set({agentDotUrl2:route.url});
    if (isDotUrl(route.url) && $("panel4-dot").value.trim() !== route.url) $("panel4-dot").value = route.url;
  } else if (route.name === "Panel4" && route.slot === "gemini" && isGeminiChatUrl(route.url)) {
    await chrome.storage.local.set({rememberedGemini:{url:route.url}});
  } else if (route.name === "Panel4" && route.slot === "deepseek" && isDeepseekChatUrl(route.url)) {
    await chrome.storage.local.set({rememberedDeepseek:{url:route.url}});
  } else if (route.name === "Panel4" && route.slot === "claudeai" && isClaudeAiChatUrl(route.url)) {
    await chrome.storage.local.set({rememberedClaudeAi:{url:route.url}});
  }
}

async function bindFrames() {
  showLivePanels(true);
  const {rememberedMuse: saved, rememberedChatgpt: savedGpt, rememberedChatgpt2: savedGpt2, rememberedClaude2: savedClaude2, rememberedGemini: savedGem, rememberedDeepseek: savedDsk, rememberedClaudeAi: savedClaAi} = await chrome.storage.local.get(["rememberedMuse","rememberedChatgpt","rememberedChatgpt2","rememberedClaude2","rememberedGemini","rememberedDeepseek","rememberedClaudeAi"]);
  const muse = new URL(saved?.url ?? "https://muse.ai/");
  if (muse.origin !== "https://muse.ai") throw Error("Saved Muse URL is invalid.");
  // The Dot URL field is optional (Gev, 1.31.0): with a saved or
  // typed Dot address the panel loads it exactly; without one the
  // panel loads ChatGPT home and binds on its own to whatever Dot
  // the frame shows. A missing Dot address never blocks any panel.
  let dot = $("dot").value.trim();
  if (!isDotUrl(dot)) dot = "";
  const definitions = [
    // No expectedTitle for Muse: the saved title is the chat name (a
    // dropdown label), while the Muse page title is always the app
    // title ("Chat — Riel", with a shifting unread-count prefix). The
    // saved URL is the only identity; a title check can never pass.
    {name:"Muse", url:muse.href, operateName:"Muse", expectedTitle:null, museAny:true},
    {name:"Exrem", url:dot || "https://chatgpt.com/", operateName:"Exrem", ...(dot ? {} : {dotAny:true})}
  ];
  // The ChatGPT panel binds on its own: the saved conversation when one
  // is saved, otherwise ChatGPT home (a new chat) with no pick needed.
  definitions.push({name:"ChatGPT", url:isChatgptChatUrl(savedGpt?.url) ? new URL(savedGpt.url).href : "https://chatgpt.com/", operateName:"ChatGPT", homeOk:true});
  // The optional fourth panel joins the same way and never blocks the
  // main panels. News is view-only: it gets a frame and a header rule
  // but no route, so the shared prompt never reaches it.
  if (panel4Visible) {
    if (panel4Provider === "chatgpt") {
      definitions.push({name:"Panel4", url:isChatgptChatUrl(savedGpt2?.url) ? new URL(savedGpt2.url).href : "https://chatgpt.com/", operateName:"ChatGPT", homeOk:true, slot:"gpt2"});
    } else if (panel4Provider === "Muse") {
      let claude2 = "https://muse.ai/";
      try { const parsed = new URL(savedClaude2?.url ?? claude2); if (parsed.origin === "https://muse.ai") claude2 = parsed.href; } catch {}
      definitions.push({name:"Panel4", url:claude2, operateName:"Muse", expectedTitle:null, museAny:true, slot:"claude2"});
    } else if (panel4Provider === "dot") {
      const url2 = $("panel4-dot").value.trim();
      const valid2 = isDotUrl(url2);
      definitions.push({name:"Panel4", url: valid2 ? url2 : "https://chatgpt.com/", operateName:"Exrem", slot:"dot2", ...(valid2 ? {} : {dotAny:true})});
    } else if (panel4Provider === "gemini") {
      definitions.push({name:"Panel4", url:isGeminiChatUrl(savedGem?.url) ? new URL(savedGem.url).href : GEMINI_HOME, operateName:"Gemini", homeOk:true, matchPrefix:GEMINI_HOME, slot:"gemini"});
    } else if (panel4Provider === "deepseek") {
      definitions.push({name:"Panel4", url:isDeepseekChatUrl(savedDsk?.url) ? new URL(savedDsk.url).href : DEEPSEEK_HOME, operateName:"DeepSeek", homeOk:true, matchPrefix:DEEPSEEK_HOME, slot:"deepseek"});
    } else if (panel4Provider === "claude") {
      definitions.push({name:"Panel4", url:isClaudeAiChatUrl(savedClaAi?.url) ? new URL(savedClaAi.url).href : CLAUDEAI_HOME, operateName:"Claude", homeOk:true, claudeAi:true, slot:"claudeai"});
    } else if (panel4Provider.startsWith("custom:")) {
      const custom = customProviders.find(c => "custom:" + c.id === panel4Provider);
      if (custom) definitions.push({name:"Panel4", url:custom.url, operateName:null, viewOnly:true, viewLabel:custom.name, slot:"custom"});
      else show("Panel4", "That custom provider is gone.");
    } else if (panel4Provider === "news") {
      definitions.push({name:"Panel4", url:$("panel4-news").value.trim() || "https://news.google.com/", operateName:null, news:true, viewOnly:true, viewLabel:"news", slot:"news"});
    }
  }
  // Closed main panels take no part in this bind at all.
  for (let i = definitions.length - 1; i >= 0; i--) {
    const name = definitions[i].name;
    if ((name === "Muse" || name === "Exrem" || name === "ChatGPT") && panelIsClosed(name)) definitions.splice(i, 1);
  }
  if (!definitions.length) return;
  const gptTabs = await findChatgpt();
  if (savedGpt?.url) {
    const match = gptTabs.find(tab => tab.url === savedGpt.url);
    if (match && $("chatgpt")) $("chatgpt").value = String(match.id);
  }
  const headers = ["x-frame-options","content-security-policy"].map(header=>({header,operation:"remove"}));
  const tab = await chrome.tabs.getCurrent();
  if (!tab?.id) throw Error("Open the workspace in a Chrome tab.");
  const rules = definitions.map((def,index)=>({
    id:100+index, priority:1,
    action:{type:"modifyHeaders",responseHeaders:headers},
    condition:{
      urlFilter:"|"+def.url+"|",
      initiatorDomains:[chrome.runtime.id],
      tabIds:[tab.id],
      resourceTypes:["sub_frame"]
    }
  }));
  const changed = definitions.some(def=>$(def.name.toLowerCase()+"-frame").getAttribute("src")!==def.url);
  if (changed) {
    reset();
    await chrome.declarativeNetRequest.updateSessionRules({removeRuleIds:[100,101,102,103],addRules:rules});
    for (const def of definitions) {
      const element = $(def.name.toLowerCase()+"-frame");
      if (element.getAttribute("src")!==def.url) element.src=def.url;
      show(def.name, (def.news || def.viewOnly) ? "Showing " + (def.viewLabel ?? "news") + "." : "Loading live chat.");
    }
    return;
  }
  const frames = await chrome.webNavigation.getAllFrames({tabId:tab.id});
  const sameUrl = (a,b) => typeof a === "string" && a.replace(/\/$/,"") === b.replace(/\/$/,"");
  // Frames are claimed in order, exact definitions first, so two
  // ChatGPT panels never fight over one frame: a home panel takes the
  // home frame, a saved panel takes its exact conversation frame, and
  // a lone /c/ frame still satisfies a home panel (a prompt sent from
  // home lands in a new conversation).
  const claimed = new Set();
  const matchFrame = def => {
    const pool = frames.filter(frame=>frame.parentFrameId===0 && !frame.errorOccurred && !claimed.has(frame.documentId));
    // A discovery Dot definition claims a Dot conversation frame
    // before any exact match: its placeholder home address would
    // otherwise steal the plain ChatGPT home frame.
    if (def.dotAny) {
      const cand = pool.filter(frame=>isDotUrl(frame.url));
      if (cand.length >= 1) return cand[0];
      return null;
    }
    const exact = pool.filter(frame=>sameUrl(frame.url,def.url));
    if (exact.length===1) return exact[0];
    // Two panels can hold the same ChatGPT address at once (two home
    // frames, or the same conversation twice): each panel has its own
    // iframe document, so a home-ok definition takes the first
    // unclaimed match instead of stalling on the ambiguity. Strict
    // definitions (Muse, Dot) still refuse duplicates.
    if (exact.length>1) return def.homeOk ? exact[0] : null;
    if (def.museAny) {
      const cand = pool.filter(frame=>isMuseChatUrl(frame.url));
      if (cand.length===1) return cand[0];
    }
    if (def.homeOk && def.url==="https://chatgpt.com/") {
      const homes = pool.filter(frame=>frame.url.replace(/\/$/,"")==="https://chatgpt.com");
      if (homes.length>=1) return homes[0];
      const chats = pool.filter(frame=>isChatgptChatUrl(frame.url));
      if (chats.length===1) return chats[0];
    }
    if (def.homeOk && def.matchPrefix) {
      const cand = pool.filter(frame=>frame.url === def.matchPrefix || frame.url.startsWith(def.matchPrefix + "/"));
      if (cand.length >= 1) return cand[0];
    }
    if (def.homeOk && def.claudeAi) {
      const cand = pool.filter(frame=>frame.url === def.url || isClaudeAiChatUrl(frame.url));
      if (cand.length >= 1) return cand[0];
    }
    return null;
  };
  const routes = [];
  for (const def of [...definitions.filter(d=>!d.homeOk), ...definitions.filter(d=>d.homeOk)]) {
    const frame = matchFrame(def);
    if (def.news || def.viewOnly) {
      if (frame) {
        claimed.add(frame.documentId);
        show("Panel4","Showing " + (def.viewLabel ?? "news") + ".");
      }
      continue;
    }
    if (!frame) {
      show(def.name, def.dotAny ? "Open your Dot in this panel. It binds on its own." : "Waiting for the exact live chat.");
      continue;
    }
    claimed.add(frame.documentId);
    routes.push({name:def.name, operateName:def.operateName, slot:def.slot ?? null, url:frame.url, id:tab.id, documentId:frame.documentId, expectedTitle:def.expectedTitle ?? null, token:crypto.randomUUID()});
  }
  // Every open panel binds on its own (Gev, 1.31.0): no panel
  // waits for another, and a panel that is not ready yet never
  // blocks the ones that are. A route already bound to the same
  // frame document keeps its binding; a new or moved route binds
  // alone and saves what it is showing.
  void noteDeadChat(savedGpt?.url, "rememberedChatgpt", "ChatGPT");
  if (panel4Visible && panel4Provider === "chatgpt") void noteDeadChat(savedGpt2?.url, "rememberedChatgpt2", "Panel4");
  let boundChanged = false;
  for (const route of routes) {
    const current = bound.find(b => b.name === route.name);
    if (current && current.documentId === route.documentId) {
      // Same frame document: keep the binding only while it is truly
      // healthy. A stale in-page binding rebinds alone (autorecover,
      // Gev 1.32.0) instead of failing the next send.
      let healthy = false;
      try { healthy = await step(current, "health"); } catch { healthy = false; }
      if (healthy) continue;
    }
    if (await all([route], "bind")) {
      bound = [...bound.filter(b => b.name !== route.name), route];
      boundChanged = true;
      if (route.name === "Exrem" && isDotUrl(route.url)) {
        dot = route.url;
        if ($("dot").value.trim() !== route.url) $("dot").value = route.url;
        await chrome.storage.local.set({agentDotUrl: route.url});
      }
      if (route.name === "Muse") {
        const same = route.url === muse.href;
        const rememberedMuse = {url: route.url, ...(same && saved?.id ? {id: saved.id} : {}), ...(same && realMuseTitle(saved) ? {title: realMuseTitle(saved)} : {})};
        await chrome.storage.local.set({rememberedMuse});
      }
      if (route.name === "ChatGPT" && isChatgptChatUrl(route.url)) {
        await chrome.storage.local.set({rememberedChatgpt: {url: route.url}});
      }
      if (route.name === "Panel4") await saveRouteMemory(route, savedClaude2);
    }
  }
  if (boundChanged) {
    settingsDirty = false;
    pendingFrameBind = null;
  }
  refreshPanelDropdowns();
  void populatePanel4Select();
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
  if (embeddedBox.checked) return bindFrames();
  // A closed required panel stays closed in tab mode too; the open
  // panels keep their existing routes instead of rebinding it.
  if (panelIsClosed("Muse") || panelIsClosed("Exrem")) return;
  showLivePanels(false);
  await chrome.declarativeNetRequest.updateSessionRules({removeRuleIds:[100,101,102,103]});
  if (panel4Visible) show("Panel4","The fourth panel works in live panels.");
  const tabs = await findMuse();
  const {rememberedMuse:saved} = await chrome.storage.local.get("rememberedMuse");
  const matching = tabs.filter(tab => tab.url === saved?.url);
  const selected = matching.find(tab => tab.id === saved?.id)
    ?? (matching.length === 1 ? matching[0] : null);
  if (saved && !tabs.some(tab => tab.url === saved.url || tab.pendingUrl === saved.url) && new URL(saved.url).origin === "https://muse.ai") {
    await openInBackground(saved.url);
  }
  if (selected && $("muse")) $("muse").value = String(selected.id);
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
    if (auto && $("chatgpt")) $("chatgpt").value = String(auto.id);
  }
  if (isChatgptChatUrl(savedGpt?.url)) {
    const matching = gptTabs.filter(tab => tab.url === savedGpt.url);
    const gptSelected = matching.find(tab => tab.id === savedGpt.id) ?? (matching.length === 1 ? matching[0] : null);
    if (!gptTabs.some(tab => tab.url === savedGpt.url || tab.pendingUrl === savedGpt.url)) {
      await openInBackground(savedGpt.url);
    }
    if (gptSelected) {
      if ($("chatgpt")) $("chatgpt").value = String(gptSelected.id);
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
// Agents only (Gev, 1.36.0): a toggle beside Send all. On, the
// shared prompt reaches agent panels only (Muse and Dot, in any
// seat). The choice persists and the last used setting wins.
const agentsOnlyOn = () => $("agents-only")?.getAttribute("aria-pressed") === "true";
const sendTargets = () => agentsOnlyOn() ? bound.filter(route => route.operateName === "Muse" || route.operateName === "Exrem") : [...bound];
const agentsToggle = $("agents-only");
if (agentsToggle) {
  chrome.storage.local.get("agentsOnly").then(({agentsOnly}) => {
    agentsToggle.setAttribute("aria-pressed", agentsOnly ? "true" : "false");
  }).catch(() => {});
  agentsToggle.addEventListener("click", () => {
    const on = agentsToggle.getAttribute("aria-pressed") !== "true";
    agentsToggle.setAttribute("aria-pressed", String(on));
    void chrome.storage.local.set({agentsOnly: on});
    show("Workspace", on ? "Agents only on. Send all reaches Muse and Dot panels only." : "Agents only off. Send all reaches every open panel.");
  });
}
// Foolproof Send all (Gev, fix 4, 1.37.0): no silent skips. Before
// sending, open panels that are not bound get bind attempts. Each
// targeted panel then runs its own pipeline: inspect, prepare,
// verify, send, and a visibility confirmation. A panel that fails
// gets a reload and one full retry. A panel that still fails says
// so on its own header, and the workspace line names every panel
// that received nothing.
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
const panel4OperateName = () => ({chatgpt: "ChatGPT", Muse: "Muse", dot: "Exrem", gemini: "Gemini", deepseek: "DeepSeek", claude: "Claude"})[panel4Provider] ?? null;
const openPanelNames = () => ["Muse", "Exrem", "ChatGPT", ...(panel4Visible ? ["Panel4"] : [])].filter(name => !panelIsClosed(name));
const panelIsViewOnly = name => name === "Panel4" && panel4OperateName() === null;
const expectedPanelNames = () => openPanelNames().filter(name => {
  if (panelIsViewOnly(name)) return false;
  if (!agentsOnlyOn()) return true;
  const operateName = name === "Panel4" ? panel4OperateName() : ({Muse: "Muse", Exrem: "Exrem", ChatGPT: "ChatGPT"})[name];
  return operateName === "Muse" || operateName === "Exrem";
});
async function recoverOpenPanels() {
  for (let round = 0; round < 3; round++) {
    const missing = expectedPanelNames().filter(name => !bound.some(route => route.name === name));
    if (!missing.length) return;
    await bindFrames();
    if (expectedPanelNames().every(name => bound.some(route => route.name === name))) return;
    await wait(1200);
  }
}
async function deliverTo(route, prompt) {
  try {
    await step(route, "inspect", prompt);
  } catch (error) {
    if (!/changed|Bind .* again/i.test(error?.message ?? "")) throw error;
    await bindFrames();
    const fresh = bound.find(b => b.name === route.name);
    if (!fresh) throw Error("The panel went stale and did not rebind.");
    route = fresh;
    await step(route, "inspect", prompt);
  }
  if (!await all([route], "prepare", prompt, true)) throw Error("The panel would not stage the message.");
  let verified = false;
  for (let attempt = 0; attempt < 10 && !verified; attempt++) {
    verified = await all([route], "verify", prompt);
    if (!verified) await wait(250);
  }
  if (!verified) throw Error("The panel would not accept the message.");
  if (!await all([route], "send", prompt)) throw Error("The send step failed.");
  // The click landed. Confirmation reads the conversation back, but a
  // panel that navigates on send (a new chat) invalidates the bound
  // document, so a failed read means unconfirmed, never a false
  // failure, and it never triggers the reload recovery below.
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const snap = await step(route, "snapshot");
      const text = typeof snap === "string" ? snap : (snap?.text ?? "");
      if (text.includes(prompt)) return {name: route.name, confirmed: true};
    } catch {}
    if (attempt === 0) {
      await bindFrames();
      route = bound.find(b => b.name === route.name) ?? route;
    }
    await wait(1500);
  }
  // A snapshot is partial by design (last 30 messages, capped), so a
  // missing prompt in it never proves the send failed. The click is
  // the delivery; the read-back only upgrades the status when it can.
  return {name: route.name, confirmed: false};
}
async function deliverWithRecovery(route, prompt) {
  try {
    return await deliverTo(route, prompt);
  } catch (firstError) {
    await refreshPanel(route.name);
    let fresh = null;
    for (let attempt = 0; attempt < 20 && !fresh; attempt++) {
      await wait(1000);
      await bindFrames();
      fresh = bound.find(b => b.name === route.name) ?? null;
    }
    if (!fresh) throw Error("The panel did not come back after a reload. " + (firstError?.message ?? ""));
    return await deliverTo(fresh, prompt);
  }
}
action("send",async()=>{
  const prompt=$("prompt").value;
  if(!prompt.trim())throw Error("Enter a prompt");
  await recoverOpenPanels();
  const targets = sendTargets();
  if (!targets.length) { show("Workspace", agentsOnlyOn() ? "Agents only is on, and no agent panel is ready." : "No panel is ready."); return; }
  const results = await Promise.allSettled(targets.map(route => deliverWithRecovery(route, prompt)));
  const delivered = [];
  results.forEach((result, index) => {
    if (result.status === "fulfilled") {
      delivered.push(result.value.name);
      show(result.value.name, result.value.confirmed ? "Delivered." : "Sent. Confirmation was not possible.");
    }
    else show(targets[index].name, "Send failed. " + (result.reason?.message ?? "Unknown error."));
  });
  const missing = expectedPanelNames().filter(name => !delivered.includes(name));
  show("Workspace", (delivered.length ? "Delivered to " + delivered.join(", ") + "." : "Nothing was delivered.") + (missing.length ? " No message went to " + missing.join(", ") + "." : ""));
});
// Ctrl+Enter (or Cmd+Enter) in the prompt sends to every bound panel.
$("prompt").addEventListener("keydown", event => {
  if ((event.ctrlKey || event.metaKey) && event.key === "Enter") {
    event.preventDefault();
    if (!$("send").disabled) $("send").click();
  }
});


async function refreshPanels() {
  if (embeddedBox.checked) return;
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
// A panel hidden by the single-panel layout has no visible composer,
// so its health probe fails by design. Treat a layout-hidden bound
// route as healthy: switching views must never tear down its binding.
function routeLayoutHidden(route) {
  try {
    const frame = $(route.name.toLowerCase() + "-frame");
    if (!frame) return false;
    if (typeof frame.checkVisibility === "function") return !frame.checkVisibility();
    if (typeof frame.getBoundingClientRect === "function") return frame.getBoundingClientRect().width === 0;
  } catch {}
  return false;
}
async function checkBindings() {
  const focusGuard = ["dot", "panel4-dot", "panel4-news", "panel4-provider"].some(id => { const n = $(id); return n && document.activeElement === n; });
  if (busy || checking || (settingsDirty && !pendingFrameBind) || focusGuard) return;
  checking = true;
  try {
    if (pendingFrameBind && embeddedBox.checked && pendingFrameBind === $("dot").value.trim()) {
      await runAction(bindFrames);
      return;
    }
    const {agentDotUrl:savedDot, rememberedMuse:savedMuse, rememberedChatgpt:savedGpt} = await chrome.storage.local.get(["agentDotUrl","rememberedMuse","rememberedChatgpt"]);
    if (busy || settingsDirty) return;
    // Any open panel that is not bound yet stays pending, so the
    // steady check keeps retrying it: a Dot opened inside its panel
    // after load binds on this pass, with no Bind click (1.31.0).
    const openPending = embeddedBox.checked && ["Muse", "Exrem", "ChatGPT"].some(name => !panelIsClosed(name) && !bound.some(route => route.name === name));
    // A fourth panel that missed its first bind window after a
    // provider swap stays pending too, so the steady check retries
    // it instead of leaving it waiting forever (found in 1.23.0
    // verification: Gemini to Claude swap stuck on Waiting).
    const panel4Pending = embeddedBox.checked && panel4Visible && panel4Provider !== "news" && !panel4Provider.startsWith("custom:") && !bound.some(route => route.name === "Panel4");
    await syncChatgptMemory();
    await syncMuseMemory();
    await syncGeminiMemory();
    await syncDeepseekMemory();
    await syncClaudeAiMemory();
    const snapshot = [...bound];
    if (snapshot.length >= 2) {
      const results = await Promise.allSettled(snapshot.map(route => routeLayoutHidden(route) ? true : step(route,"health")));
      if (busy || settingsDirty || snapshot.some((route,i) => bound[i] !== route)) return;
      if (results.every(result => result.status === "fulfilled" && result.value === true)) {
        if (!openPending && !panel4Pending) {
          refreshPanelDropdowns();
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
  ["Muse", "Exrem"].filter(name => !panelIsClosed(name)).every(name => bound.some(route => route.name === name)) &&
  (!embeddedBox.checked || panelIsClosed("ChatGPT") || bound.some(route => route.name === "ChatGPT"));
async function bindOnPageLoad(attempts = STARTUP_MAX_ATTEMPTS, elapsed = 0) {
  if (settingsDirty || bindingComplete()) return;
  // Every open panel autobinds (Gev, 1.31.0): probing needs no
  // saved conversation and no typed Dot address.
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
