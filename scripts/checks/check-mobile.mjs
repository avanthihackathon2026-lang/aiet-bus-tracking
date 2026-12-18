import { openBrowser, sleep } from "../cdp.mjs";
import { removeRtdb, closeRtdb } from "./rtdb.mjs";

const OUT = "C:/Users/venka/AppData/Local/Temp/opencode";
const BASE = process.env.BASE_URL || "http://localhost:3100";

async function login(page, email, expectedPath) {
  await page.goto(`${BASE}/login`, { waitMs: 1000 });
  await page.fill("#login-email", email);
  await page.fill("#login-password", "AietBus@2026");
  await page.click('button[type="submit"]');
  await page.waitFor(`location.pathname === ${JSON.stringify(expectedPath)}`, { timeout: 20000 });
  await page.waitFor(`document.querySelectorAll(".bus-marker").length > 0`, { timeout: 20000 });
}

const chrome = `(() => {
  const nav = document.querySelector(".app-bottom-nav");
  const links = Array.from(document.querySelectorAll(".app-bottom-link"));
  const rectOf = (el) => { if (!el) return null; const r = el.getBoundingClientRect(); return [Math.round(r.width), Math.round(r.height), Math.round(r.top), Math.round(r.bottom)]; };
  return {
    overflowX: document.documentElement.scrollWidth > innerWidth,
    scrollW: document.documentElement.scrollWidth,
    innerW: innerWidth,
    docH: document.documentElement.scrollHeight,
    navVisible: nav ? nav.getBoundingClientRect().height > 0 : false,
    navLinks: links.map(a => a.innerText.trim()),
    navActive: document.querySelector(".app-bottom-link[aria-current='page']")?.innerText.trim(),
    navLinkRects: links.map(a => rectOf(a)),
    topNavVisible: (() => { const n = document.querySelector(".app-nav"); return n ? getComputedStyle(n).display !== "none" && n.getBoundingClientRect().width > 0 : null; })(),
    signoutRect: rectOf(document.querySelector(".app-signout")),
  };
})()`;

