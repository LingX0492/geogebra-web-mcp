/**
 * GeoGebra Web MCP Server
 *
 * 通过 MCP 协议暴露 GeoGebra 网页版操控能力给 Claude Code / Codex 等 AI 客户端。
 *
 * 启动方式:
 *   node server.js
 *
 * Claude Code 配置:
 *   {
 *     "mcpServers": {
 *       "geogebra-web": {
 *         "command": "node",
 *         "args": ["G:/geogebra-web-mcp/server.js"]
 *       }
 *     }
 *   }
 */

const { Server } = require('@modelcontextprotocol/sdk/server/index.js');
const { StdioServerTransport } = require('@modelcontextprotocol/sdk/server/stdio.js');
const {
  CallToolRequestSchema,
  ListToolsRequestSchema,
  McpError,
  ErrorCode,
} = require('@modelcontextprotocol/sdk/types.js');
const { GeoGebraController } = require('./ggb-controller.js');

const SERVER_NAME = 'geogebra-web-mcp';
const SERVER_VERSION = '0.1.0';

// ── 全局 GeoGebra 控制器（持久化浏览器实例）──
const ggb = new GeoGebraController();

// ── 工具定义 ──

const TOOLS = [
  {
    name: 'geogebra_status',
    description: 'Check GeoGebra connection status. Returns whether GeoGebra is connected, the page title, and object count.',
    inputSchema: { type: 'object', properties: {} },
  },
  {
    name: 'geogebra_version',
    description: 'Get the MCP server version.',
    inputSchema: { type: 'object', properties: {} },
  },
  {
    name: 'geogebra_exec',
    description: 'Execute a single GeoGebra command. Example: "A = (0, 0)"',
    inputSchema: {
      type: 'object',
      properties: {
        command: { type: 'string', description: 'A single GeoGebra command to execute' },
      },
      required: ['command'],
    },
  },
  {
    name: 'geogebra_run_commands',
    description: 'Execute multiple GeoGebra commands in sequence. Use this for any drawing task. Commands are sent as an array.',
    inputSchema: {
      type: 'object',
      properties: {
        commands: { type: 'array', items: { type: 'string' }, description: 'Array of GeoGebra commands' },
      },
      required: ['commands'],
    },
  },
  {
    name: 'geogebra_new_construction',
    description: 'Clear the current construction (new blank canvas).',
    inputSchema: { type: 'object', properties: {} },
  },
  {
    name: 'geogebra_set_view',
    description: 'Set the view perspective. "G" = Geometry, "AG" = Algebra+Geometry, "3D" = 3D Graphics, "T" = Spreadsheet.',
    inputSchema: {
      type: 'object',
      properties: {
        perspective: { type: 'string', description: 'View code: G, AG, 3D, or T' },
      },
      required: ['perspective'],
    },
  },
  {
    name: 'geogebra_get_objects',
    description: 'Get a list of all object names in the current construction. Use this for self-verification.',
    inputSchema: { type: 'object', properties: {} },
  },
  {
    name: 'geogebra_save',
    description: 'Save the current construction as a .ggb file.',
    inputSchema: {
      type: 'object',
      properties: {
        filepath: { type: 'string', description: 'Absolute or relative path for the .ggb file' },
      },
      required: ['filepath'],
    },
  },
  {
    name: 'geogebra_export_png',
    description: 'Export the current view as a PNG image.',
    inputSchema: {
      type: 'object',
      properties: {
        filepath: { type: 'string', description: 'Absolute or relative path for the PNG file' },
        scale: { type: 'number', description: 'Export scale factor (default: 2)' },
      },
      required: ['filepath'],
    },
  },
  {
    name: 'geogebra_set_appearance',
    description: 'Set the appearance of an object: color (RGB 0-1), line thickness, point size, visibility, and label visibility.',
    inputSchema: {
      type: 'object',
      properties: {
        label: { type: 'string', description: 'Object label' },
        color: { type: 'array', items: { type: 'number' }, description: 'RGB color array, values 0-1. Example: [1, 0, 0] for red.' },
        thickness: { type: 'number', description: 'Line thickness' },
        point_size: { type: 'number', description: 'Point size' },
        visible: { type: 'boolean', description: 'Object visibility' },
        label_visible: { type: 'boolean', description: 'Label visibility' },
      },
      required: ['label'],
    },
  },
  {
    name: 'geogebra_animate',
    description: 'Start or stop animation for a slider/angle. Make sure the slider is VISIBLE first using geogebra_set_appearance.',
    inputSchema: {
      type: 'object',
      properties: {
        label: { type: 'string', description: 'Slider/angle label to animate' },
        animate: { type: 'boolean', description: 'true to start animation, false to stop' },
        speed: { type: 'number', description: 'Animation speed (0.1-10, default: 1)' },
      },
      required: ['label', 'animate'],
    },
  },
];

