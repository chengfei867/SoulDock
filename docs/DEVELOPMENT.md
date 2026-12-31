# 开发与测试

## 工程结构

| 路径 | 作用 |
| --- | --- |
| `Sources/SoulCore/Endpoint.swift` | 根地址、鉴权、模型协议路由、历史与图片请求 |
| `Sources/SoulCore/Transport.swift` | 原生 URLSession、SSE 和普通 JSON、正文过滤、取消 |
| `Sources/SoulCore/Library.swift` | 本机连接配置、钥匙串、按模型加密的会话与素材 |
| `Sources/SoulDock/Desktop.swift` | AppKit 主窗口、托盘、置顶桌宠和本地 WebKit 页面 |
| `Sources/SoulDock/Bridge.swift` | 原生与网页之间的消息、服务连接和请求生命周期 |
| `Sources/SoulDock/Voice.swift` | 系统听写、语音合成、录音、停顿检测及可选 MLX 进程 |
| `Sources/SoulDock/Pictures.swift`、`VisualSource.swift` | 图片缩放、导入角色、相机与选择单个窗口 |
| `web/cast.js`、`families.js`、`community.js` | 模型 ID 分组、版本选择、社区原画 |
| `web/actors.js`、`calls.js` | 导入的本地绑定、视线、口型及通话画面管理 |
| `web/app.js`、`panels.js`、`ui.js` | 对话、输入与窗口状态、偏好、模型列表 |
| `Sources/SoulDock/Microphone.swift` | 按输入设备原始格式采样、音量检测、转换到 16 kHz PCM |
| `Sources/SoulDock/LocalSpeech.swift`、`resources/synthesize.py` | 隔离的离线合成进程、分句播放、取消和音量反馈 |
| `web/voicing.js`、`web/live.css` | 角色声线、通话设置及设备自检 |
| `resources/transcribe.py` | 可选的本机 Whisper 转写，通过标准输入接收 WAV |

页面只加载应用资源，浏览器层没有联网权限。所有模型请求都经过 Swift。请保持 API 密钥处理与网页内容分开，禁止将密钥、用户消息与模型回复写进日志。添加诊断信息时优先记录状态码、耗时和数据大小。

### 增加模型

1. 在 `web/cast.js` 添加家族匹配、名字、调色板和人物设定，保留未知 ID 的默认分支。匹配只控制外观。始终将服务原始 ID 发回模型服务。
2. 如果是新协议，修改 `Dialect`、`Endpoint.completion` 和 `Responses.fragment`，加入普通 JSON 以及 SSE 的样例。协议无法判断时，优先让使用者在偏好中选择，避免隐式重试或改用另一家。
3. 在 `Tests/cast.test.mjs` 与 `Tests/SoulCoreTests` 补充检查。请勿提交未经许可的素材。

### 本地验证

使用 `npm ci --ignore-scripts` 安装固定依赖。以下测试默认不连接付费模型，不会打开麦克风和摄像头。

```bash
npm test
npm run test:mac
npx playwright install chromium
npm run test:ui
npm run build
```

已有 Chrome 可跳过 Playwright 浏览器安装，改用 `PLAYWRIGHT_CHANNEL=chrome npm run test:ui`。浏览器测试用独立模拟桥检查控件、失败重试、停止、导入 WebGL 角色和窗口尺寸。截图写至 `artifacts/`。`swift run CoreChecks --keychain` 额外验证创建、读取并删除一个随机的临时钥匙串测试项。

`npm run test:mac` 仅在本机回环地址启动一个短时模拟服务，单独编译带 `SOULDOCK_TEST` 的测试应用，通过真实 WebKit 页面和原生桥操作控件、读取模型列表、逐个验证角色及对话，用临时目录检查加密和记录隔离。需要已登录的 macOS 图形会话。测试应用与发布应用使用不同 Bundle ID，测试脚本不会打进正式应用。

如要验证可选的非商用社区立绘安装和检查，还可指定 `SOULDOCK_TEST_PORTRAITS` 为固定版本的 ZIP 绝对路径或 `online`（会联网）。此测试在隔离目录校验图像、核对龙娘与大肥鱼，结束后清理测试副本。若启用了截图，请勿将含第三方素材的测试输出作为源代码的一部分提交。

### 本地媒体回归

