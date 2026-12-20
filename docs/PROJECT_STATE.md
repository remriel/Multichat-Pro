# Musedot | Project state

Chrome and Edge Manifest V3 extension for side-by-side Muse, Dot, and ChatGPT chats. The unpacked package is self-contained. Existing URL and binding storage keys are preserved so users can update in place.

The workspace binds the remembered pair on page load, waits briefly for both composers, and checks every 30 seconds thereafter. Since 1.4.3 the saved URL is the binding identity: a saved Muse title is only a hint, and a missing, generic, or drifted title never blocks automatic binding. Startup probing runs fast for 20 seconds, then slower for about ten minutes, before the 30-second check takes over. A lost binding reconnects only to those addresses; it never submits a message, changes drafts, or selects an ambiguous match. A user still chooses the destinations and clicks Send All. No permissions added in 1.4.0.

Updates apply themselves since 1.5.3: the installer drops update.json beside the package, and the workspace reloads the extension once at startup when that version differs from the loaded manifest, because browsers keep serving the loaded build of an unpacked extension after its files change on disk (the cause of the Edge-only failure Gev reported). Since 1.5.0 a third panel covers ChatGPT. Since 1.5.1 it binds on its own with no pick: in live-panel mode the frame loads the saved conversation, or ChatGPT home (a new chat) when nothing is saved, and a prompt sent from home lands in a new conversation whose /c/ URL is then saved as rememberedChatgpt. In tab mode an open ChatGPT tab is auto-selected the same way. The panel dropdown still switches to a specific open conversation. The Muse and Dot pair stays required; the ChatGPT panel joins when its tab or frame is ready and never blocks the pair, and a late ChatGPT join binds alone without rebinding the pair. The shared prompt sends to every bound panel. A ChatGPT destination is identified by its chatgpt.com URL alone (/c/ or home), with no title requirement.

## Resume here

Read [progress](PROGRESS.md), then run `node tests/auto-bind.test.mjs`. Verify any real browser test on an isolated profile without sending prompts. Keep account-specific URLs and data out of releases.
