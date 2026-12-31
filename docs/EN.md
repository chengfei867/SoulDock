# SoulDock

A native macOS companion for a model of your choice. Each exact model ID has its own animated character, conversation history, pinned notes and preferences. Use a gateway, connect directly to a provider, or run a local server. The interface is currently in Simplified Chinese.

![Original SoulDock companions](companions.png)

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

Voice calls use turn-based transcription, model inference and local speech synthesis. Apple speech services can use online recognition when on-device recognition is unavailable. Install optional local MLX Whisper on Apple silicon with `bash scripts/install-voice.sh`, then choose it in voice preferences. Voice mode defaults to audio only. When you opt into a camera or a single window, one still image is sent along with each spoken turn. Ordinary attachments are previewed before sending.

The app ships with original layered vector puppets. For optional personal, non-commercial stills from the community, use the palette button in the upper left and review [the sources and terms](PORTRAITS.md). The fixed set of 12 images is downloaded from GitHub only on request, verified locally and stored separately. Versions in a family share a portrait with different constellation marks. You can import your own PNG, JPEG or Banana Live2D `rig.json` plus local textures. Cubism `.moc3` files are not supported. Artwork from other projects is not bundled.

## Data and licensing

The application stores the active endpoint and catalog locally. API keys stay in memory unless you opt in to Keychain storage. Chats, notes and custom artwork are encrypted using a local key in Keychain. Recent conversation text and pinned notes go to the active model when sending a message. Attachments are not persisted in chat history.

See the [Chinese development guide](DEVELOPMENT.md) for the offline, simulated and opt-in live test suites. The application is distributed under [AGPL-3.0-only](../LICENSE). See [third-party notices](../THIRD_PARTY_NOTICES.md). No API subscriptions or model weights are included.
