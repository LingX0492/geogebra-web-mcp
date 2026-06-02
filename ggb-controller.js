/**
 * GeoGebra Web Controller - 通过 Puppeteer 操控 GeoGebra 网页版
 *
 * 启动 Chromium → 导航到 geogebra.org/classic → 等待 ggbApplet → 提供操控接口
 */

const puppeteer = require('puppeteer');

const GEOGEBRA_URL = 'https://www.geogebra.org/classic';
const PAGE_LOAD_TIMEOUT = 60000;
const APPLET_READY_TIMEOUT = 30000;

class GeoGebraController {
  constructor() {
    this.browser = null;
    this.page = null;
    this.connected = false;
  }

  async launch() {
    if (this.browser) return;
    this.browser = await puppeteer.launch({
      headless: 'new',
      args: [
        '--no-sandbox',
        '--disable-setuid-sandbox',
        '--disable-dev-shm-usage',
        '--disable-gpu',
        '--window-size=1280,720',
      ],
    });
  }

  async connect() {
    if (this.connected && this.page) {
      try {
        await this.page.evaluate(() => typeof ggbApplet !== 'undefined');
        return { connected: true };
      } catch {
        this.connected = false;
      }
    }

    await this.launch();

    try {
      this.page = await this.browser.newPage();
      await this.page.setViewport({ width: 1280, height: 720 });

      await this.page.goto(GEOGEBRA_URL, {
        waitUntil: 'networkidle2',
        timeout: PAGE_LOAD_TIMEOUT,
      });

      await this.page.waitForFunction(
        () => typeof ggbApplet !== 'undefined' && typeof ggbApplet.evalCommand === 'function',
        { timeout: APPLET_READY_TIMEOUT }
      );

      this.connected = true;
      const title = await this.page.title();
      return { connected: true, title };
    } catch (err) {
      this.connected = false;
      return { connected: false, error: err.message };
    }
  }

  async ensureConnected() {
    if (!this.connected) {
      const result = await this.connect();
      if (!result.connected) {
        throw new Error(`GEOGEBRA_NOT_CONNECTED: ${result.error}`);
      }
    }
  }

  // ── 命令执行 ──

  async exec(cmd) {
    await this.ensureConnected();
    return await this.page.evaluate((c) => {
      try {
        return ggbApplet.evalCommand(c);
      } catch (e) {
        return 'Error: ' + e.message;
      }
    }, cmd);
  }

  async batch(commands) {
    await this.ensureConnected();
    const results = [];
    for (const cmd of commands) {
      const r = await this.page.evaluate((c) => {
        try { return ggbApplet.evalCommand(c); } catch (e) { return 'Error: ' + e.message; }
      }, cmd);
      results.push({ command: cmd, result: r });
    }
    return results;
  }

  // ── 构造管理 ──

  async newConstruction() {
    await this.ensureConnected();
    await this.page.evaluate(() => ggbApplet.newConstruction());
    return true;
  }

  async getXML() {
    await this.ensureConnected();
    return await this.page.evaluate(() => ggbApplet.getXML());
  }

  async setXML(xml) {
    await this.ensureConnected();
    await this.page.evaluate((x) => ggbApplet.setXML(x), xml);
    return true;
  }

  async getBase64() {
    await this.ensureConnected();
    return await this.page.evaluate(() => ggbApplet.getBase64());
  }

  // ── 文件输出 ──

  async save(path) {
    const b64 = await this.getBase64();
    if (!b64) throw new Error('getBase64 returned empty');
    const fs = require('fs');
    const pathModule = require('path');
    const absPath = pathModule.isAbsolute(path) ? path : pathModule.join(process.cwd(), path);
    const dir = pathModule.dirname(absPath);
    // Skip mkdir for drive roots (e.g. "G:\\" or "C:\\")
    if (dir !== absPath && dir !== pathModule.parse(absPath).root) {
      fs.mkdirSync(dir, { recursive: true });
    }
    fs.writeFileSync(absPath, Buffer.from(b64, 'base64'));
    return { saved: absPath, size: Buffer.byteLength(b64, 'base64') };
  }

  async exportPng(path, scale = 2) {
    await this.ensureConnected();
    const b64 = await this.page.evaluate((s) => ggbApplet.getPNGBase64(s), scale);
    if (!b64) throw new Error('getPNGBase64 returned empty');
    const fs = require('fs');
    const pathModule = require('path');
    const absPath = pathModule.isAbsolute(path) ? path : pathModule.join(process.cwd(), path);
    const dir = pathModule.dirname(absPath);
    // Skip mkdir for drive roots (e.g. "G:\\" or "C:\\")
    if (dir !== absPath && dir !== pathModule.parse(absPath).root) {
      fs.mkdirSync(dir, { recursive: true });
    }
    fs.writeFileSync(absPath, Buffer.from(b64, 'base64'));
    return { saved: absPath };
  }

  // ── 状态 ──

  async getStatus() {
    if (!this.connected) {
      try { await this.connect(); } catch (e) {
        return { connected: false, error: 'Not connected to geogebra.org/classic' };
      }
    }
    try {
      const title = await this.page.title();
      const objectCount = await this.page.evaluate(() =>
        ggbApplet.getAllObjectNames ? ggbApplet.getAllObjectNames().length : -1
      );
      return { connected: true, title, objectCount };
    } catch (e) {
      this.connected = false;
      return { connected: false, error: e.message };
    }
  }

  async getObjectNames() {
    await this.ensureConnected();
    return await this.page.evaluate(() => ggbApplet.getAllObjectNames());
  }

  // ── 视图 ──

  async setPerspective(perspective) {
    await this.ensureConnected();
    await this.page.evaluate((p) => ggbApplet.setPerspective(p), perspective);
    return true;
  }

  async resetView() {
    await this.ensureConnected();
    await this.page.evaluate(() => ggbApplet.reset());
    return true;
  }

  // ── 外观 ──

  async setColor(label, r, g, b) {
    await this.ensureConnected();
    await this.page.evaluate(
      (l, cr, cg, cb) => ggbApplet.setColor(l, cr, cg, cb),
      label, r, g, b
    );
    return true;
  }

  async setVisible(label, visible) {
    await this.ensureConnected();
    await this.page.evaluate((l, v) => ggbApplet.setVisible(l, v), label, visible);
    return true;
  }

  async setLabelVisible(label, visible) {
    await this.ensureConnected();
    await this.page.evaluate((l, v) => ggbApplet.setLabelVisible(l, v), label, visible);
    return true;
  }

  async setLineThickness(label, thickness) {
    await this.ensureConnected();
    await this.page.evaluate((l, t) => ggbApplet.setLineThickness(l, t), label, thickness);
    return true;
  }

  async setPointSize(label, size) {
    await this.ensureConnected();
    await this.page.evaluate((l, s) => ggbApplet.setPointSize(l, s), label, size);
    return true;
  }

  async setAnimating(label, animate) {
    await this.ensureConnected();
    await this.page.evaluate((l, a) => ggbApplet.setAnimating(l, a), label, animate);
    return true;
  }

  async setAnimationSpeed(label, speed) {
    await this.ensureConnected();
    await this.page.evaluate((l, s) => ggbApplet.setAnimationSpeed(l, s), label, speed);
    return true;
  }

  // ── 清理 ──

  async shutdown() {
    if (this.browser) {
      await this.browser.close();
      this.browser = null;
      this.page = null;
      this.connected = false;
    }
  }
}

module.exports = { GeoGebraController };
