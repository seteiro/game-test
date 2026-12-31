# 剥烤土豆 · Peel the Potato

> **在线试玩 / Live Demo**：<https://swift-cedar-0a1c.page.stepcloud.ai>（StepPage） · <https://seteiro.github.io/game-test/step-5/01-peel-the-potato/site/>（GitHub Pages）  
> **模型档位**：`Step 5`（**MAX 最高推理档位**，纯手工级原生 WebGL2 / GLSL ES 3.00 / WebAudio 零依赖实现）  
> **致敬原作 / Inspired by**：韩国独立创作者 **OkJimin ([@okjimin](https://okjimin.pages.dev/))** 的触感网页小玩具 [**군고구마 까기 · Peel the Goguma**](https://peel-the-goguma.pages.dev/)（[更多作品](https://okjimin.pages.dev/)）

一颗热腾腾的烤土豆，一张暖烘烘的牛皮纸。抓住裂开的皮一拨到底、甩飞卷曲碎皮、旋转翻面、再叠上黄油/拉丝芝士/酸奶油/培根碎/鱼子酱等 8 款 3D 配料——最后生成一张 1200×630 炫耀卡！

## 实机截图

| 初始开裂与午后窗光 | 逐片撕皮与花瓣卷曲物理 |
| :---: | :---: |
| ![Initial](./screenshots/01_initial.png) | ![Mid Peel](./screenshots/02_mid_peel.png) |

| 8 款 3D 配料分区摆盘 | 1200×630 炫耀分享卡 |
| :---: | :---: |
| ![Toppings](./screenshots/03_toppings.png) | ![Brag Card](./screenshots/04_brag_card.png) |

## 核心特性

- **零依赖纯原生 WebGL2 + GLSL ES 3.00**：13 个原生 ES Module 共 13,275 行代码，无 Three.js、无 React、无 npm、无外部 CDN，纯静态成品包 `site/` 仅 **`653.5 KB`**（19 个文件）。
- **拟真烤薯着色与实时剥皮物理**：
  - 64×48 有机土豆网格 + `256×192` R8 双层去皮遮罩 + C2 Quintic 3D 解析法线凹凸（零马赛克/零条纹）+ ACES Filmic 暖色调；
  - 18×7 花瓣卷曲撕皮网格 + 着色器锯齿撕边 `discard`，单帧合并防粘手，支持连续一拨到底自动续接，且碎皮尺寸严格按实际剥离面积等比缩放；
  - 4 种品种（黄心烤薯 / 红皮粉薯 / 紫皮紫薯 / 炭烤焦薯）+ 6 种确定性稀有标本（含黑松露 / SSR 金土豆）与 `S+ ~ B` 厨师评级。
- **零音频文件纯程序化 WebAudio ASMR**：多频段干脆撕皮纤维爆裂声、双段牛皮纸落地弹跳声、8 种配料专属音效。
- **完整交互与分享体验**：中/英/日/韩 4 语即时切换、桌面与 390px 竖屏移动端全适配、滚轮/双指缩放、最多 24 颗 `localStorage` 收藏架与 1200×630 炫耀卡。

## 玩法操作

| 操作 | 说明 |
| :--- | :--- |
| **剥皮** | 按住土豆皮或裂口边缘拖动，支持一拨到底连续撕皮 |
| **甩皮** | 拖离轮廓或松手瞬间甩动，卷曲烤皮自然飞落牛皮纸 |
| **旋转** | 拖动空白牛皮纸或已剥果肉旋转土豆（也支持键盘方向键） |
| **缩放** | 鼠标滚轮、双指捏合，或点击底部 `−` / `+` |
| **快剥** | 点击「快剥」按钮（或按快捷键）快速剥除烤皮 |
| **配料** | 剥到 100% 后自动解锁黄油、拉丝芝士、酸奶油、培根等 8 种 3D 配料 |
| **收藏 / 炫耀** | 自动收录至收藏架，点击「炫耀」导出 1200×630 分享图 |

## 本地构建与预览

仅需 Python 3（无需 Node/npm）：

```sh
python3 tools/build_site.py
python3 tools/verify_project.py --site-dir site
python3 -m http.server 8765 -d site
```

打开 <http://localhost:8765> 即可试玩。

## 一键部署

### Step Code Desktop `Sites`

1. 在 **Step Code Desktop** 打开本项目（或直接指向 `site/` 目录）。
2. 如修改过源码，先执行 `python3 tools/build_site.py` 同步 `site/`。
3. 在 Step Code Desktop 打开 `Sites` 面板，选择 `site/` 一键发布上线。

### Cloudflare Pages / GitHub Pages

- **Cloudflare Pages**：直接上传 `site/` 目录，或绑定 Git 仓库将输出目录设为 `site`。
- **GitHub Pages**：整站使用相对路径（`./src/...`、`./assets/...`），任意子路径下零配置直接可玩。

## 致谢 / Attribution

本项目为 AI 编码能力实测致敬习作，灵感与交互玩法致敬韩国独立创作者 **OkJimin (`@okjimin`)** 的原版作品 [군고구마 까기 (Peel the Goguma)](https://peel-the-goguma.pages.dev/)（作品主页：<https://okjimin.pages.dev/>）。全部 3D 几何、GLSL 着色器、物理引擎、程序化 ASMR 音效与 UI 代码均由 Step 5 (MAX) 从零独立编写。
