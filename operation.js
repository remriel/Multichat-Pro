// Runs in the extension's isolated world, once per phase of one operation.
export function operate(name, path, phase, token, prompt, replaceDraft = false, expectedTitle = null) {
  try {
    const dot = name === "Exrem";
    const gpt = name === "ChatGPT";
    const gem = name === "Gemini";
    const dsk = name === "DeepSeek";
    const cla = name === "Claude";
    const chat = dot || gpt || gem || dsk || cla;
    if (location.href !== path) throw Error("Destination changed");
    const url = new URL(path);
    if (dot && (url.origin !== "https://chatgpt.com" || !/^\/dots\/[A-Za-z0-9~_-]+$/.test(url.pathname) || !/^(?:Exrem|Dot)$/i.test(document.title))) throw Error("Dot identity changed");
    // A Gemini conversation is identified by its gemini.google.com URL
    // alone (/app for a new chat, /app/<id> for a conversation). Titles
    // drift, so no title is required.
    if (gem && (url.origin !== "https://gemini.google.com" || !/^\/app(\/[A-Za-z0-9_-]+)?$/.test(url.pathname))) throw Error("Gemini identity changed");
    // DeepSeek conversations live under /a/chat, one chat at
    // /a/chat/s/<id>. URL identity only, like Gemini.
    if (dsk && (url.origin !== "https://chat.deepseek.com" || !/^\/a\/chat(\/s\/[A-Za-z0-9_-]+)?$/.test(url.pathname))) throw Error("DeepSeek identity changed");
    // Claude means claude.ai (Gev, 1.20.0), not muse.ai. A chat is
    // /chat/<id>; a new chat is /new. URL identity only.
    if (cla && (url.origin !== "https://claude.ai" || !/^(\/chat\/[A-Za-z0-9-]+|\/new)$/.test(url.pathname))) throw Error("Claude identity changed");
    // A regular ChatGPT chat is identified by its /c/ URL alone. Titles
    // drift as a conversation loads or is renamed, so no title is required.
    // The ChatGPT home page (a new chat) is also a valid destination.
    if (gpt && (url.origin !== "https://chatgpt.com" || !/^(\/c\/[A-Za-z0-9-]+|\/)$/.test(url.pathname))) throw Error("ChatGPT identity changed");
    if (!chat && (url.origin !== "https://muse.ai" || (expectedTitle && document.title !== expectedTitle))) throw Error("Muse identity changed");
    // ChatGPT pages vary: a conversation uses #prompt-textarea, while the
    // home page of a build environment uses a differently labeled editor.
    // Prefer #prompt-textarea; otherwise take all contenteditable editors.
    const editorCandidates = () => {
      if (gpt) {
        const preferred = [...document.querySelectorAll('#prompt-textarea[contenteditable=true]')];
        return preferred.length ? preferred : [...document.querySelectorAll('[contenteditable=true]')];
      }
      if (gem) {
        const preferred = [...document.querySelectorAll('div[contenteditable="true"][aria-label="Enter a prompt for Gemini"]')];
        return preferred.length ? preferred : [...document.querySelectorAll('.ql-editor[contenteditable="true"]')];
      }
      if (dsk) {
        const preferred = [...document.querySelectorAll('textarea#chat-input, textarea[placeholder="Message DeepSeek"]')];
        return preferred.length ? preferred : [...document.querySelectorAll('textarea')];
      }
      if (cla) {
        const preferred = [...document.querySelectorAll('div[contenteditable="true"][aria-label="Write your prompt to Claude"]')];
        return preferred.length ? preferred : [...document.querySelectorAll('.ProseMirror[contenteditable="true"]')];
      }
      return [...document.querySelectorAll(dot ? '[contenteditable=true][aria-label="Message"]' : 'textarea[aria-label="Message"]')];
    };
    if (phase === "health") {
      const binding = globalThis.panelizeAgentBinding;
      const candidates = editorCandidates().filter(node => node.checkVisibility() && node.getBoundingClientRect().width > 0);
      const editor = globalThis.panelizeBoundEditor;
      return {healthy: binding?.signal.aborted === false && binding.title === document.title &&
        globalThis.panelizeBoundToken === token && candidates.length === 1 && candidates[0] === editor};
    }
    if (phase === "snapshot") {
      const binding = globalThis.panelizeAgentBinding;
      if (!binding || binding.signal.aborted || globalThis.panelizeBoundToken !== token || binding.title !== document.title)
        throw Error("Conversation changed. Bind conversations again.");
      const lines = dot
        ? [...document.querySelectorAll("article[data-message-id] .message-content")].slice(-30).map(node => node.innerText)
        : gpt
        ? [...document.querySelectorAll("article[data-message-id]")].slice(-30).map(node => node.innerText)
        : gem
        ? [...document.querySelectorAll("user-query, model-response")].slice(-30).map(node => node.innerText)
        : dsk
        ? [...document.querySelectorAll(".ds-message")].slice(-30).map(node => node.innerText)
        : cla
        ? [...document.querySelectorAll('[data-testid="user-message"], [data-testid="assistant-message"]')].slice(-30).map(node => node.innerText)
        : [document.querySelector('[role="log"][data-hatch-chat-column]')?.innerText ?? ""];
      return {text: lines.join("\n\n").trim().slice(-24000)};
    }
    if (phase === "copy") {
      // The panel copy button takes ALL text and images available in
      // the panel: every message in the conversation, with none of the
      // snapshot limits (no last-30 window, no 24,000 character cap).
      // Text goes out plain; the same blocks also go out as HTML with
      // their images, so a paste into a rich editor keeps the images.
      const binding = globalThis.panelizeAgentBinding;
      if (!binding || binding.signal.aborted || globalThis.panelizeBoundToken !== token || binding.title !== document.title)
        throw Error("Conversation changed. Bind conversations again.");
      const blocks = dot
        ? [...document.querySelectorAll("article[data-message-id] .message-content")]
        : gpt
        ? [...document.querySelectorAll("article[data-message-id]")]
        : gem
        ? [...document.querySelectorAll("user-query, model-response")]
        : dsk
        ? [...document.querySelectorAll(".ds-message")]
        : cla
        ? [...document.querySelectorAll('[data-testid="user-message"], [data-testid="assistant-message"]')]
        : [document.querySelector('[role="log"][data-hatch-chat-column]')].filter(Boolean);
      const text = blocks.map(node => node.innerText ?? "").join("\n\n").trim();
      let images = 0;
      const htmlParts = blocks.map(node => {
        const clone = node.cloneNode(true);
        for (const img of clone.querySelectorAll("img")) {
          images++;
          try { img.src = img.src; img.removeAttribute("srcset"); } catch {}
        }
        for (const a of clone.querySelectorAll("a[href]")) {
          try { a.href = a.href; } catch {}
        }
        return clone.outerHTML ?? "";
      });
      return {text, html: htmlParts.join("\n"), images};
    }
    if (phase === "list") {
      // The Muse panel dropdown is filled from the conversation links in
      // the bound Muse page sidebar (his Muse chats and side chats).
      const binding = globalThis.panelizeAgentBinding;
      if (!binding || binding.signal.aborted || globalThis.panelizeBoundToken !== token || binding.title !== document.title)
        throw Error("Conversation changed. Bind conversations again.");
      if (name === "ChatGPT") {
        // The ChatGPT dropdown is filled from the conversation links in
        // the bound page sidebar, plus the chat this page is on. A
        // ChatGPT page title is the conversation title.
        const seenG = new Map();
        for (const a of document.querySelectorAll('a[href^="/c/"]')) {
          const u = new URL(a.getAttribute("href"), location.href);
          if (u.origin !== "https://chatgpt.com" || !/^\/c\/[A-Za-z0-9-]+$/.test(u.pathname)) continue;
          const t = (a.innerText || "").trim().replace(/\s+/g, " ");
          if (t && !seenG.has(u.href)) seenG.set(u.href, t);
        }
        let currentG = null;
        if (/^\/c\/[A-Za-z0-9-]+$/.test(new URL(location.href).pathname))
          currentG = {url: location.href, title: document.title || "ChatGPT conversation"};
        // The seven most recent conversations come from ChatGPT's own
        // conversations endpoint, so they load even on pages whose
        // sidebar shows no chat links (the build-environment home).
        // The fetch is async and this operation is synchronous: kick
        // it off in the background, stash the result on the window,
        // and let the workspace ask again a moment later (dbPending).
        let dbPending = false;
        const stashG = globalThis.__musedotGptRecent;
        if (typeof fetch === "function") {
          if (!stashG || Date.now() - stashG.at > 30000) {
            dbPending = !stashG;
            try {
              Promise.resolve()
                .then(() => fetch("/api/auth/session"))
                .then(r => r.json())
                .then(session => fetch("/backend-api/conversations?offset=0&limit=7&order=updated", {headers: {Authorization: "Bearer " + session.accessToken}}))
                .then(r => r.json())
                .then(data => {
                  const items = (data?.items ?? []).filter(c => c?.id).slice(0, 7)
                    .map(c => ({url: "https://chatgpt.com/c/" + c.id, title: String(c.title || "").trim() || "ChatGPT conversation"}));
                  if (items.length) globalThis.__musedotGptRecent = {at: Date.now(), items};
                })
                .catch(() => {});
            } catch {}
          }
        }
        if (stashG?.items)
          for (const item of stashG.items) if (!seenG.has(item.url)) seenG.set(item.url, item.title);
        return {chats: [...seenG].map(([url, title]) => ({url, title})).slice(0, 60), current: currentG, dbPending};
      }
      if (name === "Gemini") {
        // The Gemini dropdown is filled from the conversation links in
        // the bound page sidebar, plus the chat this page is on.
        const seenGem = new Map();
        for (const a of document.querySelectorAll('a[href^="/app/"]')) {
          const u = new URL(a.getAttribute("href"), location.href);
          if (u.origin !== "https://gemini.google.com" || !/^\/app\/[A-Za-z0-9_-]+$/.test(u.pathname)) continue;
          const t = (a.innerText || "").trim().replace(/\s+/g, " ");
          if (t && !seenGem.has(u.href)) seenGem.set(u.href, t);
        }
        let currentGem = null;
        if (/^\/app\/[A-Za-z0-9_-]+$/.test(new URL(location.href).pathname))
          currentGem = {url: location.href, title: document.title || "Gemini conversation"};
        return {chats: [...seenGem].map(([url, title]) => ({url, title})).slice(0, 60), current: currentGem};
      }
      if (name === "DeepSeek") {
        const seenDsk = new Map();
        for (const a of document.querySelectorAll('a[href^="/a/chat/s/"]')) {
          const u = new URL(a.getAttribute("href"), location.href);
          if (u.origin !== "https://chat.deepseek.com" || !/^\/a\/chat\/s\/[A-Za-z0-9_-]+$/.test(u.pathname)) continue;
          const t = (a.innerText || "").trim().replace(/\s+/g, " ");
          if (t && !seenDsk.has(u.href)) seenDsk.set(u.href, t);
        }
        let currentDsk = null;
        if (/^\/a\/chat\/s\/[A-Za-z0-9_-]+$/.test(new URL(location.href).pathname))
          currentDsk = {url: location.href, title: document.title || "DeepSeek conversation"};
        return {chats: [...seenDsk].map(([url, title]) => ({url, title})).slice(0, 60), current: currentDsk};
      }
      if (name === "Claude") {
        const seenCla = new Map();
        for (const a of document.querySelectorAll('a[href^="/chat/"]')) {
          const u = new URL(a.getAttribute("href"), location.href);
          if (u.origin !== "https://claude.ai" || !/^\/chat\/[A-Za-z0-9-]+$/.test(u.pathname)) continue;
          const t = (a.innerText || "").trim().replace(/\s+/g, " ");
          if (t && !seenCla.has(u.href)) seenCla.set(u.href, t);
        }
        let currentCla = null;
        if (/^\/chat\/[A-Za-z0-9-]+$/.test(new URL(location.href).pathname))
          currentCla = {url: location.href, title: document.title || "Claude conversation"};
        return {chats: [...seenCla].map(([url, title]) => ({url, title})).slice(0, 60), current: currentCla};
      }
      const seen = new Map();
      for (const a of document.querySelectorAll('a[href^="/conversation/"], a[href^="/chat/"]')) {
        const u = new URL(a.getAttribute("href"), location.href);
        if (u.origin !== "https://muse.ai" || !/^\/(conversation|chat)\//.test(u.pathname)) continue;
        const t = (a.innerText || "").trim().replace(/\s+/g, " ");
        if (t && !seen.has(u.href)) seen.set(u.href, t);
      }
      // Muse side chats live at /thread/<id> and are reached through the
      // app chat switcher, not links. Report the chat this page is on so
      // the workspace can name it in the dropdown and remember it.
      let current = null;
      if (/^\/thread\/[A-Za-z0-9-]+$/.test(new URL(location.href).pathname)) {
        const head = (document.body?.innerText || "").split("\n").map(line => line.trim()).find(Boolean);
        current = {url: location.href, title: head || "Muse side chat"};
      }
      // The Muse app caches its own side-chat list in IndexedDB
      // (hatch-chat-cache, store side-chat-lists): every session with its
      // id and title. IndexedDB reads are async and this operation is
      // synchronous, so a read is kicked off in the background and its
      // result is stashed on the window; the workspace asks again a
      // moment later and picks the stash up. dbPending tells it to retry.
      let dbPending = false;
      const stash = globalThis.__musedotDbChats;
      if (name === "Muse" && typeof indexedDB !== "undefined") {
        if (!stash || Date.now() - stash.at > 30000) {
          dbPending = !stash;
          try {
            const request = indexedDB.open("hatch-chat-cache");
            request.onsuccess = () => {
              try {
                const db = request.result;
                if (![...db.objectStoreNames].includes("side-chat-lists")) { db.close(); return; }
                const get = db.transaction("side-chat-lists", "readonly").objectStore("side-chat-lists").getAll();
                get.onsuccess = () => {
                  try {
                    const records = get.result || [];
                    let sessions = [];
                    for (const record of records)
                      if (Array.isArray(record?.sessions) && record.sessions.length > sessions.length) sessions = record.sessions;
                    const items = sessions
                      .filter(s => s && s.is_thread === true && s.archived !== true && typeof s.session_id === "string")
                      .sort((a, b) => Number(b.updated_at || 0) - Number(a.updated_at || 0))
                      .slice(0, 80)
                      .map(s => ({url: "https://muse.ai/thread/" + s.session_id, title: String(s.title || "").trim() || "Muse side chat"}));
                    globalThis.__musedotDbChats = {at: Date.now(), items};
                  } catch {}
                  db.close();
                };
                get.onerror = () => db.close();
              } catch {}
            };
          } catch {}
        }
      }
      if (name === "Muse" && stash?.items)
        for (const item of stash.items) if (!seen.has(item.url)) seen.set(item.url, item.title);
      return {chats: [...seen].map(([url, title]) => ({url, title})).slice(0, 80), current, dbPending};
    }
    const visible = e => e.checkVisibility() && e.getBoundingClientRect().width > 0;
    const editors = editorCandidates().filter(visible);
    if (editors.length !== 1) throw Error("Unique visible composer required");
    const editor = editors[0];
    const value = () => (chat && !dsk) ? editor.innerText.trim() : editor.value.trim();
    if (phase === "bind") {
      globalThis.panelizeAgentBinding?.abort();
      const binding = new AbortController();
      binding.title = document.title;
      globalThis.panelizeAgentBinding = binding;
      globalThis.panelizeBoundEditor = editor;
      globalThis.panelizeBoundToken = token;
      const invalidate = () => binding.abort();
      for (const event of ["pointerdown","keydown","popstate","hashchange","pagehide"]) {
        window.addEventListener(event,invalidate,{capture:true,signal:binding.signal});
      }
      return "Bound";
    }
    if (globalThis.panelizeAgentBinding?.signal.aborted !== false || globalThis.panelizeAgentBinding.title !== document.title || globalThis.panelizeBoundEditor !== editor || globalThis.panelizeBoundToken !== token)
      throw Error("Conversation changed. Bind destinations again.");
    if (phase === "inspect") {
      if (editor.disabled || editor.readOnly) throw Error("Composer is unavailable");
      const draft = value();
      globalThis.panelizeOperation = {token, editor, draft};
      if (draft && draft !== prompt.trim()) return {conflict: true};
      return value() ? "Matching draft ready" : "Ready";
    }
    const bound = globalThis.panelizeOperation;
    if (bound?.token !== token || bound.editor !== editor) throw Error("Composer changed");
    if (phase === "prepare") {
      if (!replaceDraft && value() === prompt.trim()) return "Matching draft retained";
      if (!replaceDraft && value() !== bound.draft) throw Error("Draft changed. Check the destinations again.");
      if (value() && !replaceDraft) throw Error("Composer contains a different draft");
      editor.focus();
      if (chat && !dsk) {
        if (value()) {
          const range = document.createRange();
          range.selectNodeContents(editor);
          const selection = window.getSelection();
          selection.removeAllRanges();
          selection.addRange(range);
        }
        if (!document.execCommand("insertText", false, prompt)) throw Error("Composer rejected draft");
      } else {
        Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,"value").set.call(editor,prompt);
        editor.dispatchEvent(new Event("input",{bubbles:true}));
      }
      return "Draft placed";
    }
    if (value() !== prompt.trim()) throw Error("Draft changed");
    const sendButtons = scope => [...scope.querySelectorAll("button")].filter(button =>
      visible(button) && /^(send|send message)$/i.test((button.ariaLabel || button.title || button.innerText || "").trim()));
    let scope = editor;
    let buttons = [];
    for (let depth = 0; depth < (chat ? 7 : 5) && scope; depth++, scope = scope.parentElement) {
      buttons = sendButtons(scope);
      if (buttons.length) break;
    }
    if (!buttons.length && dsk) {
      // DeepSeek's send control is an unlabeled icon button at the
      // right end of the composer. Take the last enabled clickable in
      // the composer scope that is not a known toggle or attach
      // control. Only runs when no labeled Send button exists.
      let scope2 = editor;
      for (let depth = 0; depth < 7 && scope2; depth++, scope2 = scope2.parentElement) {
        const cands = [...scope2.querySelectorAll('button, [role="button"]')].filter(el =>
          visible(el) && !el.disabled && el.getAttribute("aria-disabled") !== "true" &&
          !/attach|upload|think|search|globe|image|file/i.test(el.ariaLabel || el.title || ""));
        if (cands.length) { buttons = [cands[cands.length - 1]]; break; }
      }
    }
    if (buttons.length !== 1) throw Error("Could not identify a unique Send button. Draft retained.");
    if (buttons[0].disabled || buttons[0].getAttribute("aria-disabled") === "true") throw Error("Send control is disabled; draft retained");
    if (phase === "send") {
      delete globalThis.panelizeOperation;
      buttons[0].click();
      return "Send clicked; delivery unconfirmed";
    }
    return "Draft and send control verified";
  } catch (error) {
    return {error: error.message};
  }
}
