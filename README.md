# GeoGebra Web MCP Server

让 Claude Code 通过 MCP 协议直接操控 GeoGebra 网页版（geogebra.org/classic）——**无需安装任何桌面软件**。

## 与桌面版 MCP 的区别

| | 桌面版 (geogebra-mcp) | 网页版 (geogebra-web-mcp) |
|---|---|---|
| 需要安装 GeoGebra | ✅ 必须安装 Classic 6 | ❌ 不需要 |
| 需要启动参数 | ✅ `--remote-debugging-port` | ❌ 不需要 |
| 实现方式 | Python + Node 守护进程 | 纯 Node.js + Puppeteer |
| 网络依赖 | 无（本地） | 需访问 geogebra.org |
| 启动速度 | 快（本地 CDP 连接） | 较慢（需加载网页） |
| 适用场景 | 离线、频繁使用 | 不想装桌面版、跨平台 |

## 快速开始

### 1. 安装依赖

```bash
cd G:/geogebra-web-mcp
npm install
```

### 2. 配置 Claude Code

在 `~/.claude/.mcp.json` 中添加：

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

并在 `~/.claude/settings.json` 中启用：

```json
{
  "enabledMcpjsonServers": ["geogebra-web"]
}
```

### 3. 重启 Claude Code

Claude Code 会自动拉起 MCP 服务器，服务器会自动打开 Chromium 并加载 geogebra.org/classic。**首次启动需要约 10-15 秒**等待页面加载完成。

### 4. 验证

在 Claude Code 中说：

> Use GeoGebra Web MCP to draw a triangle and export PNG to G:/triangle.png

## MCP 工具列表

| 工具 | 说明 |
|------|------|
| `geogebra_status` | 检查连接状态（是否连上 geogebra.org） |
| `geogebra_version` | 查看 MCP 服务器版本 |
| `geogebra_exec` | 执行单条 GeoGebra 命令 |
| `geogebra_run_commands` | 批量执行多条命令（**推荐**） |
| `geogebra_new_construction` | 清空当前构造 |
| `geogebra_set_view` | 设置视图：G（几何）、AG（代数+几何）、3D、T（表格） |
| `geogebra_get_objects` | 获取当前构造对象列表（AI 自验收用） |
| `geogebra_set_appearance` | 设置颜色、线宽、可见性等 |
| `geogebra_animate` | 启停滑块动画 |
| `geogebra_save` | 保存为 .ggb 文件 |
| `geogebra_export_png` | 导出为 PNG 截图 |

## 技术架构

```
Claude Code
    │  MCP stdio JSON-RPC
    ▼
Node.js MCP Server  (server.js)
    │  函数调用
    ▼
GeoGebraController  (ggb-controller.js)
    │  Puppeteer CDP
    ▼
Chromium (headless)
    │  加载 geogebra.org/classic
    ▼
window.ggbApplet  (GeoGebra JS API)
```

- **单进程架构**：不需要 Python→Node 桥接，一个 Node 进程搞定所有
- **浏览器持久化**：Chromium 实例在 MCP 服务器生命周期内保持运行，首次连接后后续调用无延迟
- **headless 模式**：浏览器在后台运行，不弹窗口，不占任务栏

## 故障排查

### `connected: false` 或超时

1. 检查网络是否能访问 geogebra.org
2. 首次启动页面加载需要 10-15 秒，AI 可等待后重试
3. 如果一直失败，检查 Chromium 是否被防火墙拦截

### 保存文件路径问题

使用绝对路径并确保目录存在，例如 `G:/output/drawing.ggb`。直接写 `G:/file.ggb` 会因权限问题失败——推荐创建一个子目录。

## 许可

MIT
