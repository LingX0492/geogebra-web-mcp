# GeoGebra MCP — 完整技术文档与使用指南

> 版本 0.1.0 | 2026-05-20 | MIT License
> GitHub: https://github.com/123pc/Geogebra_mcp
> 本地桌面版: `G:/Geogebra_mcp`
> 本地网页版: `G:/geogebra-web-mcp`

---

## 目录

1. [项目定位](#1-项目定位)
2. [为什么能控制 GeoGebra——原理揭秘](#2-为什么能控制-geogebra原理揭秘)
3. [Classic 5 vs Classic 6](#3-classic-5-vs-classic-6)
4. [核心架构（桌面版）](#4-核心架构桌面版)
5. [网页版方案](#5-网页版方案)
6. [数据流全景](#6-数据流全景)
7. [部署步骤](#7-部署步骤)
8. [MCP 工具 API 参考](#8-mcp-工具-api-参考)
9. [源代码解析](#9-源代码解析)
10. [故障排查](#10-故障排查)

---

## 1. 项目定位

### 它是什么

GeoGebra MCP Server 是遵循 **Model Context Protocol (MCP)** 的服务器，让 Claude Code 等 AI 编程助手能**以程序方式操控 GeoGebra**——创建几何构造、绘制函数图像、制作动画机构、保存 .ggb 文件、导出 PNG 截图。

### 核心使用场景

| 场景 | 典型输入 |
|------|----------|
| 函数图像 | "画 y=sin(x) 和 y=cos(x)，标出交点" |
| 平面几何 | "画一个等边三角形及其外接圆" |
| 3D 图形 | "画一个球面与平面的交线" |
| 机构动画 | "画一个曲柄摇杆机构并让曲柄转起来" |
| 数据图表 | "用这组数据画散点图和回归曲线" |

---

## 2. 为什么能控制 GeoGebra——原理揭秘

**GeoGebra 官方从未提供任何对外的程序控制 API。** 那 AI 是怎么发一条命令就在 GeoGebra 里画出一个三角形的？

答案藏在两个设计事实里。

### 关键事实一：Classic 6 是 Electron 应用

GeoGebra Classic 6 桌面版不是原生桌面程序，而是用 **Electron** 框架打包的网页应用——本质上是一个被隐藏了地址栏的 Chrome 浏览器，里面跑着 geogebra.org 的网页代码。

既然是 Chromium 内核，它就自带 **Chrome DevTools Protocol (CDP)**——Chrome 浏览器的底层调试协议。当 GeoGebra 以 `--remote-debugging-port=9222` 启动时，Chromium 在 9222 端口打开 WebSocket 服务：

```bash
# 你自己可以访问这个地址验证
http://localhost:9222/json
# 返回 GeoGebra 页面的 webSocketDebuggerUrl
```

### 关键事实二：网页内部有全局对象 ggbApplet

GeoGebra 网页运行时暴露 `window.ggbApplet`——这是 GeoGebra **内部用的** JavaScript API，用来让工具栏按钮和菜单操控画布：

```javascript
ggbApplet.evalCommand("A = (0, 0)")       // 创建点
ggbApplet.evalCommand("Segment(A, B)")     // 创建线段
ggbApplet.getBase64()                      // 导出 base64
ggbApplet.getPNGBase64(2)                  // 导出截图
ggbApplet.setColor("A", 1, 0, 0)          // 设置颜色
ggbApplet.setAnimating("alpha", true)     // 开启动画
ggbApplet.getAllObjectNames()             // 获取所有对象名
```

这不是对外 API，是 GeoGebra 自己的内部方法。但因为是全局变量，**任何能在页面里执行 JS 的人都能调用它**。

### 组合在一起

```
GeoGebra Classic 6 (Electron)
  ┌─ Chromium 内核 ──────────────────────────┐
  │  CDP WebSocket :9222  ← 外部程序连上来     │
  │       │                                   │
  │       ▼  在此上下文中执行任意 JS            │
  │  ┌─ GeoGebra 网页 ──────────────────────┐ │
  │  │  window.ggbApplet = {                │ │
  │  │    evalCommand(),    // 发命令        │ │
  │  │    getBase64(),      // 导出文件      │ │
  │  │    setColor(),       // 设颜色        │ │
  │  │    ...                               │ │
  │  │  }                                   │ │
  │  └──────────────────────────────────────┘ │
  └──────────────────────────────────────────┘
```

这个项目做了三件事：
1. **打开后门** — `--remote-debugging-port=9222` 打开 Chromium 调试端口
2. **走进去** — Puppeteer 连上 WebSocket，获得执行 JS 的能力
3. **拿起电话** — 调用 `ggbApplet.xxx()` 操控几何引擎

**全程没有调用任何 GeoGebra 官方 API，因为没有。** CDP 是 Chromium 的，`ggbApplet` 是 GeoGebra 网页内部的，把两者连起来就是一套完整的远程控制能力。

---

## 3. Classic 5 vs Classic 6

很多人电脑上装的是 Classic 5，不能直接套用这套方案。原因恰恰揭示了方案的本质。

| | Classic 5 | Classic 6 |
|---|---|---|
| 底层框架 | Java + Swing（真正的原生桌面应用） | Electron（Chromium + Web 前端） |
| 本质 | 用 Java 写的"钢筋混凝土楼" | 网页套的"假桌面壳" |
| `ggbApplet` | Java Applet 对象，非 JS | JavaScript 全局对象 |
| `--remote-debugging-port` | ❌ 不存在 | ✅ Chromium 参数 |
| CDP WebSocket | ❌ | ✅ |
| 能被这套方案控制 | ❌ | ✅ |

**控制链路上每个环节在 Classic 5 都断了：**

```
          --remote-debugging-port → CDP → page.evaluate → ggbApplet
Classic 5: ✗参数不存在  ✗无Chromium ✗无通道      ✗非JS对象
Classic 6: ✓Chromium原生 ✓原生支持  ✓Puppeteer   ✓JS全局对象
```

好消息：Classic 5 和 Classic 6 可以共存，文件格式完全兼容（.ggb），界面几乎一样。

---

## 4. 核心架构（桌面版）

### 三层桥接模型

```
AI 客户端 (Claude Code)
    │  MCP stdio JSON-RPC
    ▼
Python MCP Server  (geogebra_mcp/server.py)
    │  subprocess + JSON 行协议
    ▼
Node.js 守护进程  (geogebra_mcp/geogebra_daemon.js)
    │  Chrome DevTools Protocol (WebSocket)
    ▼
GeoGebra Classic 6 桌面版  (--remote-debugging-port=9222)
```

### 为什么需要守护进程？

直接方案（Python → CDP → GeoGebra）每次调用都要重新 WebSocket 握手。守护进程方案：
- **一次连接，持续复用**：启动时连接，关闭时才断开
- **请求排队**：JSON 行协议天然串行化
- **进程隔离**：Node.js 崩溃不影响 Python 主进程

### 协议栈

| 层级 | 协议 | 格式 |
|------|------|------|
| AI ↔ Python | MCP (JSON-RPC 2.0 over stdio) | `{"method":"tools/call",...}` |
| Python ↔ Node.js | JSON 行协议 (subprocess stdin/stdout) | `{"id":"1","method":"exec","params":{...}}` |
| Node.js ↔ GeoGebra | CDP over WebSocket | `Runtime.evaluate` |

### JSON 行协议

**请求**（Python → Node.js）：
```json
{"id": "1", "method": "exec", "params": {"cmd": "A = (0, 0)"}}
```
**响应**（Node.js → Python）：
```json
{"id": "1", "ok": true, "result": true}
```
**错误**：
```json
{"id": "1", "ok": false, "error": "GEOGEBRA_NOT_CONNECTED: ..."}
```

---

## 5. 网页版方案

桌面需要安装 GeoGebra Classic 6 并以调试模式启动。网页版方案**完全不需要装任何软件**，直接操控 geogebra.org/classic。

### 架构（单进程）

```
Claude Code
    │  MCP stdio JSON-RPC
    ▼
Node.js MCP Server  (server.js)
    │  Puppeteer CDP
    ▼
Chromium (headless)
    │  加载 geogebra.org/classic
    ▼
window.ggbApplet
```

### 与桌面版对比

| | 桌面版 | 网页版 |
|---|---|---|
| 需安装 GeoGebra | ✅ Classic 6 桌面版 | ❌ 不需要 |
| 启动方式 | `--remote-debugging-port=9222` | 自动（Puppeteer 启动 Chromium） |
| 架构 | Python + Node 双进程 | 纯 Node.js 单进程 |
| 网络 | 离线的 | 需访问 geogebra.org |
| 启动速度 | 快（本地 CDP） | 10-15 秒（加载网页） |
| 项目路径 | `G:/Geogebra_mcp` | `G:/geogebra-web-mcp` |

### 配置 Claude Code

```json
{
  "mcpServers": {
    "geogebra-web": {
      "command": "node",
      "args": ["G:/geogebra-web-mcp/server.js"]
    }
  }
}
```

### 核心代码

**ggb-controller.js** — 管理 Puppeteer 浏览器和 GeoGebra 页面：

```javascript
const puppeteer = require('puppeteer');

class GeoGebraController {
  async connect() {
    this.browser = await puppeteer.launch({ headless: 'new', args: ['--no-sandbox'] });
    this.page = await this.browser.newPage();
    await this.page.goto('https://www.geogebra.org/classic', { waitUntil: 'networkidle2' });
    await this.page.waitForFunction(() => typeof ggbApplet !== 'undefined');
    this.connected = true;
  }

  async exec(cmd) {
    await this.ensureConnected();
    return this.page.evaluate((c) => ggbApplet.evalCommand(c), cmd);
  }

  async save(path) {
    const b64 = await this.page.evaluate(() => ggbApplet.getBase64());
    require('fs').writeFileSync(path, Buffer.from(b64, 'base64'));
  }

  async exportPng(path, scale = 2) {
    const b64 = await this.page.evaluate((s) => ggbApplet.getPNGBase64(s), scale);
    require('fs').writeFileSync(path, Buffer.from(b64, 'base64'));
  }
}
```

**server.js** — MCP 服务器，注册 11 个工具，路由到 GeoGebraController：

```javascript
const { Server } = require('@modelcontextprotocol/sdk/server/index.js');
const { StdioServerTransport } = require('@modelcontextprotocol/sdk/server/stdio.js');
const { GeoGebraController } = require('./ggb-controller.js');

const ggb = new GeoGebraController();

server.setRequestHandler(CallToolRequestSchema, async (request) => {
  const { name, arguments: args } = request.params;
  switch (name) {
    case 'geogebra_exec': return ggb.exec(args.command);
    case 'geogebra_run_commands': return ggb.batch(args.commands);
    case 'geogebra_save': return ggb.save(args.filepath);
    // ... 其他工具
  }
});
```

---

## 6. 数据流全景

### 画三角形的完整路径

```
用户说："画一个等边三角形"
    │
    ▼
Claude Code 解析意图，调用 geogebra_run_commands({
  commands: ["A = (0,0)", "B = (4,0)", "C = (2,2*sqrt(3))", "Polygon(A,B,C)"]
})
    │ MCP JSON-RPC
    ▼
server.py/server.js 接收，提取命令数组
    │ (桌面版) JSON 行协议 → Node 守护进程
    │ (网页版) 直接调用 GeoGebraController.batch()
    ▼
page.evaluate(ggbApplet.evalCommand("A = (0,0)"))
page.evaluate(ggbApplet.evalCommand("B = (4,0)"))
page.evaluate(ggbApplet.evalCommand("C = (2,2*sqrt(3))"))
page.evaluate(ggbApplet.evalCommand("Polygon(A,B,C)"))
    │ GeoGebra 几何引擎解析命令
    ▼
画布渲染：三角形出现在屏幕上
```

### 保存 .ggb 的数据流

```
geogebra_save("G:/output/triangle.ggb")
    │
    ▼
page.evaluate(() => ggbApplet.getBase64())
    │  返回整个构造的 base64 字符串
    ▼
Buffer.from(base64, 'base64')
    ▼
fs.writeFileSync("G:/output/triangle.ggb", buffer)
    │  返回 { saved: "G:/output/triangle.ggb", size: 4574 }
```

---

## 7. 部署步骤

### 7.1 桌面版

**前提**：安装 GeoGebra Classic 6 桌面版

```bash
# 已部署在 G 盘
cd G:/Geogebra_mcp
npm install
python -m pip install -e .

# 验证
python -m geogebra_mcp.doctor

# 启动 GeoGebra
双击 start_geogebra.bat
# 或命令行：
start "" "%LOCALAPPDATA%\GeoGebra_6\app-*\GeoGebra.exe" --remote-debugging-port=9222
```

Claude Code MCP 配置：
```json
{
  "mcpServers": {
    "geogebra": {
      "command": "python",
      "args": ["-m", "geogebra_mcp.server"]
    }
  }
}
```

### 7.2 网页版

**不需要安装任何软件**——Puppeteer 会自动下载 Chromium。

```bash
cd G:/geogebra-web-mcp
npm install

# Claude Code MCP 配置
{
  "mcpServers": {
    "geogebra-web": {
      "command": "node",
      "args": ["G:/geogebra-web-mcp/server.js"]
    }
  }
}
```

---

## 8. MCP 工具 API 参考

### 连接与状态

| 工具 | 说明 | 原理 |
|------|------|------|
| `geogebra_status` | 检查连接状态，返回 connected + objectCount | `page.title()` + `ggbApplet.getAllObjectNames().length` |
| `geogebra_version` | MCP 服务器版本 | 硬编码常量 |

### 命令执行

| 工具 | 推荐度 | 说明 |
|------|--------|------|
| `geogebra_exec` | 备选 | 执行单条命令 |
| `geogebra_run_commands` | **推荐** | 批量执行命令数组，减少通信开销 |

### 构造与视图

| 工具 | 说明 | 原理 |
|------|------|------|
| `geogebra_new_construction` | 清空画布 | `ggbApplet.newConstruction()` |
| `geogebra_set_view` | 设置视图 G/AG/3D/T | `ggbApplet.setPerspective(code)` |
| `geogebra_get_objects` | 获取全部对象名 | `ggbApplet.getAllObjectNames()` |

### 外观与动画

| 工具 | 说明 | 原理 |
|------|------|------|
| `geogebra_set_appearance` | 设置颜色(RGB 0-1)、线宽、可见性 | 组合 setColor/setVisible/setLineThickness/setPointSize/setLabelVisible |
| `geogebra_animate` | 启停滑块动画 | `ggbApplet.setAnimating(label, bool)` + `setAnimationSpeed(label, speed)` |

### 输出

| 工具 | 说明 | 原理 |
|------|------|------|
| `geogebra_save` | 保存 .ggb | `ggbApplet.getBase64()` → Node 写文件 |
| `geogebra_export_png` | 导出 PNG | `ggbApplet.getPNGBase64(scale)` → Node 写文件 |

---

## 9. 源代码解析

### 9.1 桌面版核心文件

| 文件 | 大小 | 职责 |
|------|------|------|
| `geogebra_mcp/server.py` | 31KB | FastMCP 服务器 + GeoGebraDaemonClient 子进程管理器 |
| `geogebra_mcp/geogebra_daemon.js` | 9KB | Node 守护进程，Puppeteer CDP 连接 + JSON 行协议 |
| `geogebra_mcp/auto_launcher.py` | 9KB | 跨平台查找 GeoGebra 安装、启动、等待 CDP 就绪 |
| `geogebra_mcp/doctor.py` | 2.4KB | 环境诊断：Python/Node/GeoGebra/CDP |
| `geogebra_mcp/geogebra_bridge.js` | 8KB | 一次性桥接（含 MechanismBuilder 类） |
| `geogebra_mcp/bridge.py` | 5KB | Python 直连 CDP 方案（WebSocket，备用） |
| `scripts/setup_geogebra_mcp.py` | - | 全自动安装脚本 |

### 9.2 网页版核心文件

| 文件 | 职责 |
|------|------|
| `server.js` | MCP 服务器，注册 11 个工具 |
| `ggb-controller.js` | GeoGebra 网页控制器：启动 Chromium → 加载 geogebra.org → 提供操控接口 |

### 9.3 GeoGebraDaemonClient 线程模型

```
Python 主线程                    Reader 线程 (daemon)
    │                                │
    ├─ start() → Popen(node)         │
    │                                ├─ for line in proc.stdout:
    │                                │    resp = parse_json(line)
    ├─ call(method, params):         │    event = _pending[resp.id]
    │    id = next_id()              │    event.result = resp
    │    event = Event()             │    event.set()
    │    _pending[id] = event        │
    │    proc.stdin.write(req)       │
    │    event.wait(timeout)  ───────┘
    │    return event.result
```

### 9.4 自动启动策略

```
ensure_geogebra_running():
  1. CDP 端口已就绪？ → 返回 True
  2. 设置了 GEOGEBRA_RESTART_EXISTING=1？
     └─ 是 → 杀掉旧 GeoGebra 进程
  3. 扫描安装路径
     - Windows: %LOCALAPPDATA%\GeoGebra_6\app-*\GeoGebra.exe (版本降序)
     - macOS: /Applications/GeoGebra Classic 6.app
     - Linux: /usr/bin/geogebra-classic
  4. 以 --remote-debugging-port=9222 启动
  5. 轮询 http://localhost:9222/json/version 等待就绪（最长 45 秒）
```

---

## 10. 故障排查

### `connected: false`

| 可能原因 | 解决 |
|----------|------|
| GeoGebra 未启动 | 双击 `start_geogebra.bat`（桌面版），或等待网页加载（网页版） |
| 端口被占用 | `netstat -ano \| findstr 9222` |
| 网页版网络不通 | 检查能否访问 geogebra.org |

### 动画不动

1. 是否创建了滑块？如 `alpha = 30 deg`
2. 运动点是否引用滑块？如 `A = O + (2*cos(alpha), 2*sin(alpha))`
3. 滑块是否可见？调用 `geogebra_set_appearance` 设 `visible: true`
4. 是否调用 `geogebra_animate(label="alpha", animate=true)`？

### AI 声称画完但画布空白

让 AI 调用 `geogebra_get_objects`。如果 count=0，AI 应重试。

### 保存文件 EPERM 错误

不要直接写 `G:/file.ggb`，先创建子目录如 `G:/output/file.ggb`。

---

## 附录

### 关键环境变量

| 变量 | 默认值 | 说明 |
|------|--------|------|
| `GEOGEBRA_CDP_PORT` | `9222` | GeoGebra 远程调试端口（仅桌面版） |
| `GEOGEBRA_RESTART_EXISTING` | 空 | 设为 `1` 自动杀掉旧 GeoGebra（仅桌面版） |

### ggbApplet API 速查

| API | 用途 |
|-----|------|
| `ggbApplet.evalCommand(cmd)` | 执行 GeoGebra 命令 |
| `ggbApplet.getBase64()` | 获取 .ggb 的 base64 |
| `ggbApplet.getPNGBase64(scale)` | 获取截图 base64 |
| `ggbApplet.getXML()` / `setXML(xml)` | 导入导出 XML |
| `ggbApplet.getAllObjectNames()` | 获取全部对象名 |
| `ggbApplet.newConstruction()` | 清空构造 |
| `ggbApplet.setPerspective(code)` | 切换视图 G/AG/3D/T |
| `ggbApplet.setColor(label, r, g, b)` | 设置颜色 (0-1) |
| `ggbApplet.setVisible(label, bool)` | 设置可见性 |
| `ggbApplet.setLabelVisible(label, bool)` | 设置标签可见性 |
| `ggbApplet.setLineThickness(label, int)` | 设置线宽 |
| `ggbApplet.setPointSize(label, int)` | 设置点大小 |
| `ggbApplet.setAnimating(label, bool)` | 启停动画 |
| `ggbApplet.setAnimationSpeed(label, speed)` | 设置动画速度 |
| `ggbApplet.reset()` | 重置视图 |
