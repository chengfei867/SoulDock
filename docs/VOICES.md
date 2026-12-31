# 本地社区声线

可选扩展，安装前请查看以下来源。未安装时使用系统语音。安装完成后重新打开 SoulDock，进入「偏好设置 → 语音」试听和选择声线。每个模型可分别设置语速、音高与语气。个人语音扩展不包含在应用程序或源码包里。

```bash
python3 scripts/install-voices.py
```

需要 Apple Silicon、macOS 14+、Python 3 和 uv。安装器在 `~/Library/Application Support/SoulDock/Speech` 建立独立 Python 3.12 环境。通过 HTTPS 下载约 300 MiB 的推理数据和参考语音，核验 SHA-256 后只提取模型、词典和授权文件。不会从角色仓库加载或执行程序。为避免丢失设置，移除扩展前请切换到系统声线。

## 署名和用途

- **白龙和大肥鱼**使用 [DeepSeek Whale Pet contributors](https://github.com/Yolanda101/deepseek-whale-pet/tree/companion-v1.3) 发布的原创成年角色合成参考声。参阅[上游声明](https://github.com/Yolanda101/deepseek-whale-pet/blob/companion-v1.3/NOTICE.md)、[白龙语音来源](https://github.com/Yolanda101/deepseek-whale-pet/blob/companion-v1.3/assets/dragon/Voice/语音来源.md)、[大肥鱼语音来源](https://github.com/Yolanda101/deepseek-whale-pet/blob/companion-v1.3/assets/voice/production/配音来源.md)。上游用 Qwen3-TTS VoiceDesign / Base 合成，未使用真人声纹。原角色「溟月」来自上善无形，女仆造型由 ZipZipPipe 设计。
- 本扩展在本机组合白龙的 greeting、cheer 和 playful 台词。大肥鱼使用 production/reference.wav。用 ZipVoice 生成用户当前回复，并按用户的设置调整速度、音调、停顿。参考音与相应衍生示例请遵循 [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/)，保留署名和改动说明、仅限非商业使用、以相同方式共享。它们不属于 SoulDock 的 AGPL 代码许可范围。
- 其他伙伴可以使用 [Kokoro 82M v1.1 中文](https://huggingface.co/hexgrad/Kokoro-82M-v1.1-zh) 的普通合成声线，Apache-2.0。声线昵称和角色分配是 SoulDock 的选择。社区扩展没有绑定任何模型厂商的官方语音。
- 推理组件来自 [sherpa-onnx](https://github.com/k2-fsa/sherpa-onnx)、[ZipVoice](https://github.com/k2-fsa/ZipVoice)、[Vocos](https://github.com/gemelo-ai/vocos)。固定资源见 [tts-models](https://github.com/k2-fsa/sherpa-onnx/releases/tag/tts-models) 及 [vocoder-models](https://github.com/k2-fsa/sherpa-onnx/releases/tag/vocoder-models)。
- 语音合成在设备本地运行。输入给合成器的文字经标准输入传递，合成音频只保存在内存中。没有向第三方语音服务传送聊天内容。无法合成时界面会给出可操作的提示，可以改用系统声音。
