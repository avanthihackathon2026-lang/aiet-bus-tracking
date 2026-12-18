/**
 * Tiny zero-dependency Chrome DevTools Protocol helper for local UI checks.
 * Uses the system Chrome in headless mode (no Playwright/Puppeteer install).
 *
 * Usage (library):
 *   import { openBrowser } from "./cdp.mjs";
 *   const browser = await openBrowser({ width: 1440, height: 900 });
 *   const page = await browser.newPage();
 *   await page.goto("http://localhost:3100/login");
 *   await page.screenshot("C:/.../login.png");
 *   await browser.close();
 */
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";

const CHROME_CANDIDATES = [
  process.env.CHROME_PATH,
  "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
  "/usr/bin/google-chrome",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
].filter(Boolean);

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

class CDP {
  constructor(wsUrl) {
    this.ws = new WebSocket(wsUrl);
    this.nextId = 1;
    this.pending = new Map();
    this.listeners = new Map();
    this.ready = new Promise((resolve, reject) => {
      this.ws.addEventListener("open", () => resolve());
      this.ws.addEventListener("error", (e) => reject(new Error("WebSocket error: " + (e?.message || "unknown"))));
    });
    this.ws.addEventListener("message", (event) => {
      const msg = JSON.parse(String(event.data));
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) reject(new Error(`${msg.error.message} (${msg.error.code})`));
        else resolve(msg.result);
      } else if (msg.method) {
        const handlers = this.listeners.get(msg.method) || [];
        for (const h of handlers) h(msg.params);
      }
    });
  }
  on(method, handler) {
    if (!this.listeners.has(method)) this.listeners.set(method, []);
    this.listeners.get(method).push(handler);
    return () => {
      const list = this.listeners.get(method) || [];
      const i = list.indexOf(handler);
      if (i >= 0) list.splice(i, 1);
    };
  }
  once(method, timeoutMs = 30000) {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        off();
        reject(new Error(`Timed out waiting for ${method}`));
      }, timeoutMs);
      const off = this.on(method, (params) => {
        clearTimeout(timer);
        off();
        resolve(params);
      });
    });
  }
  async send(method, params = {}) {
    await this.ready;
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }
  close() {
    try {
      this.ws.close();
    } catch {
      /* ignore */
    }
  }
}

async function fetchJson(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
  return res.json();
}

