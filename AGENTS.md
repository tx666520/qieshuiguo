# AGENTS.md

## 项目结构

- `index.html`：应用 DOM 骨架。
- `src/main.ts`：启动入口、游戏循环、模式切换、HUD、错误恢复。
- `src/engine/`：游戏核心逻辑。
  - `gameState.ts`：分数、生命、水果、炸弹、粒子、碰撞结算。
  - `levels.ts`：关卡、难度、BPM 和节拍刷水果配置。
  - `collision.ts`：刀光线段与圆形碰撞。
  - `knifeTrail.ts`：统一刀光轨迹接口。
  - `renderer.ts`：Canvas 渲染。
  - `performance.ts`：FPS 采样和降级策略。
  - `audio.ts`：浏览器本地合成音效。
- `src/input/`：输入和坐标映射。
- `src/tracking/`：MediaPipe 本地手势识别封装。
- `src/ui/`：调试面板。
- `tests/`：Vitest 单元测试。

## 运行命令

```bash
npm install
npm run dev
npm run dev:https
npm test
npm run test:e2e
npm run build
npm run preview
```

## 开发规则

- 游戏循环必须继续使用 `requestAnimationFrame`。
- 摄像头视频只能在浏览器本地处理，不得上传、保存或转发。
- 鼠标/触屏和手势输入都必须写入 `KnifeTrail`，避免分叉碰撞逻辑。
- 关卡水果生成应继续由 `levels.ts` 的 song/lyrics 时间线驱动，音乐、歌词和刷水果节奏保持一致。
- 关卡目标分只作为歌曲结束时的通关条件，不能在达到目标分时提前结束歌曲。
- 难度必须真实影响目标分、生命、水果密度、炸弹压力和飞行速度；不要只改显示文本。
- 歌词面板在游戏中应持续显示歌词内容，不要在歌词空拍时退回成无歌词状态。
- 关卡选择界面使用不重叠的选歌列表/舞台预览模式；不要回退到会互相遮挡的绝对定位树节点。
- 炸弹生成保持固定节奏：每 10 个普通水果后生成 1 个炸弹。
- 不要把系统 TTS 朗读当作默认歌曲人声；内置关卡默认使用 Web Audio 合成器 BGM，歌词只同步显示。
- 真实人声关卡应使用授权音频文件或用户导入文件；内置样例授权记录在 `public/songs/ATTRIBUTION.md`。
- 导入歌曲必须只在浏览器本地解码和节奏分析；不得上传、保存或转发用户音频和摄像头内容。
- 在线音频 URL 只能作为用户主动输入的来源，且要处理 CORS 失败并提示改用本地文件导入。
- 批量授权歌曲使用 `public/songs/song-pack.json`；只要歌包存在，选歌界面应优先展示真实歌曲关卡，而不是内置合成伴奏练习关卡。
- 摄像头模式优先使用“手刀”姿态：手指并拢形成 `bladeSegment` 后才切割，不要退回单指光标作为主要手势。
- 碰撞检测继续使用“刀光线段 vs 水果圆形”，不要退化成点检测。
- 游戏逻辑使用 CSS 像素坐标；Canvas DPR 只用于渲染清晰度。
- 手势模块对外输出 `fingerPosition`、`confidence`、`isHandVisible`、`velocity`、`handTrackingMs`。
- 改动核心逻辑后至少运行 `npm test` 和 `npm run build`。
- 改动 UI、摄像头流程、Canvas 可见性或游戏开局节奏后运行 `npm run test:e2e`。

## 调试方式

- 页面右上角 `Debug` 或键盘 `D` 打开调试面板。
- 面板可显示 FPS、手势耗时、渲染耗时、碰撞耗时、水果数量、输入模式等。
- 可视化开关用于查看手部关键点、刀光轨迹、水果碰撞圆和命中点。
- 摄像头问题优先检查：浏览器权限、HTTPS/localhost、模型 CDN 是否可访问。

## 部署方式

- 静态构建：`npm run build`。
- 本地预览：`npm run preview`。
- Netlify：使用 `netlify.toml`，发布目录为 `dist`。
- 摄像头模式上线必须使用 HTTPS。

## 性能策略

- `PerformanceMonitor.getProfile()` 根据 FPS 调整最大水果数、粒子质量和手势识别频率。
- 不要在每帧创建大对象集合或同步加载资源。
- Debug 面板仅在打开时渲染。
