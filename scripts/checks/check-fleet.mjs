import { openBrowser, sleep } from "../cdp.mjs";
import { updateRtdb, removeRtdb, closeRtdb } from "./rtdb.mjs";

const OUT = "C:/Users/venka/AppData/Local/Temp/opencode";
const BASE = process.env.BASE_URL || "http://localhost:3100";

async function login(page, email, expectedPath) {
  await page.goto(`${BASE}/login`, { waitMs: 1000 });
  await page.fill("#login-email", email);
  await page.fill("#login-password", "AietBus@2026");
  await page.click('button[type="submit"]');
  await page.waitFor(`location.pathname === ${JSON.stringify(expectedPath)}`, { timeout: 20000 });
}

const snapshot = `(() => {
  const detail = document.querySelector('section[aria-label="Selected bus details"]');
  const rows = Array.from(document.querySelectorAll('section[aria-label="Buses in the fleet"] button'));
  const activeRow = rows.find(r => r.getAttribute('aria-pressed') === 'true');
  const kpis = Array.from(document.querySelectorAll('section[aria-label="Fleet summary"] > div')).map(k => ({
    v: k.querySelector('div div')?.innerText,
    label: k.querySelectorAll('div div')[1]?.innerText,
    sub: k.querySelectorAll('div div')[2]?.innerText,
  }));
  return {
    path: location.pathname,
    title: document.title,
    kpis,
    headBadge: document.querySelector('header .badge')?.innerText,
    rowsCount: rows.length,
    firstRow: rows[0]?.innerText.replace(/\\s+/g, ' ').trim(),
    activeRow: activeRow?.innerText.replace(/\\s+/g, ' ').trim(),
    yourBusTags: rows.filter(r => r.innerText.includes('YOUR BUS')).map(r => r.querySelector('span span')?.innerText),
    detailTitle: detail?.querySelector('h3')?.innerText,
    detailBadges: Array.from(detail?.querySelectorAll('.badge') || []).map(b => b.innerText.trim()),
    detailRoute: detail?.querySelector('h3')?.closest('div')?.parentElement?.querySelector('p')?.innerText,
    detailStatus: detail?.querySelector('p[class*="statusNote"]')?.innerText.replace(/\\s+/g, ' ').trim(),
    detailDriver: detail?.querySelector('span[class*="driverName"]')?.innerText,
    callHref: detail?.querySelector('a[href^="tel:"]')?.getAttribute('href') || null,
    infoValues: Array.from(detail?.querySelectorAll('div[class*="infoValue"]') || []).map(d => d.innerText),
    stopsCount: detail?.querySelectorAll('ol li').length,
    yourStop: Array.from(detail?.querySelectorAll('ol li') || []).filter(li => li.innerText.includes('Your stop')).map(li => li.innerText.replace(/\\s+/g, ' ').trim()),
    markers: document.querySelectorAll('.bus-marker').length,
    liveMarkers: document.querySelectorAll('.bus-marker.is-live').length,
    selectedMarker: document.querySelector('.bus-marker.is-selected .bus-marker-tag')?.innerText,
    selectedMarkerClass: document.querySelector('.bus-marker.is-selected')?.className,
    ownMarker: document.querySelector('.bus-marker.is-me .bus-marker-tag')?.innerText || null,
    stopPins: document.querySelectorAll('.stop-pin').length,
    yourStopPins: document.querySelectorAll('.stop-pin.is-you').length,
    routePaths: document.querySelectorAll('.leaflet-overlay-pane path').length,
    popup: document.querySelector('.leaflet-popup-content')?.innerText.replace(/\\n+/g, ' | ').slice(0, 400) || null,
    popupCount: document.querySelectorAll('.leaflet-popup').length,
    mapFoot: document.querySelector('section[aria-label="Fleet live map"] div[class*="mapFoot"]')?.innerText.replace(/\\s+/g, ' ').trim(),
    overflowX: document.documentElement.scrollWidth > innerWidth,
    docH: document.documentElement.scrollHeight,
  };
})()`;

