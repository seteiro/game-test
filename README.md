# seteiro's game test

个人 AI 游戏实测原始工程归档。

本仓库收录各模型在最高推理档位下独立生成的游戏源码与实机截图，欢迎直接克隆到本地编译试玩。

## 模型目录

| 模型 | 收录项目 | 说明 |
| :--- | :--- | :--- |
| [gpt-6.3-astra](./gpt-6.3-astra/) | [01-asm-rollercoaster-tycoon](./gpt-6.3-astra/01-asm-rollercoaster-tycoon/) | 100% 纯 macOS ARM64 汇编《Cedar Bay · 迷你过山车大亨》（22 个 `.s` 文件、6,047 行、0 行 C 代码、编译后 `146 KB`） |
| [gpt-6.3-astra](./gpt-6.3-astra/) | [02-asm-whalelight-park](./gpt-6.3-astra/02-asm-whalelight-park/) | 附录续作 · AI 自主构思并纯 ARM64 汇编建模的梦想游乐园《鲸落星港 · WHALELIGHT》（18 个 `.s` 文件、5,066 行、纯代码段 `__text` 仅 `40.1 KB`，含 46 秒原创音乐 MDCT 频谱表后总计 `1.80 MB`） |
| [step-5](./step-5/) | [01-peel-the-potato](./step-5/01-peel-the-potato/) | 零依赖纯 WebGL2 + WebAudio 解压 3D 网页小玩具《剥烤土豆 · Peel the Potato》（Step 5 MAX 最高推理档位生成，13 个原生 ES Module 共 13,275 行、打包仅 `653.5 KB` · [在线试玩 (StepPage)](https://swift-cedar-0a1c.page.stepcloud.ai) · [GitHub Pages](https://seteiro.github.io/game-test/step-5/01-peel-the-potato/site/) · 致敬 [@okjimin](https://okjimin.pages.dev/)） |

## License

[MIT + NO CLAUDE License (MITNC-1.0)](./LICENSE)
