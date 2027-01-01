# PROJECT HOGWARTS

![PROJECT HOGWARTS](deliverables/trailer/cover.jpg)

A real-time, freely explorable Hogwarts written from scratch in native WebGPU. Walk the castle, fly a broom, cast spells, and watch the days, weather and seasons turn. Created by [@CuiMao](https://x.com/CuiMao) and Grok 5.

[Watch the trailer](https://github.com/Cuimao777/project-hogwarts/releases/latest) · [中文说明](#中文说明)

## Run it

1. Install [Node.js](https://nodejs.org) 18 or newer and use a recent Chrome or Edge with WebGPU. The project was built and tested on an RTX 5080 and needs about 5 GB of video memory.
2. Clone or download this repository.
3. Double-click `start.bat` on Windows, or run `npm start` and open the address it prints. There are no dependencies to install.

Loading takes about 25 seconds on the test machine. The interface is in English; press `Tab` and choose 中文 to switch to Chinese.

| Key | Action |
|---|---|
| `1`–`8` | Cinematic, Explore, Fly, Owl, Director, Time Lapse, Freeze, Sandbox |
| `Tab` / `H` / `M` | Menu / full controls and spells / map and fast travel |
| `W A S D`, mouse, `Shift` | Move, look, go faster |
| `E` | Interact on foot, climb in flight |
| Left / right mouse, wheel | Cast / counter / change spell |
| `T` / `N` / `J` | Time of day / weather / season |
| `Space` | Freeze time |
| `F3` | Performance panel |

**Lite edition:** open `dist/hogwarts-lite.html` directly in Chrome or Edge, with no server needed. It keeps the castle exterior, the lake, weather, a free camera and eight spells.

---

## 中文说明

一个用原生 WebGPU 实时渲染的霍格沃茨世界，可以步行、骑扫帚飞行、施法，昼夜、天气和四季都会变化。

## 启动

1. 需要 Node.js 18 以上，以及支持 WebGPU 的 Chrome 或 Edge。项目在 RTX 5080 上开发和测试。
2. 双击 `start.bat`（或运行 `npm start`），浏览器会打开本地页面。
3. 加载约需 25 秒。加载完成后，点击“Begin the Journey”播放开场动画。按 `Esc`、`Enter` 或点右上角“Skip”可直接进入，`Space` 暂停，`O` 静音。之后可在菜单的“Films”里重看；地址后加 `?intro=0` 可关闭开场动画。
4. 进入后先是自动巡游镜头，按任意移动键即可接管。

界面默认为英文，开场动画保留中英双语字幕。按 `Tab` 打开菜单，点底部的“中文”即可切换，选择会被记住；也可以在地址后加 `?lang=zh` 或 `?lang=en`。

用手机或平板访问：运行 `start-mobile.bat`，在同一局域网内扫码打开。触屏操作会自动启用，详见 `docs/status/touch.md`。

## 主要操作

| 按键 | 作用 |
|---|---|
| `1`–`8` | 切换模式：电影、探索、飞行、猫头鹰、导演、延时、冻结、沙盒 |
| `Tab` / `Esc` | 打开菜单 / 关闭面板 |
| `H` | 查看完整操作和咒语说明 |
| `M` | 地图与快速传送 |
| `W A S D`、鼠标 | 移动、转向 |
| `Shift` / `` ` `` | 加速 / 慢速 |
| `E` | 探索时互动（开门、交谈、上下船）；飞行时上升 |
| `R` / `C` | 探索时跳跃 / 蹲下 |
| `Q`、`Enter` | 飞行时下降、切换第三人称视角 |
| `F2` | 自由视角（再按一次回到扫帚） |
| 鼠标左键 / 右键 | 施法 / 反制 |
| 滚轮、`[` `]` | 切换咒语；`L` 荧光闪烁，`F` 火焰熊熊 |
| `V` | 下一个观景点 |
| `T` / `N` / `J` | 时间加一小时 / 切换天气 / 切换季节（加 `Shift` 反向） |
| `Space` / `.` | 冻结时间 / 单帧前进 |
| `F3` | 性能与调试面板 |
| `F8` / `F9` | 4K 截图 / 当前窗口截图 |
| `I` / `O` | 隐藏界面 / 静音 |

## 观看影片

按 `Tab` 打开菜单，从底部进入影片列表；也可以在地址后加 `?cine=<编号>`，例如 `?cine=tour`。

| 编号 | 片名 | 时长 |
|---|---|---|
| `tour` | 霍格沃茨之旅 | 90 秒 |
| `black_lake` | 黑湖之上 | 36 秒 |
| `black_lake_15` | 黑湖揭幕 | 15 秒 |
| `candle_galaxy` | 万烛星河 | 38.5 秒 |
| `blizzard` | 暴风雪中的城堡 | 32.5 秒 |
| `stairs_awaken` | 魔法楼梯的觉醒 | 39.5 秒 |
| `year` | 霍格沃茨的一年 | 30 秒 |

播放时 `Enter` 跳到下一段，`Space` 暂停，`WASD` 退出并接管镜头。

## 彩蛋

按 `F6`，或从菜单进入。建议戴上耳机，第一次自己去发现。

## 精简版

`dist/hogwarts-lite.html` 是约 13 MB 的单文件，双击即可用 Chrome 或 Edge 离线打开，不需要服务器，启动约 30 秒。它保留城堡外观、地形、黑湖、天气、自由视角和八种魔法，不含室内、人物、生物、声音、影片和彩蛋。`Tab` 开关面板，`1`–`8` 施法，`?` 查看帮助。

## 交付物

都在 `deliverables/` 目录：

- `trailer/`：宣传片封面和字幕
- 宣传片、1080p 影片和实机录像的视频文件在 [Releases](https://github.com/Cuimao777/project-hogwarts/releases/latest)
- `screenshots/`：4K 截图，总览见 `screenshots_sheet.jpg`
- `gameplay.mp4`（在 Releases 中）：带性能面板的实时录像，由脚本驱动操作，录制方式见 `performance.md`
- `performance.md`、`bench.json`：性能报告和原始数据
- `known-issues.md`：已知问题和未完成事项
- `canon-and-invention.zh.md`：原著设定与艺术推演说明

源代码在 `src/`，各模块的详细说明在 `docs/status/`，截图、测试和渲染工具在 `tools/`。
