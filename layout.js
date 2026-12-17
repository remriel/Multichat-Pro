const app = document.querySelector("#app");
const narrow = matchMedia("(max-width: 719px)");
const layoutButtons = [...document.querySelectorAll("[data-layout]")];
const panels = [...document.querySelectorAll("[data-provider]")];
const fullscreen = document.querySelector("#full-screen");
let chosen = "both";
let lastSingle = "muse";

function render() {
  const active = narrow.matches && chosen === "both" ? lastSingle : chosen;
  app.dataset.panel = active;
  for (const button of layoutButtons) button.setAttribute("aria-pressed", String(button.dataset.layout === active));
  for (const panel of panels) {
    const hide = active !== "both" && panel.dataset.provider !== active;
    if (hide && panel.contains(document.activeElement)) layoutButtons.find(b => b.dataset.layout === active)?.focus();
    panel.hidden = hide;
  }
}
for (const button of layoutButtons) {
  button.addEventListener("click", () => {
    chosen = button.dataset.layout;
    if (chosen !== "both") lastSingle = chosen;
    render();
  });
}
narrow.addEventListener("change", render);
render();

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
