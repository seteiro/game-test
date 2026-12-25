# GPT-6.3 Astra (xhigh)

| 编号 | 项目 | 技术栈 | 说明 |
| :--- | :--- | :--- | :--- |
| 01 | [01-asm-rollercoaster-tycoon](./01-asm-rollercoaster-tycoon/) | 100% 纯 macOS ARM64 汇编（22 个 `.s` / 6,047 行） | 致敬 1999 Chris Sawyer《过山车大亨》的 2.5D 等距像素游乐园，零 C 代码、零第三方库、零外部素材，编译后仅 `146 KB`（[60fps 实机视频](./01-asm-rollercoaster-tycoon/demo/cedar_bay_rct_arm64_60fps.mp4)） |
| 02 | [02-asm-whalelight-park](./02-asm-whalelight-park/) | 100% 纯 macOS ARM64 汇编（18 个 `.s` / 5,066 行） | 附录续作 · 让 Astra 自由构思并用纯 ARM64 汇编从零建模“自己心中最好玩的游乐园”《鲸落星港 · WHALELIGHT》：内置 21 秒黄铜机械鲸实时施工演出、五大设施、昼夜亮灯与飞鲸烟花秀；纯机器码 `__text` 仅 `40.1 KB`，内嵌原创配乐 MDCT 频谱表后总计 `1.80 MB`（[46 秒 60fps 实机视频](./02-asm-whalelight-park/demo/astra_dream_park_60fps.mp4) · [园长设计宣言](./02-asm-whalelight-park/DESIGN.md)） |

## 实机预览 · 01 Cedar Bay

| 全景（松林快车） | 90° 视角旋转 |
| :---: | :---: |
| ![Park](./01-asm-rollercoaster-tycoon/frames/01-park.png) | ![Rotation](./01-asm-rollercoaster-tycoon/frames/06-rotation.png) |

| 进站售票与放飞气球 | 断轨脱轨爆炸 |
| :---: | :---: |
| ![Station](./01-asm-rollercoaster-tycoon/frames/05-station.png) | ![Crash](./01-asm-rollercoaster-tycoon/frames/03-crash.png) |

## 实机预览 · 02 鲸落星港 WHALELIGHT（附录）

| 黄铜机械鲸实时施工 | 开园全景（224 名游客 & 五大设施） |
| :---: | :---: |
| ![Build](./02-asm-whalelight-park/frames/03.png) | ![Open](./02-asm-whalelight-park/frames/07.png) |

| 黄昏亮灯 | 夜场飞鲸与烟花收尾 |
| :---: | :---: |
| ![Dusk](./02-asm-whalelight-park/frames/11.png) | ![Night](./02-asm-whalelight-park/frames/13.png) |
