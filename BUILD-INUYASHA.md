# 犬夜叉 KuroCat 立绘角色 · 构建指南（路径 B）

这份改动把「犬夜叉」作为**精灵立绘角色**（不是参数化猫咪）接入了 KuroCat，
包含一个全新的 `InuyashaRenderer` + 动画状态机 + 15 张精灵 PNG + 皮肤注册。

> ⚠️ 本仓库无法在此环境中编译验证（缺少 Rust 工具链，且无法预览图片）。请按下面步骤在你的机器上编译，
> 任何 `tsc` / `cargo` 报错都贴回来，我来修。

## 一、前置环境（一次性）

1. **Node.js 18+**：`https://nodejs.org/`
2. **Rust（必需，本机当前没有）**：
   - Windows：安装 **Rustup**（https://rustup.rs/），并勾选/安装 **MSVC Build Tools**
     （“Desktop development with C++” 工作负载）。
   - 装完运行 `rustc --version` 确认。
3. **Tauri 系统依赖**：Windows 10/11 一般只需 WebView2（已预装）；macOS/Linux 见
   https://tauri.app/start/prerequisites/ 。

## 二、编译

在仓库根目录（本目录）依次执行：

```bash
npm install            # 或 pnpm install
npm run build          # 先跑 tsc 类型检查 + vite 打包，能第一时间暴露 TS 错误
npm run tauri:build    # 生成安装包（./src-tauri/target/release/bundle/...）
```

- 只调试、不上屏安装包：`npm run tauri:dev`
- 如果 `npm run build` 的 `tsc` 报错，**优先修 tsc 错误**再继续。

## 三、安装 & 使用

- `tauri:build` 产物是 `KuroCat-*-x64-setup.exe`（Windows），直接安装覆盖原版即可。
- 启动后右键小猫 → 皮肤列表里会出现 **🐶 犬夜叉**，点选即切换。

## 四、本次改动清单

| 文件 | 改动 |
|---|---|
| `src/inuyashaRenderer.ts` | **新增**：精灵渲染器 + 状态机（无操作/被摸/打字 三套逻辑） |
| `src/assets/inuyasha/*.png` | **新增**：15 张精灵（见 `src/assets/inuyasha/README.md`） |
| `src/catEngine.ts` | 接入 `InuyashaRenderer`：新增 `isSpritePet`/`spriteRenderer()`，所有精灵宠物分支统一走大肥鱼同一套渲染/输入/命中/更新管线 |
| `src/main.ts` / `src/menuMain.ts` / `src/obsMain.ts` | 菜单/耳机/3D/项圈等按「精灵角色」隐藏；`inuyasha` 与 `dafeiyu` 同等对待 |
| `src/catSkins.ts` | `DEFAULT_BUILTIN_CATS` 加入 `inuyasha` |
| `src-tauri/src/cats.rs` | `builtin_cats()` 加入 `inuyasha`（皮肤列表/切换生效） |
| `scripts/build_inuyasha_assets.py` | **新增**：从 `犬夜叉` 文件夹图片生成精灵的流水线 |

## 五、动画逻辑（已在 `inuyashaRenderer.ts` 实现）

- **无操作**：`idle_1`(抬脚挠耳) → `idle_2`(无聊) → `idle_3`(犯困) → `idle_4`(睡着)，按 2.2s/3s/3.5s 递进，睡着后保持；任何按键/摸头/鼠标唤醒回 `idle_1`。
- **被摸**：`pet_1`→`pet_5` 随 `petEnergy`（摸头强度）逐级羞涩，并叠加腮红 + 💖。
- **打字**：`type_1`→`type_5` 随 2.5s 窗口内按键速度(CPS) 分级，慢=开心、快=生气，并随按键轻微侧倾。
- **输密码**：显示最羞涩帧 `pet_5`。

## 六、常见坑

- **tsc 报 `找不到模块 './assets/inuyasha/*.png'`**：确认 PNG 存在；`src/vite-env.d.ts` 已 `/// <reference types="vite/client" />`，会声明 `*.png`。
- **精灵有白边/杂边**：见 `src/assets/inuyasha/README.md`，换成手抠的透明 PNG 即可，文件名不变、代码零改动。
- **想改动画节奏/分级阈值**：都在 `inuyashaRenderer.ts` 顶部的 `IDLE_SEQUENCE` 和 `computeTiers()` 里。
