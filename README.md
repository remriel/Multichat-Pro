# Multichat Pro

**One prompt. Every AI you use. Side by side.**

Multichat Pro is a browser workspace for working with several AI chats at once. It opens with Muse and Dot, the pair you use every day. Every panel after that is your choice: ChatGPT, Claude (claude.ai), Gemini, DeepSeek, a news page, or a custom provider you add yourself by URL.

[**Download Multichat Pro**](https://github.com/remriel/Multichat-Pro/releases/latest) · [Report an issue](https://github.com/remriel/Multichat-Pro/issues)

![Four panels side by side: Muse, Dot, ChatGPT, and Gemini, each with its status in the header](docs/images/workspace-1331.png)

## What it does

- **Start with Muse and Dot.** Those two panels open by default. Everything else is opt-in, and you can change any of it.
- **Panels connect themselves.** Open the workspace and each open panel finds its conversation and binds on its own. No setup ritual, no URL to paste first. If a panel ever loses its connection, it reconnects itself. The word **Bound** at the right end of each panel header tells you it is ready.
- **Send once, read everywhere.** Type in the one composer at the bottom and press **Send all**, or hit **Ctrl+Enter**. Your prompt goes to every open panel at the same time.
- **Customize every panel.** Each panel name is a color-coded dropdown. Pick a different provider and it opens right there. The top bar has one-click shortcuts, and the grid button offers panel layouts: one to four in a row, or a two-by-two grid.
- **Add your own provider.** The **+ Custom** button takes a name, a URL, and a color. Your provider joins every dropdown and opens view-only in the fourth panel.
- **Copy a whole panel.** The copy button takes all the text and images in a panel, ready to paste into another agent or a document.
- **Close what you do not need.** Every panel has a close button in its header. Closed panels stay out of sends, and the rest grow to fill the space.

![Panel headers up close: provider dropdowns, buttons, and the Bound status at the right end](docs/images/headers-1331.png)

## Providers

| Provider | Opens as | Notes |
| --- | --- | --- |
| Muse | Default panel | muse.ai conversations |
| Dot | Default panel | Found on its own; paste the exact Dot URL only if you want a specific one |
| ChatGPT | Extra panel | chatgpt.com conversations |
| Claude | Extra panel | claude.ai conversations |
| Gemini | Extra panel | gemini.google.com conversations |
| DeepSeek | Extra panel | chat.deepseek.com conversations |
| News | Extra panel | View-only, any news URL |
| Custom | Your addition | View-only, any URL, your name and color |

## Get started

1. Download the ZIP from [the latest release](https://github.com/remriel/Multichat-Pro/releases/latest) and extract it.
2. Open `chrome://extensions` in Chrome or `edge://extensions` in Edge. Turn on **Developer mode**, click **Load unpacked**, and select the extracted folder.
3. Open Multichat Pro from your browser toolbar and sign in to your services in that browser profile.
4. That is all. The panels connect themselves, and the header of each one says **Bound** when it is ready. Type at the bottom and send.

Multichat Pro is distributed as an unpacked extension through GitHub Releases. It is not affiliated with Meta, Anthropic, OpenAI, Google, or DeepSeek, and it is not listed in the Chrome Web Store. For updates, replace the files in the same unpacked folder and reopen the workspace; it refreshes itself, and your browser keeps its saved settings.

## Privacy and permissions

Chat destinations stay in this browser profile. Multichat Pro has no separate backend, and your prompts go only to the services in your open panels when you send. The extension needs access to the chat sites it drives so it can find their composers, display conversations, and copy panel content. Panels are always live: the workspace embeds each chat itself.

## Contributing

If a chat will not bind, tell us your browser version, your Multichat Pro version, and the status word in that panel's header. **Do not post private chat URLs or screenshots that show conversation contents or account details.**

Run the binding regression tests with `node tests/auto-bind.test.mjs`. See [LICENSE](LICENSE) for licensing and the included Panelize attribution.
