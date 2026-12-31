<p align="center">
  <img src="resources/mark.svg" width="94" alt="SoulDock">
</p>
<h1 align="center">SoulDock · 灵坞</h1>
<p align="center"><strong>每个模型，都有一位住在 Mac 上的伙伴。</strong><br>
An open-source macOS companion with a different face, voice and memory for each model.</p>
<p align="center"><a href="#快速开始">快速开始</a> · <a href="#接入模型">模型接入</a> · <a href="#语音与画面">语音与画面</a> · <a href="docs/DEVELOPMENT.md">开发与测试</a> · <a href="docs/EN.md">English</a></p>

![八个模型家族的原创角色预览](docs/companions.png)

SoulDock 用 Swift、AppKit 和本地 WebKit 实现。连接 OneAPI 等网关后，应用会读取实际可用的模型。切换模型时，立绘、对话、长期记忆和偏好也会一起切换。可以只用本地服务，也可以带上自己的 API 密钥，无需 ChatGPT 订阅。

- **认得你的模型。** GPT 对应银发龙娘，DeepSeek 对应大肥鱼，Claude 对应抱书的大小姐，GLM 对应阔耳狐。按完整模型 ID 区分版本。未知 ID 也有稳定的配色与星纹。
- **陪在桌面上。** 内置动态版会眨眼、呼吸、跟随鼠标和配合朗读做口型。可拆成独立置顶桌宠，拖动改变位置，点击回到聊天。
- **按你的方式聊天。** 支持流式回答、Markdown、复制、停止生成、多段对话、语音输入、连续语音对话、发图和视觉通话。
- **决定她记住什么。** 直接添加长期记忆，或在消息下点击书签。每次发送会带上当前模型的相关对话上下文和你固定的记忆。

## 选择形象

SoulDock 默认带有可离线使用的原创动态立绘。偏爱社区《AI 娘化》系列的用户，可点击窗口左上角调色盘，查看来源后选择「下载个人立绘」。下载仅向 GitHub 请求一次固定版本的图集，校验图片后在本机使用，模型密钥不会随请求发送。社区立绘为静态图，按模型家族切换，版本间通过星纹与标签区分。再次点调色盘可以切回动态版。

社区版仅限个人非商业使用，原画、署名、许可与代码分开管理。来源包括 ZipZipPipe、上善无形、lmy414 和 Wulx2050。见[12 位角色的来源和使用范围](docs/PORTRAITS.md)。本仓库及公开安装包不包含这些第三方图片。

## 快速开始

从源码构建需要 macOS 14 或更新版本、Apple Command Line Tools 或 Xcode（Swift 5.10+）、Node.js 20+ 和 npm。已在 Apple Silicon Mac 上验证。运行编译后的应用不需要 Node.js、Python、Docker 或独立显卡。

```bash
git clone https://github.com/chengfei867/SoulDock.git
cd SoulDock
npm ci --ignore-scripts
npm run build
open dist/SoulDock.app
```

首次启动可以先点「预览伙伴」。填入根地址与密钥，保留自动协议，点「连接并获取模型」。如果服务不提供模型清单，手动填入一个模型 ID 即可。手动模式在第一次发消息时验证连通性。

![首次连接界面](docs/start.jpg)

构建脚本默认使用本机临时签名。项目没有随附开发者证书。从自己检出的源码本机构建即可使用。应用可以移入「应用程序」。关闭主窗口后可从菜单栏的星星图标重新打开。彻底退出用 `⌘Q`。

## 接入模型

| 服务 | API 根地址示例 | 协议 |
| --- | --- | --- |
| OneAPI、New API 等网关 | `https://gateway.example/v1` | 先选自动识别 |
| Ollama | `http://127.0.0.1:11434/v1` | Chat Completions，本地免认证时留空密钥 |
| LM Studio | `http://127.0.0.1:1234/v1` | Chat Completions |
| OpenAI | `https://api.openai.com/v1` | Chat Completions 或 Responses |
| Anthropic | `https://api.anthropic.com/v1` | Anthropic Messages |
| Gemini | `https://generativelanguage.googleapis.com/v1beta` | Gemini |

远程服务需使用 HTTPS。只对本机回环地址允许 HTTP。填写根地址，别把密钥放在地址中。模型 ID 可能带空格、版本、命名空间，按网关提供的原文使用。

自动模式在 Google、Anthropic 官方域名使用原生协议。在兼容网关，Claude、Opus、Sonnet、Haiku 等名称默认走 `/messages`，其他名称走 `/chat/completions`。若网关只接受一种协议，可直接指定，或在「形象与个性」为单一模型覆盖。应用不会因为请求失败自行更换模型、服务商或再次扣费。图像支持、配额和计费以实际服务为准。

