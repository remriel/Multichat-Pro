# Multichat Pro

**One prompt. Every AI you use. Side by side.**

Multichat Pro is a browser workspace for working with several AI chats at once. It opens with Muse and Dot, the pair you use every day, and every panel after that is your choice: ChatGPT, Claude (claude.ai), Gemini, DeepSeek, a news page, or a custom provider you add yourself by URL.

[**Download Multichat Pro**](https://github.com/remriel/Multichat-Pro/releases/latest) · [Report an issue](https://github.com/remriel/Multichat-Pro/issues)

## What it does

- **Start with Muse and Dot.** Those two panels open by default and reconnect to your saved conversations on load. Everything else is opt-in.
- **Customize every panel.** Each panel name is a color-coded dropdown. Pick another provider and it opens in the fourth panel in that panel's place. Top-bar shortcuts open Claude, Gemini, or DeepSeek in one click.
- **Add your own provider.** The **+ Custom** button takes a name, a URL, and a color. Your provider joins every dropdown and opens view-only in the fourth panel.
- **Send once, read everywhere.** One composer drives every open panel. **Dry run** checks the destinations first. **Send all** is a separate, explicit action.
- **Copy a whole panel.** The copy button takes all text and images in a panel, ready to paste into another agent or document.
- **Close what you do not need.** Every panel has a close button. Closed panels stay out of sends, and the rest expand to fill the space.
- **Stay bound.** Multichat Pro remembers each panel's conversation, reconnects on page load, and checks bindings about every 30 seconds. Switching to a single-panel view never tears down the hidden panels.

## Providers

| Provider | Opens as | Notes |
| --- | --- | --- |
| Muse | Default panel | muse.ai conversations |
| Dot | Default panel | Paste the exact Dot URL once |
| ChatGPT | Extra panel | chatgpt.com conversations |
| Claude | Extra panel | claude.ai conversations |
| Gemini | Extra panel | gemini.google.com conversations |
| DeepSeek | Extra panel | chat.deepseek.com conversations |
| News | Extra panel | View-only, any news URL |
| Custom | Your addition | View-only, any URL, your name and color |

## Get started

1. Download the ZIP from [the latest release](https://github.com/remriel/Multichat-Pro/releases/latest) and extract it.
2. Open `chrome://extensions` in Chrome or `edge://extensions` in Edge. Enable **Developer mode**, click **Load unpacked**, and select the extracted folder.
3. Open Multichat Pro from your browser toolbar. Sign in to your services in that browser profile, pick the Muse conversation, and paste the full URL for your Dot.
4. Click **Bind** once to save the pair, then try **Dry run**. Later opens reconnect on their own.

Multichat Pro is distributed as an unpacked extension through GitHub Releases. It is not affiliated with Meta, Anthropic, OpenAI, Google, or DeepSeek, and it is not listed in the Chrome Web Store. For updates, replace the files in the same unpacked folder and reload the existing extension so your browser keeps its saved settings.

## Privacy and permissions

Chat destinations stay in this browser profile. Multichat Pro has no separate backend, and your prompts go only to the services in your open panels when you click **Send all**. The extension needs access to the chat sites it drives so it can find their composers, display conversations, and copy panel content. **Live panels** adjusts framing headers only for the selected pages inside its own workspace; turn it off to use regular browser tabs instead.

## Contributing

If a chat will not bind, tell us your browser version, Multichat Pro version, whether **Live panels** is on, and what the status line says. **Do not post private chat URLs or screenshots that show conversation contents or account details.**

Run the binding regression tests with `node tests/auto-bind.test.mjs`. See [LICENSE](LICENSE) for licensing and the included Panelize attribution.
