# Musedot

A standalone Chrome extension with two conversation panels and a shared Send All button.

Extract the release ZIP. Open Chrome's Extensions page, enable Developer mode, and choose Load unpacked. Select the extracted folder.

Open your Muse conversation and enter your exact Dot URL. Pick the Muse tab, open the Dot, then bind both conversations. Dry run checks both destinations without entering or submitting a prompt.

The extension shows text from the bound conversations and opens the original tabs for full chat controls. The Dot URL is stored locally. The source package contains no personal route or session data.

The comparison UI uses styles from [Manho/Panelize](https://github.com/Manho/Panelize) under the included MIT license.

## 1.3.0: Chat-first workspace
- Both chats fill the window side by side at desktop widths. Select Muse or Dot to focus one chat without reloading either panel.
- Narrow windows show one chat at a time, with both selectors in the header.
- The full-screen icon hides browser chrome where supported. Esc exits full screen.
- The shared composer stays one line tall until text wraps. Existing routing and permissions are unchanged.
## 1.4.0: Recover lost bindings
- Every 30 seconds while the workspace is open, recheck the two connections and reconnect only to the saved conversations if a binding is lost. Chrome may delay checks in suspended background tabs.
- Recovery won't click Send, replace drafts, select a different conversation or interrupt an active send. If the saved chat is ambiguous, pick it manually again.
- Updating in the same unpacked folder keeps the extension ID and saved settings. In Chrome or Edge, click **Reload** on the extension and reopen its workspace. Do not remove and reinstall it if you want to retain settings.

## 1.4.1: Musedot
The extension and the existing private repository now use the Musedot name. The 30-second binding recovery is unchanged.

## 1.4.2: Bind on page load
- Successfully bound destinations are remembered locally across workspace reloads and browser restarts. Opening the workspace checks the saved pair immediately and retries briefly while the pages and composers load.
- After startup, the existing 30-second check handles lost bindings. With no saved pair, pick and bind both chats once. An update in the same extension registration keeps the saved pair.