export async function openBrowser({ port = 9333, width = 1440, height = 900, chromePath } = {}) {
  const exe = chromePath || CHROME_CANDIDATES.find((p) => fs.existsSync(p));
  if (!exe) throw new Error("Chrome executable not found. Set CHROME_PATH.");
  const profileDir = fs.mkdtempSync(path.join(os.tmpdir(), "aiet-cdp-"));
  const child = spawn(
    exe,
    [
      "--headless=new",
      "--disable-gpu",
      "--hide-scrollbars",
      "--no-first-run",
      "--no-default-browser-check",
      "--disable-extensions",
      "--disable-background-networking",
      "--disable-background-timer-throttling",
      "--disable-backgrounding-occluded-windows",
      "--disable-renderer-backgrounding",
      "--mute-audio",
      `--window-size=${width},${height}`,
      `--remote-debugging-port=${port}`,
      `--user-data-dir=${profileDir}`,
      "about:blank",
    ],
    { stdio: "ignore" }
  );

  // Wait for the DevTools endpoint
  let version = null;
  for (let i = 0; i < 60; i++) {
    try {
      version = await fetchJson(`http://127.0.0.1:${port}/json/version`);
      break;
    } catch {
      await sleep(150);
    }
  }
  if (!version) {
    child.kill();
    throw new Error("Chrome DevTools endpoint did not start.");
  }

  // Create a target through the browser-level DevTools endpoint.
  async function browserSend(method, params = {}) {
    const versionInfo = await fetchJson(`http://127.0.0.1:${port}/json/version`);
    const ws = new CDP(versionInfo.webSocketDebuggerUrl);
    await ws.ready;
    try {
      return await ws.send(method, params);
    } finally {
      ws.close();
    }
  }

  const browser = {
    port,
    process: child,
    async newPage(targetUrl = "about:blank") {
      const target = await fetchJson(`http://127.0.0.1:${port}/json/new?${encodeURIComponent(targetUrl)}`, {
        method: "PUT",
      }).catch(async () => {
        // Fallback: create via browser-level target list
        const list = await fetchJson(`http://127.0.0.1:${port}/json/list`);
        return list.find((t) => t.type === "page");
      });
      return attachTarget(target);
    },
    /**
     * Open a page in its OWN window. Unlike /json/new tabs (which share sessionStorage in
     * headless Chrome), a separate window has tab-scoped sessionStorage while still sharing
     * localStorage + BroadcastChannel with the other pages — just like two real browser tabs.
     */
    async newWindowPage(targetUrl = "about:blank") {
      const { targetId } = await browserSend("Target.createTarget", {
        url: targetUrl,
        newWindow: true,
        background: false,
      });
      let target = null;
      for (let i = 0; i < 60; i++) {
        const list = await fetchJson(`http://127.0.0.1:${port}/json/list`);
        target = list.find((t) => t.id === targetId && t.webSocketDebuggerUrl);
        if (target) break;
        await sleep(100);
      }
      if (!target) throw new Error("newWindowPage: target did not appear");
      return attachTarget(target);
    },
    async close() {
      try {
        const versionInfo = await fetchJson(`http://127.0.0.1:${port}/json/version`);
        const ws = new CDP(versionInfo.webSocketDebuggerUrl);
        await ws.ready;
        await ws.send("Browser.close").catch(() => {});
        ws.close();
      } catch {
        /* ignore */
      }
      await sleep(300);
      try {
        child.kill();
      } catch {
        /* ignore */
      }
      await sleep(200);
      try {
        fs.rmSync(profileDir, { recursive: true, force: true });
      } catch {
        /* ignore */
      }
    },
  };

  async function attachTarget(target) {
    const cdp = new CDP(target.webSocketDebuggerUrl);
      await cdp.ready;
      await cdp.send("Page.enable");
      await cdp.send("Runtime.enable");
      await cdp.send("Log.enable");
      const logs = [];
      cdp.on("Runtime.exceptionThrown", (p) => {
        logs.push({ type: "exception", text: p.exceptionDetails?.exception?.description || p.exceptionDetails?.text });
      });
      cdp.on("Runtime.consoleAPICalled", (p) => {
        if (p.type === "error" || p.type === "warning") {
          logs.push({ type: p.type, text: (p.args || []).map((a) => a.value ?? a.description ?? "").join(" ") });
        }
      });

      const page = {
        cdp,
        logs,
        async setViewport(w, h, { mobile = false, deviceScaleFactor = 1 } = {}) {
          await cdp.send("Emulation.setDeviceMetricsOverride", {
            width: w,
            height: h,
            deviceScaleFactor,
            mobile,
          });
          await sleep(120);
        },
        async goto(url, { waitMs = 600, timeout = 30000 } = {}) {
          const loaded = cdp.once("Page.loadEventFired", timeout).catch(() => null);
          await cdp.send("Page.navigate", { url });
          await loaded;
          await sleep(waitMs);
        },
        async reload({ waitMs = 600 } = {}) {
          const loaded = cdp.once("Page.loadEventFired").catch(() => null);
          await cdp.send("Page.reload");
          await loaded;
          await sleep(waitMs);
        },
        async eval(expression) {
          const res = await cdp.send("Runtime.evaluate", {
            expression,
            awaitPromise: true,
            returnByValue: true,
            userGesture: true,
          });
          if (res.exceptionDetails) {
            throw new Error(res.exceptionDetails.exception?.description || res.exceptionDetails.text || "Evaluation failed");
          }
          return res.result?.value;
        },
        async screenshot(file, { fullPage = false } = {}) {
          const params = { format: "png", captureBeyondViewport: fullPage };
          if (fullPage) {
            const metrics = await cdp.send("Page.getLayoutMetrics");
            const size = metrics.cssContentSize || metrics.contentSize;
            params.clip = { x: 0, y: 0, width: size.width, height: size.height, scale: 1 };
          }
          const { data } = await cdp.send("Page.captureScreenshot", params);
          fs.mkdirSync(path.dirname(file), { recursive: true });
          fs.writeFileSync(file, Buffer.from(data, "base64"));
          return file;
        },
        async waitFor(fnExpression, { timeout = 15000, interval = 150 } = {}) {
          const start = Date.now();
          while (Date.now() - start < timeout) {
            try {
              const ok = await page.eval(`Boolean(${fnExpression})`);
              if (ok) return true;
            } catch {
              /* keep polling */
            }
            await sleep(interval);
          }
          throw new Error(`waitFor timed out: ${fnExpression}`);
        },
        /** Click the first element matching a CSS selector (via real DOM click). */
        async click(selector) {
          const ok = await page.eval(`(() => {
            const el = document.querySelector(${JSON.stringify(selector)});
            if (!el) return false;
            el.scrollIntoView({ block: "center" });
            el.click();
            return true;
          })()`);
          if (!ok) throw new Error(`click: selector not found: ${selector}`);
          await sleep(120);
        },
        /** Click an element by its visible text content. */
        async clickText(text, tag = "*") {
          const ok = await page.eval(`(() => {
            const els = Array.from(document.querySelectorAll(${JSON.stringify(tag)}));
            const el = els.find((e) => (e.innerText || e.textContent || "").trim() === ${JSON.stringify(text)})
              || els.find((e) => (e.innerText || e.textContent || "").trim().includes(${JSON.stringify(text)}));
            if (!el) return false;
            el.scrollIntoView({ block: "center" });
            el.click();
            return true;
          })()`);
          if (!ok) throw new Error(`clickText: element not found: ${text}`);
          await sleep(120);
        },
        /** Fill an input/select using the native value setter so React picks it up. */
        async fill(selector, value) {
          const ok = await page.eval(`(() => {
            const el = document.querySelector(${JSON.stringify(selector)});
            if (!el) return false;
            const proto = el.tagName === "TEXTAREA" ? window.HTMLTextAreaElement.prototype
              : el.tagName === "SELECT" ? window.HTMLSelectElement.prototype
              : window.HTMLInputElement.prototype;
            const setter = Object.getOwnPropertyDescriptor(proto, "value").set;
            setter.call(el, ${JSON.stringify(value)});
            el.dispatchEvent(new Event("input", { bubbles: true }));
            el.dispatchEvent(new Event("change", { bubbles: true }));
            return true;
          })()`);
          if (!ok) throw new Error(`fill: selector not found: ${selector}`);
          await sleep(100);
        },
        async pressKey(key, code = key, keyCode = 0) {
          await cdp.send("Input.dispatchKeyEvent", { type: "keyDown", key, code, windowsVirtualKeyCode: keyCode });
          await cdp.send("Input.dispatchKeyEvent", { type: "keyUp", key, code, windowsVirtualKeyCode: keyCode });
          await sleep(80);
        },
      async close() {
        cdp.close();
        await fetch(`http://127.0.0.1:${port}/json/close/${target.id}`).catch(() => {});
      },
    };
    return page;
  }

  return browser;
}

export { sleep };
