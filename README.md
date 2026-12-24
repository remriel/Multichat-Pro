# Multichat Pro

**One prompt. Two conversations. Side by side.**

Multichat Pro puts [Muse](https://muse.ai/) and your ChatGPT Dot in one browser workspace. Send the same brief to both, compare their answers as they arrive, then follow up in either chat without juggling tabs.

[**Download Multichat Pro**](https://github.com/remriel/Multichat-Pro/releases/latest) · [Report an issue](https://github.com/remriel/Multichat-Pro/issues)

## What it does

- **Compare two takes.** Give both assistants the same question or brief and read their replies side by side.
- **Keep your chats ready.** Multichat Pro remembers the pair in your browser, reconnects on page load, and checks for lost bindings about every 30 seconds while the workspace is open.
- **Choose your view.** Show both conversations, focus on just one, or go full-screen.
- **Stay in control.** Dry Run checks both destinations. Reconnecting never sends anything. **Send both** is a separate, explicit action and can replace an existing draft in either destination.

## Get started

1. Download the ZIP from [the latest release](https://github.com/remriel/Multichat-Pro/releases/latest) and extract it.
2. Open `chrome://extensions` in Chrome or `edge://extensions` in Edge. Enable **Developer mode**, click **Load unpacked**, and select the extracted folder.
3. Open Multichat Pro from your browser toolbar. Sign in to Muse and ChatGPT in that browser profile, select the Muse conversation, and paste the full URL for your ChatGPT Dot.
4. Click **Bind** once to save the pair, then try **Dry run**. The next time you open Multichat Pro, it reconnects to those saved conversations.

Multichat Pro is distributed as an unpacked extension through GitHub Releases. It isn’t affiliated with Muse or OpenAI and isn’t listed in the Chrome Web Store. You need working access to both services. For updates, replace the files in the same unpacked folder and reload the existing extension so your browser keeps its saved settings.

## Privacy and permissions

Chat destinations stay in this browser profile. Multichat Pro has no separate backend, and your prompts go to the two services you choose when you click **Send both**. The extension needs access to Muse and ChatGPT tabs to locate their composers and display conversations. **Live panels** adjusts framing headers only for the selected pages inside its own workspace; turn it off to use regular browser tabs instead.

## Contributing

If a chat won’t bind, tell us your browser version, Multichat Pro version, whether **Live panels** is on, and what the status says. **Don’t post private chat URLs or screenshots that show conversation contents or account details.**

Run the binding regression tests with `node tests/auto-bind.test.mjs`. See [LICENSE](LICENSE) for licensing and the included Panelize attribution.
