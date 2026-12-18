import { openBrowser, sleep } from "../cdp.mjs";
import { readRtdb, removeRtdb, closeRtdb } from "./rtdb.mjs";

const OUT = "C:/Users/venka/AppData/Local/Temp/opencode";
const BASE = process.env.BASE_URL || "http://localhost:3100";

const browser = await openBrowser({ width: 1440, height: 900 });
try {
  const page = await browser.newPage();
  await page.setViewport(1440, 900);
  await page.goto(`${BASE}/login`, { waitMs: 1200 });
  await page.fill("#login-email", "bus01@aietbustracking.app");
  await page.fill("#login-password", "AietBus@2026");
  await page.click('button[type="submit"]');
  await page.waitFor(`location.pathname === "/bus"`, { timeout: 20000 });
  await page.waitFor(`document.querySelector("h1") && document.body.innerText.includes("Final Student List")`, { timeout: 20000 });
  await sleep(3500);
  await page.screenshot(`${OUT}/bus-desktop-idle.png`);

  const info = await page.eval(`(() => ({
    title: document.title,
    path: location.pathname,
    h1: document.querySelector("h1")?.textContent,
    markers: document.querySelectorAll(".bus-marker").length,
    stopPins: document.querySelectorAll(".stop-pin").length,
    routePaths: document.querySelectorAll(".leaflet-overlay-pane path").length,
    tiles: document.querySelectorAll(".leaflet-tile-loaded").length,
    students: document.querySelectorAll('ul li').length,
    callBtns: document.querySelectorAll('a[href^="tel:"]').length,
    docScroll: [document.documentElement.scrollWidth, document.documentElement.scrollHeight],
    viewport: [innerWidth, innerHeight],
    overflowX: document.documentElement.scrollWidth > innerWidth,
    pill: document.querySelector('[role="status"]')?.innerText,
    mapRect: (() => { const r = document.querySelector(".leaflet-container")?.getBoundingClientRect(); return r ? [Math.round(r.width), Math.round(r.height)] : null; })(),
  }))()`);
  console.log("idle:", JSON.stringify(info, null, 2));

  // Start demo drive
  await page.clickText("Demo drive", "button");
  await sleep(7500);
  await page.screenshot(`${OUT}/bus-desktop-demo.png`);
  const demo = await page.eval(`(() => ({
    pill: document.querySelector('[role="status"]')?.innerText,
    progress: document.querySelector('[role="progressbar"]')?.getAttribute("aria-valuenow"),
    buttons: Array.from(document.querySelectorAll("button")).map(b => b.innerText.trim()).filter(Boolean).slice(0, 12),
    markerClass: document.querySelector(".bus-marker")?.className,
    markerTransform: document.querySelector(".bus-marker")?.parentElement?.style.transform || null,
    alerts: Array.from(document.querySelectorAll('[role="alert"]')).map(a => a.innerText.trim()),
  }))()`);
  const demoFrame = await readRtdb("live_buses/bus-01");
  console.log("demo:", JSON.stringify({ ...demo, rtdb: demoFrame }, null, 2));

  // Open a stop pin popup
  const stopClick = await page.eval(`(() => {
    const pins = Array.from(document.querySelectorAll(".stop-pin"));
    const pin = pins[3];
    if (!pin) return false;
    pin.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    return true;
  })()`);
  await sleep(900);
  if (stopClick) {
    await page.screenshot(`${OUT}/bus-desktop-stop-popup.png`);
    const pop = await page.eval(`(() => {
      const p = document.querySelector(".leaflet-popup-content");
      return p ? { text: p.innerText.replace(/\\n+/g, " | ").slice(0, 400), calls: p.querySelectorAll('a[href^="tel:"]').length } : null;
    })()`);
    console.log("stop popup:", JSON.stringify(pop));
  }

  console.log("logs:", JSON.stringify(page.logs.slice(0, 10)));
} finally {
  await browser.close();
  await removeRtdb("live_buses/bus-01").catch(() => {});
  await closeRtdb();
}