// ── 服务器初始化 ──

const server = new Server(
  { name: SERVER_NAME, version: SERVER_VERSION },
  { capabilities: { tools: {} } }
);

// ── 工具列表 ──

server.setRequestHandler(ListToolsRequestSchema, async () => ({ tools: TOOLS }));

// ── 工具调用路由 ──

server.setRequestHandler(CallToolRequestSchema, async (request) => {
  const { name, arguments: args } = request.params;

  try {
    switch (name) {
      case 'geogebra_status': {
        const status = await ggb.getStatus();
        return { content: [{ type: 'text', text: JSON.stringify(status, null, 2) }] };
      }

      case 'geogebra_version': {
        return { content: [{ type: 'text', text: SERVER_VERSION }] };
      }

      case 'geogebra_exec': {
        const result = await ggb.exec(args.command);
        return { content: [{ type: 'text', text: JSON.stringify(result) }] };
      }

      case 'geogebra_run_commands': {
        const results = await ggb.batch(args.commands);
        return { content: [{ type: 'text', text: JSON.stringify(results, null, 2) }] };
      }

      case 'geogebra_new_construction': {
        await ggb.newConstruction();
        return { content: [{ type: 'text', text: 'New construction created.' }] };
      }

      case 'geogebra_set_view': {
        await ggb.setPerspective(args.perspective);
        return { content: [{ type: 'text', text: `Perspective set to: ${args.perspective}` }] };
      }

      case 'geogebra_get_objects': {
        const names = await ggb.getObjectNames();
        return { content: [{ type: 'text', text: JSON.stringify({ count: names.length, objects: names }, null, 2) }] };
      }

      case 'geogebra_save': {
        const info = await ggb.save(args.filepath);
        return { content: [{ type: 'text', text: JSON.stringify(info, null, 2) }] };
      }

      case 'geogebra_export_png': {
        const info = await ggb.exportPng(args.filepath, args.scale || 2);
        return { content: [{ type: 'text', text: JSON.stringify(info, null, 2) }] };
      }

      case 'geogebra_set_appearance': {
        const results = [];
        const { label, color, thickness, point_size, visible, label_visible } = args;
        if (color) {
          await ggb.setColor(label, color[0], color[1], color[2]);
          results.push(`color: [${color}]`);
        }
        if (thickness !== undefined) {
          await ggb.setLineThickness(label, thickness);
          results.push(`thickness: ${thickness}`);
        }
        if (point_size !== undefined) {
          await ggb.setPointSize(label, point_size);
          results.push(`point_size: ${point_size}`);
        }
        if (visible !== undefined) {
          await ggb.setVisible(label, visible);
          results.push(`visible: ${visible}`);
        }
        if (label_visible !== undefined) {
          await ggb.setLabelVisible(label, label_visible);
          results.push(`label_visible: ${label_visible}`);
        }
        return { content: [{ type: 'text', text: `Appearance set for ${label}: ${results.join(', ') || 'no changes'}` }] };
      }

      case 'geogebra_animate': {
        await ggb.setAnimating(args.label, args.animate);
        if (args.speed !== undefined) {
          await ggb.setAnimationSpeed(args.label, args.speed);
        }
        const action = args.animate ? 'started' : 'stopped';
        const speedMsg = args.speed !== undefined ? ` (speed: ${args.speed})` : '';
        return { content: [{ type: 'text', text: `Animation ${action} for ${args.label}${speedMsg}` }] };
      }

      default:
        throw new McpError(ErrorCode.MethodNotFound, `Unknown tool: ${name}`);
    }
  } catch (err) {
    return {
      content: [{ type: 'text', text: JSON.stringify({ error: err.message }, null, 2) }],
      isError: true,
    };
  }
});

// ── 启动 ──

async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error(`[${SERVER_NAME}] v${SERVER_VERSION} started`);

  // 预连接 GeoGebra（后台进行，不阻塞启动）
  ggb.connect().then((status) => {
    console.error(`[${SERVER_NAME}] GeoGebra pre-connect: ${status.connected ? 'OK' : 'FAIL'} - ${status.error || status.title || ''}`);
  });
}

main().catch((err) => {
  console.error('Fatal startup error:', err.message);
  process.exit(1);
});