const browser = await openBrowser({ width: 1440, height: 900 });
try {
  await removeRtdb("live_buses/bus-04");
  // ── 1. Student opens Fleet Map via the top nav ─────────────
  const student = await browser.newPage();
  await student.setViewport(1440, 900);
  await login(student, "student04@aietbustracking.app", "/student");
  await student.waitFor(`document.body.innerText.includes("Route stops")`, { timeout: 20000 });
  await student.click('a[href="/fleet"]');
  await student.waitFor(`location.pathname === "/fleet" && document.querySelectorAll(".bus-marker").length > 0 && document.querySelectorAll("h3").length > 0`, { timeout: 25000 });
  await sleep(3200);
  const idle = await student.eval(snapshot);
  console.log("student /fleet (idle):", JSON.stringify(idle, null, 2));
  await student.screenshot(`${OUT}/fleet-student-desktop-idle.png`);

  // Laptop size 1366×768: should fit without page scrolling
  await student.setViewport(1366, 768);
  await sleep(1500);
  const laptop = await student.eval(`(() => {
    const card = document.querySelector('section[aria-label="Fleet live map"]')?.getBoundingClientRect();
    const list = document.querySelector('section[aria-label="Buses in the fleet"]')?.getBoundingClientRect();
    const detail = document.querySelector('section[aria-label="Selected bus details"]')?.getBoundingClientRect();
    return {
      overflowX: document.documentElement.scrollWidth > innerWidth,
      docH: document.documentElement.scrollHeight,
      innerH: innerHeight,
      mapCard: card ? [Math.round(card.width), Math.round(card.height), Math.round(card.bottom)] : null,
      listH: list ? Math.round(list.height) : null,
      detailH: detail ? Math.round(detail.height) : null,
      visibleStopRows: (() => {
        const d = document.querySelector('section[aria-label="Selected bus details"]');
        const box = d?.querySelector('div[class*="detailScroll"]')?.getBoundingClientRect();
        if (!box) return null;
        return Array.from(d.querySelectorAll('ol li')).filter(li => {
          const r = li.getBoundingClientRect();
          return r.top >= box.top && r.bottom <= box.bottom;
        }).length;
      })(),
    };
  })()`);
  console.log("student /fleet laptop 1366×768:", JSON.stringify(laptop));
  await student.screenshot(`${OUT}/fleet-student-laptop-1366.png`);
  await student.setViewport(1440, 900);
  await sleep(1200);

  // ── 2. Boarding pin toggle: All buses ──────────────────────
  await student.clickText("All buses", "button");
  await sleep(1400);
  const allPins = await student.eval(snapshot);
  console.log("pin toggle → All buses:", JSON.stringify({ stopPins: allPins.stopPins, yourStopPins: allPins.yourStopPins, selectedMarker: allPins.selectedMarker }));
  await student.screenshot(`${OUT}/fleet-student-desktop-allpins.png`);
  await student.clickText("Selected bus", "button");
  await sleep(900);

  // ── 3. Select AIET-01 from the list ────────────────────────
  await student.eval(`(() => {
    const rows = Array.from(document.querySelectorAll('section[aria-label="Buses in the fleet"] button'));
    rows.find(r => r.innerText.includes("AIET-01"))?.click();
  })()`);
  await sleep(2600);
  const sel01 = await student.eval(snapshot);
  console.log("selected AIET-01:", JSON.stringify({ activeRow: sel01.activeRow, detailTitle: sel01.detailTitle, detailBadges: sel01.detailBadges, stopsCount: sel01.stopsCount, stopPins: sel01.stopPins, selectedMarker: sel01.selectedMarker, yourStopPins: sel01.yourStopPins, infoValues: sel01.infoValues }, null, 2));
  await student.screenshot(`${OUT}/fleet-student-desktop-selected01.png`);

  // ── 4. Click a DIFFERENT bus marker on the map → popup opens AND stays open ──
  const clickMarker = await student.eval(`(() => {
    const el = document.querySelector('.leaflet-marker-icon[title^="AIET-03"]');
    if (!el) return false;
    el.click();
    return true;
  })()`);
  console.log("clicked AIET-03 marker:", clickMarker);
  await sleep(1800);
  const markerSel = await student.eval(snapshot);
  console.log("after marker click:", JSON.stringify({ detailTitle: markerSel.detailTitle, detailBadges: markerSel.detailBadges, activeRow: markerSel.activeRow, stopPins: markerSel.stopPins, stopsCount: markerSel.stopsCount, selectedMarker: markerSel.selectedMarker, popupCount: markerSel.popupCount, popup: markerSel.popup }, null, 2));
  await student.screenshot(`${OUT}/fleet-student-desktop-marker-click.png`);

  // ── 5. Click a boarding pin (stop popup) ───────────────────
  await student.eval(`(() => {
    const pin = document.querySelector('.stop-pin');
    pin?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  })()`);
  await sleep(900);
  const pinPop = await student.eval(`(() => ({
    popup: document.querySelector('.leaflet-popup-content')?.innerText.replace(/\\n+/g, ' | ').slice(0, 300) || null,
    detailTitle: document.querySelector('section[aria-label="Selected bus details"] h3')?.innerText,
  }))()`);
  console.log("stop pin popup:", JSON.stringify(pinPop));
  await student.eval(`document.querySelector(".leaflet-popup-close-button")?.click()`);
  await sleep(300);

  // ── 6. Driver (bus04) starts a demo drive in its own window ──
  const driver = await browser.newWindowPage();
  await driver.setViewport(1440, 900);
  await login(driver, "bus04@aietbustracking.app", "/bus");
  await driver.waitFor(`document.body.innerText.includes("Final Student List")`, { timeout: 20000 });
  await driver.clickText("Demo drive", "button");
  await sleep(8000);

  // Select AIET-04 on the fleet map
  await student.eval(`(() => {
    const rows = Array.from(document.querySelectorAll('section[aria-label="Buses in the fleet"] button'));
    rows.find(r => r.innerText.includes("AIET-04"))?.click();
  })()`);
  await sleep(2400);
  const live1 = await student.eval(snapshot);
  console.log("live (bus04 demo):", JSON.stringify({ kpis: live1.kpis, headBadge: live1.headBadge, firstRow: live1.firstRow, activeRow: live1.activeRow, detailBadges: live1.detailBadges, detailStatus: live1.detailStatus, infoValues: live1.infoValues, liveMarkers: live1.liveMarkers, selectedMarkerClass: live1.selectedMarkerClass, mapFoot: live1.mapFoot }, null, 2));
  await student.screenshot(`${OUT}/fleet-student-desktop-live.png`);

  await sleep(6500);
  const live2 = await student.eval(snapshot);
  console.log("live +6.5s infoValues:", JSON.stringify(live2.infoValues), "status:", live2.detailStatus);
  console.log("to-campus km changed while moving:", live1.infoValues[1] !== live2.infoValues[1], `(${live1.infoValues[1]} → ${live2.infoValues[1]})`);

  // ── 7. Admin: default selects first live bus, no "Your bus" ──
  const admin = await browser.newWindowPage();
  await admin.setViewport(1440, 900);
  await login(admin, "admin@aietbustracking.app", "/drivers");
  await admin.goto(`${BASE}/fleet`, { waitMs: 1200 });
  await admin.waitFor(`document.querySelectorAll(".bus-marker").length > 0 && document.querySelectorAll("h3").length > 0`, { timeout: 25000 });
  await sleep(2600);
  const adminView = await admin.eval(snapshot);
  console.log("admin /fleet:", JSON.stringify({ kpis: adminView.kpis, firstRow: adminView.firstRow, detailTitle: adminView.detailTitle, detailBadges: adminView.detailBadges, yourBusTags: adminView.yourBusTags, yourStop: adminView.yourStop, selectedMarker: adminView.selectedMarker, ownMarker: adminView.ownMarker, stopsCount: adminView.stopsCount }, null, 2));
  await admin.screenshot(`${OUT}/fleet-admin-desktop.png`);

  // ── 7b. Driver ends the trip → admin sees "Trip ended" ─────
  await driver.clickText("End Trip", "button");
  await sleep(2000);
  const ended = await admin.eval(snapshot);
  console.log("admin after End Trip:", JSON.stringify({ kpis: ended.kpis.map(k => k.v.split("\\n").slice(0, 2).join(" ")), headBadge: ended.headBadge, firstRow: ended.firstRow, detailBadges: ended.detailBadges, detailStatus: ended.detailStatus, infoValues: ended.infoValues, selectedMarkerClass: ended.selectedMarkerClass, liveMarkers: ended.liveMarkers }, null, 2));
  await admin.screenshot(`${OUT}/fleet-admin-desktop-ended.png`);

  // ── 7c. Stale signal: age the live frame by 45s directly in RTDB ─────────────
  await updateRtdb("live_buses/bus-04", { isLive: true, updatedAt: Date.now() - 45000 });
  await sleep(1800);
  const stale = await admin.eval(snapshot);
  console.log("admin stale signal:", JSON.stringify({ kpis: stale.kpis.map(k => k.v.split("\\n").slice(0, 2).join(" ")), headBadge: stale.headBadge, firstRow: stale.firstRow, detailBadges: stale.detailBadges, detailStatus: stale.detailStatus, infoValues: stale.infoValues, selectedMarkerClass: stale.selectedMarkerClass, mapFoot: stale.mapFoot }, null, 2));
  await admin.screenshot(`${OUT}/fleet-admin-desktop-stale.png`);

  // ── 8. Mobile (390×844) for student ────────────────────────
  await student.setViewport(390, 844, { mobile: true, deviceScaleFactor: 2 });
  await sleep(1800);
  const mobile = await student.eval(`(() => {
    const kpiEls = Array.from(document.querySelectorAll('section[aria-label="Fleet summary"] > div'));
    const tops = kpiEls.map(k => Math.round(k.getBoundingClientRect().top));
    const map = document.querySelector('.leaflet-container')?.getBoundingClientRect();
    const grid = document.querySelector('section[aria-label="Fleet live map"]')?.parentElement?.getBoundingClientRect();
    const nav = document.querySelector('.app-bottom-nav');
    const list = document.querySelector('section[aria-label="Buses in the fleet"]')?.getBoundingClientRect();
    const detail = document.querySelector('section[aria-label="Selected bus details"]')?.getBoundingClientRect();
    return {
      overflowX: document.documentElement.scrollWidth > innerWidth,
      scrollW: document.documentElement.scrollWidth,
      innerW: innerWidth,
      docH: document.documentElement.scrollHeight,
      kpiTops: tops,
      mapRect: map ? [Math.round(map.width), Math.round(map.height)] : null,
      gridWidth: grid ? Math.round(grid.width) : null,
      listTop: list ? Math.round(list.top) : null,
      detailTop: detail ? Math.round(detail.top) : null,
      navDisplay: nav ? getComputedStyle(nav).display : null,
      navVisible: nav ? nav.getBoundingClientRect().height > 0 : false,
      mapHeadToolsWrap: (() => { const t = document.querySelector('div[class*="mapTools"]')?.getBoundingClientRect(); return t ? [Math.round(t.width), Math.round(t.height)] : null; })(),
    };
  })()`);
  console.log("student mobile 390:", JSON.stringify(mobile, null, 2));
  await student.eval(`window.scrollTo(0, 0)`);
  await sleep(400);
  await student.screenshot(`${OUT}/fleet-student-mobile.png`);
  await student.screenshot(`${OUT}/fleet-student-mobile-full.png`, { fullPage: true });

  // fit-selected button works without errors
  await student.clickText("Fit selected", "button");
  await sleep(900);
  await admin.clickText("Fit selected", "button");
  await sleep(1200);

  console.log("student logs:", JSON.stringify(student.logs.slice(0, 8)));
  console.log("driver logs:", JSON.stringify(driver.logs.slice(0, 8)));
  console.log("admin logs:", JSON.stringify(admin.logs.slice(0, 8)));
} finally {
  await browser.close();
  await removeRtdb("live_buses/bus-04").catch(() => {});
  await closeRtdb();
}
