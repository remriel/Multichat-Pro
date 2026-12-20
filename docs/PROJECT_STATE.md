# Musedot | Project state

Chrome and Edge Manifest V3 extension for side-by-side Muse, Dot, and ChatGPT chats. The unpacked package is self-contained. Existing URL and binding storage keys are preserved so users can update in place.

The workspace binds the remembered pair on page load, waits briefly for both composers, and checks every 30 seconds thereafter. Since 1.4.3 the saved URL is the binding identity: a saved Muse title is only a hint, and a missing, generic, or drifted title never blocks automatic binding. Startup probing runs fast for 20 seconds, then slower for about ten minutes, before the 30-second check takes over. A lost binding reconnects only to those addresses; it never submits a message, changes drafts, or selects an ambiguous match. A user still chooses the destinations and clicks Send All. No permissions added in 1.4.0.

Since 1.5.0 a third panel covers a regular ChatGPT conversation (chatgpt.com/c/...). The user picks one of his open ChatGPT chats in the panel dropdown; the choice is saved as rememberedChatgpt and auto-binds on page load in both live-panel and tab modes. The Muse and Dot pair stays required; the ChatGPT panel joins when its tab or frame is ready and never blocks the pair. The shared prompt sends to every bound panel. The ChatGPT conversation is identified by its /c/ URL alone, with no title requirement.

## Resume here

Read [progress](PROGRESS.md), then run `node tests/auto-bind.test.mjs`. Verify any real browser test on an isolated profile without sending prompts. Keep account-specific URLs and data out of releases.
