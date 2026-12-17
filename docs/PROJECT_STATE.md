# Musedot | Project state

Chrome and Edge Manifest V3 extension for side-by-side Muse and Dot chats. The unpacked package is self-contained. Existing URL and binding storage keys are preserved so users can update in place.

The workspace binds the remembered pair on page load, waits briefly for both composers, and checks every 30 seconds thereafter. Since 1.4.3 the saved URL is the binding identity: a saved Muse title is only a hint, and a missing, generic, or drifted title never blocks automatic binding. Startup probing runs fast for 20 seconds, then slower for about ten minutes, before the 30-second check takes over. A lost binding reconnects only to those addresses; it never submits a message, changes drafts, or selects an ambiguous match. A user still chooses the destinations and clicks Send All. No permissions added in 1.4.0.

## Resume here

Read [progress](PROGRESS.md), then run `node tests/auto-bind.test.mjs`. Verify any real browser test on an isolated profile without sending prompts. Keep account-specific URLs and data out of releases.