### 让纯文字模型看图

默认把图片直接发给当前模型。如果网关提示该模型不支持图片，点角色名旁的铅笔，在「形象与个性 → 看图助手」选同一服务里的一个视觉模型。开启后，每张图片增加一次请求。助手只收到当前图片和固定描述指令。当前伙伴收到文字描述，保留原来的性格和上下文。图片附件、摄像头和共享窗口都沿用这一选择。可随时改回「当前模型直接看图」。

## 语音与画面

| 操作 | 效果 |
| --- | --- |
| 麦克风 | 单次听写，先填入草稿，检查后再发送 |
| 电话 | 仅语音或带画面。一次说完后自动转写、发给模型、朗读回答，再接着听 |
| 图片、区域截图、拍照、粘贴图片 | 先预览，点击发送才会上传 |
| 共享窗口或摄像头 | 选择来源并检查本机预览。确认通话后，每轮发言结束时发送一帧，静默时不请求模型 |
| 挂断或收起主窗口 | 停止通话采集。通话之外可在托盘继续显示桌宠 |

未安装本地识别包时使用 macOS 听写和系统声线。听写优先使用设备端识别，部分语言或设备可能使用 Apple 在线服务。可选用 Apple Silicon 上的 MLX Whisper 本地转写，需要 `uv` 或 Python 3.12，预留约 2 GB 空间。

```bash
bash scripts/install-voice.sh
```

重新打开应用后，新伙伴会优先使用 MLX Whisper。已有伙伴可在「偏好设置 → 语音」选择。脚本在应用支持目录中创建隔离环境，从 Hugging Face 或 ModelScope 下载并核验 Whisper Base。语音文件在本机转写后清除。语音交互采用分轮方式，对话音频不会作为音频流传给语言模型。语音和画面都由你主动开启。

## 自定义伙伴

点角色名旁的铅笔，可以更换内置形象、称呼和性格，也可以导入自己的 PNG、JPEG 或 [Banana Live2D Player](https://github.com/banana-live2d/banana-live2d-player) 支持的 `rig.json`。导入时保持本地贴图与绑定文件的相对目录结构。只读取同目录及其子目录中的 PNG、JPEG、WebP 图层。

内置角色是项目原创的分层 SVG。外部绑定由 WebGL 2 播放。当前不包含 Cubism SDK，无法直接打开 `.moc3` 或 `.model3.json`。请只导入你有权使用的素材。

## 隐私与存储

- 密钥默认仅在进程内使用。勾选保存时写入当前 Mac 的系统钥匙串。修改根地址时需重新输入。点「断开并移除密钥」可以移除保存的凭据。
- 连接地址、模型列表和当前模型 ID 保存在 `~/Library/Application Support/SoulDock/connection.json`。每个服务地址与模型的组合单独保存对话、偏好、记忆和自定义素材，用 AES-GCM 加密，存储密钥在钥匙串。
- 最近的文字上下文和手动固定的记忆随问题发送给你选择的服务。聊天附件只在当前请求使用，重开对话不会重放图片。模型对图片的文字回复可留在对话中。
- 删除一段对话不会删除固定记忆。可在记忆面板单独删除。断开服务保留加密文件。请勿把 API 密钥、内部地址、聊天记录或私人素材发到公开 Issue。

## 常用操作

| 快捷键 | 操作 |
| --- | --- |
| `⌘K` | 搜索和切换伙伴 |
| `⌘N` | 新对话 |
| `⌘,` | 偏好设置 |
| `⌘D` | 显示或隐藏桌宠 |
| `Enter` / `Shift Enter` | 发送 / 换行 |
| `Esc` | 关闭弹窗、停止生成或挂断 |

## 贡献与许可

欢迎补充新的模型适配、原创角色和测试用例。请先阅读[开发指南](docs/DEVELOPMENT.md)。本项目以 [AGPL-3.0-only](LICENSE) 发布，第三方依赖见[授权声明](THIRD_PARTY_NOTICES.md)。

创意启发来自 [DragonBot](https://github.com/Silverdragon003/dragonbot)。项目独立实现，未复制其源码或角色素材。感谢 [AI Girls 美国模型组](https://github.com/Sonata1015/aigirls-live2d-usmodels) 与 [中国模型组](https://github.com/Sonata1015/aigirls-live2d-cnmodels) 展示的模型拟人化方向。上游角色受各自授权约束，不随本仓库分发。产品和模型名称归各自权利人所有，SoulDock 与各服务商无隶属关系。
