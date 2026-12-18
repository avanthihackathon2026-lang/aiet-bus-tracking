import { openBrowser, sleep } from "../cdp.mjs";
import { readRtdb, updateRtdb, removeRtdb, closeRtdb } from "./rtdb.mjs";

const OUT = "C:/Users/venka/AppData/Local/Temp/opencode";
const BASE = process.env.BASE_URL || "http://localhost:3100";

async function login(page, email, password, expectedPath) {
  await page.goto(`${BASE}/login`, { waitMs: 1000 });
  // CDP-created tabs clone the opener's sessionStorage; clear it so this tab signs in fresh.
  const hasForm = await page.eval(`Boolean(document.querySelector("#login-email"))`);
  if (!hasForm) {
    await page.eval(`sessionStorage.clear()`);
    await page.goto(`${BASE}/login`, { waitMs: 1200 });
  }
  await page.fill("#login-email", email);
  await page.fill("#login-password", password);
  await page.click('button[type="submit"]');
  await page.waitFor(`location.pathname === ${JSON.stringify(expectedPath)}`, { timeout: 20000 });
}

const browser = await openBrowser({ width: 1440, height: 900 });
try {
  await removeRtdb("live_buses/bus-04");
  // ── Driver tab (bus04) ──────────────────────────────────────
  const driver = await browser.newPage();
  await driver.setViewport(1440, 900);
  await login(driver, "bus04@aietbustracking.app", "AietBus@2026", "/bus");
  await driver.waitFor(`document.body.innerText.includes("Final Student List")`, { timeout: 20000 });

  // ── Student tab (student04) — separate window = own tab-scoped session ──
  const student = await browser.newWindowPage();
  await student.setViewport(1440, 900);
  await login(student, "student04@aietbustracking.app", "AietBus@2026", "/student");
  await student.waitFor(`document.querySelector("h1") && document.body.innerText.includes("Route stops")`, { timeout: 20000 });
  await sleep(3000);
  await student.screenshot(`${OUT}/student-desktop-idle.png`);

  const idle = await student.eval(`(() => ({
    title: document.title,
    path: location.pathname,
    h1: document.querySelector("h1")?.innerText,
    sub: document.querySelector("h1")?.nextElementSibling?.innerText,
    badges: Array.from(document.querySelectorAll("section[aria-label='Live arrival estimate'] .badge")).map(b => b.innerText.trim()),
    markers: document.querySelectorAll(".bus-marker").length,
    stopPins: document.querySelectorAll(".stop-pin").length,
    routePaths: document.querySelectorAll(".leaflet-overlay-pane path").length,
    yourStop: Array.from(document.querySelectorAll("li")).filter(li => li.innerText.includes("Your stop")).map(li => li.innerText.replace(/\\s+/g, " ").trim()),
    stopsCount: document.querySelectorAll("ol li").length,
    callHref: document.querySelector('a[href^="tel:"]')?.getAttribute("href"),
    overflowX: document.documentElement.scrollWidth > innerWidth,
    docH: document.documentElement.scrollHeight,
    mapRect: (() => { const r = document.querySelector(".leaflet-container")?.getBoundingClientRect(); return r ? [Math.round(r.width), Math.round(r.height)] : null; })(),
  }))()`);
  console.log("idle:", JSON.stringify(idle, null, 2));

  // ── Start demo drive on the driver tab ─────────────────────
  await driver.clickText("Demo drive", "button");
  await sleep(9000);

  const live = await student.eval(`(() => {
    const marker = document.querySelector(".bus-marker");
    return {
      h1: document.querySelector("h1")?.innerText,
      sub: document.querySelector("h1")?.nextElementSibling?.innerText,
      rail: document.querySelector('[role="progressbar"]')?.getAttribute("aria-valuenow"),
      badges: Array.from(document.querySelectorAll("section[aria-label='Live arrival estimate'] .badge, section[aria-label='Live arrival estimate'] span")).map(b => b.innerText.trim()).filter(t => t === "Live now" || t === "Demo drive"),
      meta: Array.from(document.querySelectorAll("p")).map(p => p.innerText).find(t => t.includes("% of the way")),
      markerClass: marker?.className,
      markerTransform: marker?.parentElement?.style.transform || null,
      markers: document.querySelectorAll(".bus-marker").length,
      callHref: document.querySelector('a[href^="tel:"]')?.getAttribute("href"),
    };
  })()`);
  const liveFrame = await readRtdb("live_buses/bus-04");
  live.rtdb = liveFrame;
  console.log("live:", JSON.stringify(live, null, 2));
  await student.screenshot(`${OUT}/student-desktop-live.png`);

  // wait one more tick and verify ETA/marker updates arrive
  await sleep(6500);
  const live2 = await student.eval(`(() => {
    const marker = document.querySelector(".bus-marker");
    return {
      h1: document.querySelector("h1")?.innerText,
      rail: document.querySelector('[role="progressbar"]')?.getAttribute("aria-valuenow"),
      markerTransform: marker?.parentElement?.style.transform || null,
    };
  })()`);
  const liveFrame2 = await readRtdb("live_buses/bus-04");
  live2.rtdb = liveFrame2;
  console.log("live+6.5s:", JSON.stringify(live2, null, 2));
  const moved =
    live.markerTransform !== live2.markerTransform ||
    liveFrame?.lat !== liveFrame2?.lat ||
    liveFrame?.lng !== liveFrame2?.lng;
  console.log("bus moved & student updated in real time:", moved);

  // open own stop pin popup to check "Your boarding stop" note
  const pinIdx = await student.eval(`(() => {
    const pins = Array.from(document.querySelectorAll(".stop-pin"));
    const idx = pins.findIndex(p => p.classList.contains("is-you"));
    return idx;
  })()`);
  console.log("own stop pin index:", pinIdx);
  if (pinIdx >= 0) {
    await student.eval(`(() => {
      const pins = Array.from(document.querySelectorAll(".stop-pin"));
      pins[${pinIdx}].dispatchEvent(new MouseEvent("click", { bubbles: true }));
    })()`);
    await sleep(800);
    const pop = await student.eval(`(() => {
      const p = document.querySelector(".leaflet-popup-content");
      return p ? p.innerText.replace(/\\n+/g, " | ").slice(0, 300) : null;
    })()`);
    console.log("own stop popup:", JSON.stringify(pop));
    await student.screenshot(`${OUT}/student-desktop-own-stop.png`);
    // close popup
    await student.eval(`document.querySelector(".leaflet-popup-close-button")?.click()`);
    await sleep(300);
  }

  // ── All buses view ──────────────────────────────────────────
  await student.clickText("All buses", "button");
  await sleep(2600);
  await student.screenshot(`${OUT}/student-desktop-all.png`);
  const all = await student.eval(`(() => ({
    cardTitle: document.querySelector("section[aria-label='Live bus map'] h2")?.innerText,
    markers: document.querySelectorAll(".bus-marker").length,
    chips: Array.from(document.querySelectorAll('[role="group"][aria-label="Highlight a bus route"] button')).map(b => b.innerText.replace(/\\s+/g, " ").trim()),
    activeChip: document.querySelector('[aria-label="Highlight a bus route"] button[aria-pressed="true"]')?.innerText.replace(/\\s+/g, " ").trim(),
    ownMarker: document.querySelectorAll(".bus-marker.is-me").length,
    selectedMarker: document.querySelectorAll(".bus-marker.is-selected").length,
    stopPins: document.querySelectorAll(".stop-pin").length,
    routePaths: document.querySelectorAll(".leaflet-overlay-pane path").length,
    overflowX: document.documentElement.scrollWidth > innerWidth,
  }))()`);
  console.log("all view:", JSON.stringify(all, null, 2));

  // select AIET-01 chip
  await student.clickText("AIET-01", "button");
  await sleep(2400);
  await student.screenshot(`${OUT}/student-desktop-all-selected.png`);
  const sel = await student.eval(`(() => ({
    activeChip: document.querySelector('[aria-label="Highlight a bus route"] button[aria-pressed="true"]')?.innerText.replace(/\\s+/g, " ").trim(),
    selectedMarker: document.querySelector(".bus-marker.is-selected .bus-marker-tag")?.innerText,
    stopPins: document.querySelectorAll(".stop-pin").length,
    yourStopPins: document.querySelectorAll(".stop-pin.is-you").length,
    ownMarker: document.querySelector(".bus-marker.is-me .bus-marker-tag")?.innerText,
  }))()`);
  console.log("all view selected AIET-01:", JSON.stringify(sel, null, 2));

  // switch back to My bus
  await student.clickText("My bus", "button");
  await sleep(1600);
  const back = await student.eval(`(() => ({
    markers: document.querySelectorAll(".bus-marker").length,
    chips: document.querySelectorAll('[aria-label="Highlight a bus route"] button').length,
    yourStopPins: document.querySelectorAll(".stop-pin.is-you").length,
  }))()`);
  console.log("back to mine:", JSON.stringify(back));

  // ── End trip from driver tab → student sees ended state ────
  await driver.clickText("End Trip", "button");
  await sleep(1800);
  const ended = await student.eval(`(() => ({
    h1: document.querySelector("h1")?.innerText,
    sub: document.querySelector("h1")?.nextElementSibling?.innerText,
    badges: Array.from(document.querySelectorAll("section[aria-label='Live arrival estimate'] .badge")).map(b => b.innerText.trim()),
    markerClass: document.querySelector(".bus-marker")?.className,
  }))()`);
  ended.rtdb = await readRtdb("live_buses/bus-04");
  console.log("ended:", JSON.stringify(ended, null, 2));
  await student.screenshot(`${OUT}/student-desktop-ended.png`);

  // ── Stale state test: driver starts demo, then End Trip, then age a live frame ──
  await driver.clickText("Demo drive", "button");
  await sleep(4000);
  await driver.clickText("End Trip", "button");
  await sleep(700);
  // Re-age a live frame directly in RTDB (service account bypasses rules) to hit the stale branch cleanly.
  await updateRtdb("live_buses/bus-04", { isLive: true, updatedAt: Date.now() - 45000 });
  await sleep(1800);
  const stale = await student.eval(`(() => ({
    h1: document.querySelector("h1")?.innerText,
    sub: document.querySelector("h1")?.nextElementSibling?.innerText,
    badges: Array.from(document.querySelectorAll("section[aria-label='Live arrival estimate'] .badge")).map(b => b.innerText.trim()),
    markerClass: document.querySelector(".bus-marker")?.className,
  }))()`);
  stale.rtdb = await readRtdb("live_buses/bus-04");
  console.log("stale:", JSON.stringify(stale, null, 2));
  await student.screenshot(`${OUT}/student-desktop-stale.png`);

  console.log("student logs:", JSON.stringify(student.logs.slice(0, 6)));
  console.log("driver logs:", JSON.stringify(driver.logs.slice(0, 6)));
} finally {
  await browser.close();
  await removeRtdb("live_buses/bus-04").catch(() => {});
  await closeRtdb();
}