在图形会话中设置 `SOULDOCK_TEST_WINDOW=1` 可让测试构建用 ScreenCaptureKit 捕获自身创建的红绿测试窗口，检查新帧、颜色变化和关闭后拒绝读取。仅使用本进程窗口，不枚举或捕获其他应用。需 macOS 14.4 或更新版本。

设置 `SOULDOCK_TEST_WAV`、`SOULDOCK_TEST_IMAGE` 和 `SOULDOCK_TEST_CAMERA` 后，同一测试会将合成的双声道 WAV 送进生产版格式转换器与本地 MLX Whisper，使用测试图模拟共享与相机，并在静音状态运行语音合成和播放器。可选图片测试使用白底红圆（屏幕）与白底蓝方块（相机）。不主动启用物理麦克风或摄像头。

### 自选的真实端到端测试

真实模式会向你提供的服务发出请求并消耗额度。使用能够列出模型的测试账号。无需在命令行、配置文件或环境变量中填写密钥，脚本会隐藏输入。默认验证一个模型的聊天和记忆，获取清单后也会检查每个模型的画面。若模型没有视觉能力，不要设置图片参数。

```bash
SOULDOCK_TEST_BASE=https://gateway.example/v1 npm run test:mac -- --live
```

| 可选环境变量 | 用法 |
| --- | --- |
| `SOULDOCK_TEST_ALL=1` | 额外向每个列出的模型发送一道短算术题。全量测试适用于纯聊天模型目录 |
| `SOULDOCK_TEST_MODEL` | 指定单个精确的 ID，跳过模型列表 |
| `SOULDOCK_TEST_REPORT` | 存在且可写的本机目录，保存窗口截图。可能含模型 ID 和回复，请勿直接公开 |
| `SOULDOCK_TEST_IMAGE` | 自制纯色红圆测试图的绝对路径。验证预览和视觉问答 |
| `SOULDOCK_TEST_WAV` | 一段含「天气」的中文语音。要求 PCM WAV，可用 48 kHz 双声道验证转换。验证本地 MLX、对话、静音合成和下一轮聆听 |
| `SOULDOCK_TEST_VOICE` | 包含 `env` 和 `model` 的本地语音目录，默认使用脚本的安装位置 |

使用你自制的媒体，勿使用工作区截图、真实人物影像或敏感录音。测试图片仅在指定时发送。录音会在本机转写，文本会发送给模型。硬件和系统授权仍需在自己的设备上检查。

要单独验证看图助手，请指定 `SOULDOCK_TEST_IMAGE`、`SOULDOCK_TEST_GUIDE`（助手的完整模型 ID）和 `SOULDOCK_TEST_TARGETS`（用 `|` 分隔的伙伴 ID）。测试会跳过普通对话，逐个从界面选择伙伴、设置助手、粘贴测试图并检查答案。每个目标会产生两次模型请求。回环模拟服务还会检查助手没有收到用户问题或对话历史、主模型没有收到原图。

### 逐模型检查兼容性

单独检查 Swift 网络层时，先执行 `swift build --product CoreChecks`。可按需执行以下一组命令。第一条测试短文本，第二条把本机自制的白底红圆 JPEG 发给清单内每个模型，逐项核对颜色和形状。每个测试会按模型数量消耗额度。将 `--all` 改成单个模型 ID 即可限定范围。测试脚本只输出模型 ID、协议、结果和耗时，不打印密钥或回复正文。

```bash
export SOULDOCK_TEST_BASE=https://gateway.example/v1
read -rs TEST_KEY
printf '%s\n' "$TEST_KEY" | .build/debug/CoreChecks --live --all
printf '%s\n' "$TEST_KEY" | .build/debug/CoreChecks --live --vision red-circle.jpg --all
unset TEST_KEY
```

### 发布

`npm run build` 生成 `dist/SoulDock.app`。脚本在本机构建时使用 ad hoc 签名，供开发者本机验证。用户安装版若需公证，维护者需另行使用自己的 Developer ID 和 Apple 公证流程。分发时保留许可证、第三方声明和对应版本的可构建源码。

```bash
codesign --verify --strict --verbose=2 dist/SoulDock.app
ditto -c -k --sequesterRsrc --keepParent dist/SoulDock.app dist/SoulDock-macOS.zip
```

推荐提交前运行 `xcrun swift-format format -i --recursive Sources Tests Package.swift` 和 `npx prettier --write web scripts/*.mjs Tests/*.mjs Tests/native.js`。请只提交示范数据，勿将个人模型清单或真实接口信息粘贴到补丁中。
