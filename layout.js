const app = document.querySelector("#app");
const narrow = matchMedia("(max-width: 719px)");
const layoutButtons = [...document.querySelectorAll("[data-layout]")];
const panels = [...document.querySelectorAll("[data-provider]")];
const fullscreen = document.querySelector("#full-screen");
const versionEl = document.querySelector("#app-version");
if (versionEl) versionEl.textContent = "v" + chrome.runtime.getManifest().version;
const popout = document.querySelector("#popout");
// Popout (Gev, 1.35.0): the same workspace in its own window.
popout?.addEventListener("click", () => {
  chrome.windows.create({url: chrome.runtime.getURL("index.html"), type: "popup", width: 1500, height: 950});
});
let chosen = "both";
let lastSingle = "muse";

// Every main panel can be closed. The closed set persists in
// localStorage so a closed panel stays closed on the next open.
// Reopen paths: the All button reopens every closed panel, and a
// panel's own layout button (Muse / Dot / ChatGPT) reopens that
// panel. The fourth panel keeps its own plus/close controls.
const CLOSABLE = ["muse", "exrem", "chatgpt"];
let closedPanels = new Set();
try {
  const raw = localStorage.getItem("musedotClosedPanels");
  if (raw === null) {
    // Default panels (Gev, 1.15.0): Muse and Dot only. ChatGPT
    // starts closed until the user adds it with its layout button.
    // Once the user changes anything, their saved set rules.
    closedPanels = new Set(["chatgpt"]);
  } else {
    const saved = JSON.parse(raw);
    if (Array.isArray(saved)) closedPanels = new Set(saved.filter(name => CLOSABLE.includes(name)));
  }
} catch {}
function saveClosedPanels() {
  try { localStorage.setItem("musedotClosedPanels", JSON.stringify([...closedPanels])); } catch {}
}
function syncClosedDataset() {
  for (const panel of panels) {
    if (!panel.dataset) continue;
    if (CLOSABLE.includes(panel.dataset.provider)) {
      panel.dataset.closed = closedPanels.has(panel.dataset.provider) ? "true" : "false";
    }
  }
}
function notifyPanelsChanged() {
  syncClosedDataset();
  try { document.dispatchEvent(new CustomEvent("musedot-panels-changed")); } catch {}
}

// Layout rows (1.23.0, Panelize style): the user can ask for a 2x2
// grid. It only takes effect while four panels stand; with fewer
// panels the workspace falls back to one row.
let rowsPref = 1;
try { rowsPref = localStorage.getItem("multichatRows") === "2" ? 2 : 1; } catch {}
function saveRowsPref() {
  try { localStorage.setItem("multichatRows", String(rowsPref)); } catch {}
}
function render() {
  syncClosedDataset();
  const openMain = CLOSABLE.length - closedPanels.size;
  const panel4On = app.dataset.panel4 === "on";
  app.dataset.rows = rowsPref === 2 && openMain + (panel4On ? 1 : 0) === 4 ? "2" : "1";
  const active = narrow.matches && chosen === "both" ? lastSingle : chosen;
  app.dataset.panel = active;
  for (const button of layoutButtons) button.setAttribute("aria-pressed", String(button.dataset.layout === active));
  for (const panel of panels) {
    const closed = CLOSABLE.includes(panel.dataset.provider) && closedPanels.has(panel.dataset.provider);
    const hide = closed || (active !== "both" && panel.dataset.provider !== active);
    if (hide && panel.contains(document.activeElement)) layoutButtons.find(b => b.dataset.layout === active)?.focus();
    panel.hidden = hide;
  }
}
for (const button of layoutButtons) {
  button.addEventListener("click", () => {
    chosen = button.dataset.layout;
    let reopened = false;
    if (chosen === "both") {
      if (closedPanels.size) { closedPanels.clear(); reopened = true; }
    } else {
      lastSingle = chosen;
      if (closedPanels.delete(chosen)) reopened = true;
    }
    if (reopened) saveClosedPanels();
    render();
    if (reopened) notifyPanelsChanged();
  });
}
for (const button of document.querySelectorAll("[data-close-panel]")) {
  button.addEventListener("click", () => {
    const provider = button.dataset.closePanel;
    if (!CLOSABLE.includes(provider) || closedPanels.has(provider)) return;
    closedPanels.add(provider);
    saveClosedPanels();
    render();
    notifyPanelsChanged();
  });
}
narrow.addEventListener("change", render);
render();

// Small public API for app.js (1.22.0): the panel setup picker reads
// and replaces the closed set through here, so this file stays the
// single owner of the persisted state.
window.__multichatLayout = {
  getClosed: () => [...closedPanels],
  setClosed(names) {
    closedPanels = new Set((names || []).filter(name => CLOSABLE.includes(name)));
    saveClosedPanels();
    render();
    notifyPanelsChanged();
  },
  getRows: () => rowsPref,
  setRows(n) {
    rowsPref = n === 2 ? 2 : 1;
    saveRowsPref();
    render();
  },
  rerender: () => render()
};

function syncFullscreen() {
  const label = document.fullscreenElement ? "Exit full screen" : "Enter full screen";
  fullscreen.title = label;
  fullscreen.setAttribute("aria-label", label);
  fullscreen.querySelector("path").setAttribute("d", document.fullscreenElement ? "M9 4v5H4m16 0h-5V4m0 16v-5h5m-16 0h5v5" : "M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5");
}
if (!document.fullscreenEnabled) fullscreen.hidden = true;
fullscreen.addEventListener("click", async () => {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
  } catch {
    document.querySelector("#workspace").textContent = "Full screen is unavailable. Try F11 in your browser.";
  }
});
document.addEventListener("fullscreenchange", syncFullscreen);
