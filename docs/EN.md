# SoulDock

A native macOS companion for a model of your choice. Each model family has one card with a version selector. Conversation history, pinned notes and preferences are stored per exact model ID. Use a gateway, connect directly to a provider, or run a local server. The interface is currently in Simplified Chinese.


## Build and launch

Use macOS 14+, Swift 5.10+ from Apple Command Line Tools or Xcode, Node.js 20+ and npm. Tested on Apple silicon.

```sh
git clone https://github.com/chengfei867/SoulDock.git
cd SoulDock
npm ci --ignore-scripts
npm run build
open dist/SoulDock.app
```

Enter a provider's API base URL and your key. A local Ollama service typically uses `http://127.0.0.1:11434/v1` with no key. Remote endpoints require HTTPS. Leave model ID blank to query the catalog or enter the exact model ID to skip discovery. Use `⌘K` to switch, `⌘N` for a new conversation and `⌘D` for the floating companion. Use `⌘Q` to quit.

The default route supports Chat Completions and selects Messages for Claude-style IDs. Native Anthropic and Google hosts use their native routes. You can choose Chat Completions, Responses, Anthropic Messages or Gemini explicitly per connection or per model. Check the capabilities and pricing of your provider. Model IDs do not guarantee vision support.

For a text-only companion, select a vision helper from the same service under the avatar's pencil icon. This optional setting adds one call per image. The helper sees only the image and a fixed instruction. Your companion gets the resulting text description and keeps the conversation context.

## Calls and portraits

Open the voice, video or screen-sharing page with the buttons at the top. The camera and a window or display can run at the same time. The preview stays local. A spoken turn, typed question or explicit “look now” request sends one still image. When both sources are on, the image shows screen on the left and camera on the right. You can stop either source independently. The microphone is optional. Hiding or minimizing the app turns off media capture. Re-enable devices to resume.

The voice panel offers a local input meter test, permission links, voice preview, timing and intonation. Install optional offline recognition on Apple silicon with `bash scripts/install-voice.sh`. Use `python3 scripts/install-voices.py` for the optional local synthesis pack, including two community reference voices for personal, noncommercial use. See the [voice credits](VOICES.md). Restart SoulDock after installation.

Use the palette button at the upper left for the community portrait pack. Review the [credits and usage terms](PORTRAITS.md) before downloading. Neither fan artwork nor voice samples are bundled with the code. The app displays a model name when a portrait is unavailable. Community stills stay unchanged during calls. Voice meters, status rings and click reactions provide feedback. You can import your own PNG, JPEG or Banana Live2D `rig.json` plus local textures. Cubism `.moc3` files are not supported.

## Data and licensing

The application stores the active endpoint and catalog locally. API keys stay in memory unless you opt in to Keychain storage. Chats, notes and custom artwork are encrypted using a local key in Keychain. Recent conversation text and pinned notes go to the active model when sending a message. Attachments are not persisted in chat history.

See the [Chinese development guide](DEVELOPMENT.md) for the offline, simulated and opt-in live test suites. The application is distributed under [AGPL-3.0-only](../LICENSE). See [third-party notices](../THIRD_PARTY_NOTICES.md). No API subscriptions or model weights are included.
