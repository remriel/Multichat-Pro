# Musedot | Progress

- 2026-12-17 | Dot | Incorporated the 1.3.0 unpacked workspace, renamed the extension to Musedot and added 30-second lost-binding recovery.
- Verified fixture coverage for both tab and frame recovery, healthy no-op, busy and unsaved settings guards, ambiguous targets, new profiles, replaced composers, wrong routes, and no prompt sends.
- Package release 1.4.0 from the reviewed main branch. Browser reloads are separate from copying the unpacked files.

- 2026-12-17 | Dot | Corrected the product and repository name to Musedot in 1.4.1. No binding or permissions changes.

- 2026-12-17 | Dot | 1.4.2 binds on page load using the remembered pair. An embedded-frame and cold-tab regression confirms recovery before the first 30-second tick; new installs and unsaved settings still do not auto-select or send.