const browser = await openBrowser({ width: 390, height: 844 });
try {
  // ══ Student mobile (390×844) ════════════════════════════════
  const student = await browser.newWindowPage();
  await student.setViewport(390, 844, { mobile: true, deviceScaleFactor: 2 });
  await login(student, "student04@aietbustracking.app", "/student");
  await sleep(2600);

  const sIdle = await student.eval(`(() => {
    const hero = document.querySelector('section[aria-label="Live arrival estimate"]');
    const mapCard = document.querySelector('section[aria-label="Live bus map"]');
    const routeCard = document.querySelector('section[aria-label="Your route and stops"]');
    const toggle = document.querySelector('[aria-label="Choose which buses to show on the map"]');
    const r = (el) => { if (!el) return null; const b = el.getBoundingClientRect(); return [Math.round(b.width), Math.round(b.height), Math.round(b.top), Math.round(b.bottom)]; };
    return {
      chrome: ${chrome},
      h1: hero?.querySelector("h1")?.innerText,
      heroRect: r(hero),
      heroCallRect: r(hero?.querySelector('a[href^="tel:"]')),
      toggleRect: r(toggle),
      toggleButtons: Array.from(toggle?.querySelectorAll("button") || []).map(b => [b.innerText.trim(), b.getAttribute("aria-pressed"), Math.round(b.getBoundingClientRect().height)]),
      mapCardRect: r(mapCard),
      mapRect: r(document.querySelector(".leaflet-container")),
      routeCardRect: r(routeCard),
      routeTop: routeCard ? Math.round(routeCard.getBoundingClientRect().top) : null,
      markers: document.querySelectorAll(".bus-marker").length,
      stopPins: document.querySelectorAll(".stop-pin").length,
      yourStopPins: document.querySelectorAll(".stop-pin.is-you").length,
      stopsList: document.querySelectorAll('section[aria-label="Your route and stops"] ol li').length,
    };
  })()`);
  console.log("STUDENT mobile idle:", JSON.stringify(sIdle, null, 2));
  await student.screenshot(`${OUT}/student-mobile-idle.png`);
  await student.screenshot(`${OUT}/student-mobile-idle-full.png`, { fullPage: true });

  // Scroll to map card and capture it in view
  await student.eval(`document.querySelector('section[aria-label="Live bus map"]')?.scrollIntoView({ block: "start" })`);
  await sleep(600);
  await student.screenshot(`${OUT}/student-mobile-map.png`);

  // Switch to All buses
  await student.eval(`(() => {
    const btn = Array.from(document.querySelectorAll('[aria-label="Choose which buses to show on the map"] button')).find(b => b.innerText.includes("All buses"));
    btn?.click();
  })()`);
  await sleep(2600);
  const sAll = await student.eval(`(() => ({
    overflowX: document.documentElement.scrollWidth > innerWidth,
    cardTitle: document.querySelector('section[aria-label="Live bus map"] h2')?.innerText,
    strip: (() => { const s = document.querySelector('[aria-label="Highlight a bus route"]'); if (!s) return null; const r = s.getBoundingClientRect(); return { rect: [Math.round(r.width), Math.round(r.height)], scrollW: s.scrollWidth, clientW: s.clientWidth }; })(),
    chips: document.querySelectorAll('[aria-label="Highlight a bus route"] button').length,
    activeChip: document.querySelector('[aria-label="Highlight a bus route"] button[aria-pressed="true"]')?.innerText.replace(/\\s+/g, " ").trim(),
    markers: document.querySelectorAll(".bus-marker").length,
    mapRect: (() => { const r = document.querySelector(".leaflet-container")?.getBoundingClientRect(); return r ? [Math.round(r.width), Math.round(r.height)] : null; })(),
  }))()`);
  console.log("STUDENT mobile all buses:", JSON.stringify(sAll, null, 2));
  await student.eval(`window.scrollTo(0, 0)`);
  await sleep(400);
  await student.screenshot(`${OUT}/student-mobile-all.png`, { fullPage: true });

  // ══ Driver mobile (390×844) ════════════════════════════════
  const driver = await browser.newWindowPage();
  await driver.setViewport(390, 844, { mobile: true, deviceScaleFactor: 2 });
  await login(driver, "bus01@aietbustracking.app", "/bus");
  await sleep(2600);

  const bMap = await driver.eval(`(() => {
    const bar = document.querySelector('section[aria-label="Trip controls"]');
    const mapCard = document.querySelector('section[aria-label="Live map"]');
    const listCard = document.querySelector('section[aria-label="Final student list"]');
    const tabs = document.querySelector('[aria-label="Switch between map and student list"]');
    const r = (el) => { if (!el) return null; const b = el.getBoundingClientRect(); return [Math.round(b.width), Math.round(b.height), Math.round(b.top), Math.round(b.bottom)]; };
    const actionBtns = Array.from(bar?.querySelectorAll("button") || []).map(b => ({ text: b.innerText.replace(/\\s+/g, " ").trim().slice(0, 28), rect: r(b) }));
    return {
      chrome: ${chrome},
      h1: bar?.querySelector("h1")?.innerText,
      barRect: r(bar),
      actionBtns,
      tabsDisplay: tabs ? getComputedStyle(tabs).display : null,
      tabsRect: r(tabs),
      mapCardDisplay: mapCard ? getComputedStyle(mapCard).display : null,
      mapCardRect: r(mapCard),
      mapRect: r(document.querySelector(".leaflet-container")),
      listCardDisplay: listCard ? getComputedStyle(listCard).display : null,
      markers: document.querySelectorAll(".bus-marker").length,
      stopPins: document.querySelectorAll(".stop-pin").length,
    };
  })()`);
  console.log("DRIVER mobile map tab:", JSON.stringify(bMap, null, 2));
  await driver.screenshot(`${OUT}/bus-mobile-map.png`);
  await driver.screenshot(`${OUT}/bus-mobile-map-full.png`, { fullPage: true });

  // Switch to student list tab
  await driver.eval(`(() => {
    const btn = Array.from(document.querySelectorAll('[aria-label="Switch between map and student list"] button')).find(b => b.innerText.includes("Student"));
    btn?.click();
  })()`);
  await sleep(1000);
  const bList = await driver.eval(`(() => {
    const mapCard = document.querySelector('section[aria-label="Live map"]');
    const listCard = document.querySelector('section[aria-label="Final student list"]');
    const r = (el) => { if (!el) return null; const b = el.getBoundingClientRect(); return [Math.round(b.width), Math.round(b.height), Math.round(b.top), Math.round(b.bottom)]; };
    const callBtns = Array.from(listCard?.querySelectorAll('a[href^="tel:"]') || []);
    return {
      overflowX: document.documentElement.scrollWidth > innerWidth,
      mapCardDisplay: mapCard ? getComputedStyle(mapCard).display : null,
      listCardDisplay: listCard ? getComputedStyle(listCard).display : null,
      listCardRect: r(listCard),
      searchRect: r(listCard?.querySelector('input')),
      stopGroups: listCard?.querySelectorAll("ul").length,
      students: listCard?.querySelectorAll("ul li").length,
      callBtns: callBtns.length,
      callBtnRects: callBtns.slice(0, 3).map(b => r(b)),
      docH: document.documentElement.scrollHeight,
    };
  })()`);
  console.log("DRIVER mobile list tab:", JSON.stringify(bList, null, 2));
  await driver.eval(`window.scrollTo(0, 400)`);
  await sleep(500);
  await driver.screenshot(`${OUT}/bus-mobile-list.png`);
  await driver.screenshot(`${OUT}/bus-mobile-list-full.png`, { fullPage: true });

  // Start demo drive from mobile list tab (control bar lives above tabs)
  await driver.eval(`window.scrollTo(0, 0)`);
  await sleep(300);
  await driver.eval(`(() => {
    const btn = Array.from(document.querySelectorAll('section[aria-label="Trip controls"] button')).find(b => b.innerText.includes("Demo drive"));
    btn?.click();
  })()`);
  await sleep(3600);
  // Go back to map tab to see the live marker
  await driver.eval(`(() => {
    const btn = Array.from(document.querySelectorAll('[aria-label="Switch between map and student list"] button')).find(b => b.innerText.includes("Live map"));
    btn?.click();
  })()`);
  await sleep(1200);
  const bLive = await driver.eval(`(() => ({
    pill: document.querySelector('[role="status"]')?.innerText.replace(/\\s+/g, " ").trim(),
    overflowX: document.documentElement.scrollWidth > innerWidth,
    markerClass: document.querySelector(".bus-marker")?.className,
    mapCardDisplay: getComputedStyle(document.querySelector('section[aria-label="Live map"]')).display,
    listCardDisplay: getComputedStyle(document.querySelector('section[aria-label="Final student list"]')).display,
    activeTab: Array.from(document.querySelectorAll('[aria-label="Switch between map and student list"] button')).find(b => b.getAttribute("aria-pressed") === "true")?.innerText.trim(),
    alerts: Array.from(document.querySelectorAll('[role="alert"]')).map(a => a.innerText.trim().slice(0, 120)),
  }))()`);
  console.log("DRIVER mobile demo live:", JSON.stringify(bLive, null, 2));
  await driver.eval(`window.scrollTo(0, 0)`);
  await sleep(300);
  await driver.screenshot(`${OUT}/bus-mobile-live.png`);
  await driver.screenshot(`${OUT}/bus-mobile-live-full.png`, { fullPage: true });
  // End the trip so telemetry leaves a clean ended state
  await driver.eval(`(() => {
    const btn = Array.from(document.querySelectorAll('section[aria-label="Trip controls"] button')).find(b => b.innerText.includes("End Trip"));
    btn?.click();
  })()`);
  await sleep(1600);

  console.log("student logs:", JSON.stringify(student.logs.slice(0, 8)));
  console.log("driver logs:", JSON.stringify(driver.logs.slice(0, 8)));
} finally {
  await browser.close();
  await removeRtdb("live_buses/bus-01").catch(() => {});
  await closeRtdb();
}
