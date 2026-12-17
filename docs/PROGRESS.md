# Musedot | Progress

- 2026-12-17 | Dot | Incorporated the 1.3.0 unpacked workspace, renamed the extension to Musedot and added 30-second lost-binding recovery.
- Verified fixture coverage for both tab and frame recovery, healthy no-op, busy and unsaved settings guards, ambiguous targets, new profiles, replaced composers, wrong routes, and no prompt sends.
- Package release 1.4.0 from the reviewed main branch. Browser reloads are separate from copying the unpacked files.

- 2026-12-17 | Dot | Corrected the product and repository name to Musedot in 1.4.1. No binding or permissions changes.

- 2026-12-17 | Dot | 1.4.2 binds on page load using the remembered pair. An embedded-frame and cold-tab regression confirms recovery before the first 30-second tick; new installs and unsaved settings still do not auto-select or send.

- 2026-12-17 | Riel / Muse | 1.4.3 fixes page-load auto-bind failures reported by Gev on the desktop shortcut launch. Root causes in app.js: the auto-bind gates required the saved Muse title and matched tabs by title, so a title that drifted during load or after a rename blocked binding forever; the live-panel path stored the generic title "Muse" and then demanded the frame title equal it; startup probing stopped after 20 seconds, before cold standalone windows finish loading. The saved URL is now the identity, a missing or generic title never blocks binding, frame URLs match with a trailing-slash tolerance and use the frame URL, and startup probing continues at a slower pace for about ten minutes before the 30-second check takes over. New regression cases fail on 1.4.2 code and pass on 1.4.3: title drift, missing saved title, placeholder frame title, slow frames past the fast startup window. No live browser test on Gev's Gev-profile machine; that profile was not verified in earlier records.
