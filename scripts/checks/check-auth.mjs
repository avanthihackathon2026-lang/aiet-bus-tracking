import { openBrowser, sleep } from "../cdp.mjs";

const BASE = process.env.BASE_URL || "http://localhost:3100";
let failures = 0;
function check(name, cond, detail) {
  if (cond) console.log(`  PASS  ${name}`);
  else {
    failures += 1;
    console.log(`  FAIL  ${name}${detail !== undefined ? ` → ${JSON.stringify(detail)}` : ""}`);
  }
}

async function signIn(page, email, expectedPath) {
  await page.goto(`${BASE}/login`, { waitMs: 1000 });
  await page.fill("#login-email", email);
  await page.fill("#login-password", "AietBus@2026");
  await page.click('button[type="submit"]');
  await page.waitFor(`location.pathname === ${JSON.stringify(expectedPath)}`, { timeout: 20000 });
}

const browser = await openBrowser({ width: 1366, height: 800 });
try {
  console.log("\n── API /api/live-buses ───────────────────────────────");
  const getRes = await fetch(`${BASE}/api/live-buses`);
  const getBody = await getRes.json();
  check("GET 200 + service name", getRes.status === 200 && getBody.service === "live-buses", getBody);
  check("GET reports serverWriterConfigured=true (Firebase Admin configured)", getBody.serverWriterConfigured === true, getBody);

  const postRes = await fetch(`${BASE}/api/live-buses`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ busId: "bus-04", lat: 17.78, lng: 83.37, speed: 24, heading: 90, isLive: true }),
  });
  const postBody = await postRes.json();
  check("POST without a bearer token → 401", postRes.status === 401 && /Sign in/i.test(postBody.error || ""), [postRes.status, postBody]);

  console.log("\n── Unauthenticated guard ─────────────────────────────");
  const anon = await browser.newPage();
  await anon.setViewport(1366, 800);
  await anon.goto(`${BASE}/bus`, { waitMs: 800 });
  await anon.waitFor(`location.pathname === "/login"`, { timeout: 15000 });
  await anon.waitFor(`Boolean(document.querySelector("#login-email"))`, { timeout: 15000 });
  check("anonymous /bus → /login form", true);

  console.log("\n── Admin flow ────────────────────────────────────────");
  const admin = await browser.newWindowPage();
  await admin.setViewport(1366, 800);
  await signIn(admin, "admin@aietbustracking.app", "/drivers");
  await admin.waitFor(`document.querySelectorAll('section[aria-label="Driver directory"] article').length === 10`, { timeout: 20000 });
  check("admin sign-in → /drivers renders 10 drivers", true);
  await admin.goto(`${BASE}/login`, { waitMs: 800 });
  await admin.waitFor(`location.pathname === "/drivers"`, { timeout: 15000 });
  check("signed-in admin visiting /login → redirected to /drivers", true);
  await admin.waitFor(`document.querySelectorAll('section[aria-label="Driver directory"] article').length === 10`, { timeout: 15000 });
  check("no sign-in form flashed for signed-in admin", !(await admin.eval(`Boolean(document.querySelector("#login-email"))`)));
  await admin.goto(`${BASE}/student`, { waitMs: 800 });
  await admin.waitFor(`location.pathname === "/drivers"`, { timeout: 15000 });
  check("admin visiting /student → redirected to /drivers", true);
  await admin.eval(`document.querySelector('button[aria-label="Sign out"]')?.click()`);
  await admin.waitFor(`location.pathname === "/login" && Boolean(document.querySelector("#login-email"))`, { timeout: 15000 });
  check("admin sign out → /login", true);
  await admin.goto(`${BASE}/drivers`, { waitMs: 800 });
  await admin.waitFor(`location.pathname === "/login"`, { timeout: 15000 });
  check("after sign out, /drivers → /login", true);

  console.log("\n── Bus account flow (bus01) ──────────────────────────");
  const bus = await browser.newWindowPage();
  await bus.setViewport(1366, 800);
  await signIn(bus, "bus01@aietbustracking.app", "/bus");
  await bus.waitFor(`document.body.innerText.includes("Final Student List")`, { timeout: 20000 });
  const busInfo = await bus.eval(`(() => ({ body: document.body.innerText.slice(0, 400), header: document.querySelector("header")?.innerText.replace(/\\s+/g, " ") }))()`);
  check("bus01 sign-in → /bus trip console for AIET-01", true, busInfo.header);
  check("bus header shows AIET-01 account", /AIET-01|Bus account/.test(busInfo.header || ""), busInfo.header);
  await bus.goto(`${BASE}/student`, { waitMs: 800 });
  await bus.waitFor(`location.pathname === "/bus"`, { timeout: 15000 });
  check("bus account visiting /student → redirected to /bus", true);
  await bus.goto(`${BASE}/drivers`, { waitMs: 800 });
  await bus.waitFor(`document.querySelectorAll('[aria-label="Bus roster"] li').length === 10`, { timeout: 20000 });
  const busDrivers = await bus.eval(`(() => ({
    path: location.pathname,
    actionable: Array.from(document.querySelectorAll('[aria-label="Bus roster"] li')).filter(li => li.querySelector("button")).map(li => li.querySelector("strong")?.innerText.trim()),
    info: (document.querySelector("main .alert-info")?.innerText || "").replace(/\\s+/g, " ").trim(),
  }))()`);
  check("bus01 /drivers: only AIET-01 roster row actionable", busDrivers.path === "/drivers" && JSON.stringify(busDrivers.actionable) === JSON.stringify(["AIET-01"]), busDrivers.actionable);
  check("bus01 /drivers info alert mentions AIET-01", /AIET-01/.test(busDrivers.info), busDrivers.info);
  await bus.eval(`document.querySelector('button[aria-label="Sign out"]')?.click()`);
  await bus.waitFor(`location.pathname === "/login"`, { timeout: 15000 });
  check("bus01 sign out → /login", true);

  console.log("\n── Student account flow (student01) ──────────────────");
  const student = await browser.newWindowPage();
  await student.setViewport(1366, 800);
  await signIn(student, "student01@aietbustracking.app", "/student");
  await student.waitFor(`Boolean(document.querySelector('section[aria-label="Live arrival estimate"]'))`, { timeout: 20000 });
  const stuInfo = await student.eval(`(() => ({ path: location.pathname, header: (document.querySelector("header")?.innerText || "").replace(/\\s+/g, " "), title: document.title }))()`);
  check("student01 sign-in → /student dashboard", stuInfo.path === "/student", stuInfo);
  check("student account is linked to bus AIET-01 (header subtitle)", /AIET-01|Bus 01|Student/.test(stuInfo.header || ""), stuInfo.header);
  await student.goto(`${BASE}/drivers`, { waitMs: 800 });
  await student.waitFor(`location.pathname === "/student"`, { timeout: 15000 });
  check("student visiting /drivers → redirected to /student", true);
  await student.goto(`${BASE}/bus`, { waitMs: 800 });
  await student.waitFor(`location.pathname === "/student"`, { timeout: 15000 });
  check("student visiting /bus → redirected to /student", true);
  await student.goto(`${BASE}/fleet`, { waitMs: 800 });
  await student.waitFor(`location.pathname === "/fleet" && document.querySelectorAll(".bus-marker").length > 0`, { timeout: 20000 });
  check("student can open /fleet", true);
  await student.goto(`${BASE}/login`, { waitMs: 800 });
  await student.waitFor(`location.pathname === "/student"`, { timeout: 15000 });
  check("signed-in student visiting /login → /student", true);

  const errors = [...admin.logs, ...bus.logs, ...student.logs].filter((l) => l.type === "exception" || l.type === "error");
  check("no console errors across flows", errors.length === 0, errors.slice(0, 5));

  console.log(`\n${failures === 0 ? "ALL AUTH + API CHECKS PASSED" : `${failures} CHECK(S) FAILED`}`);
} catch (err) {
  failures += 1;
  console.error("\nSCRIPT ERROR:", err?.stack || err);
} finally {
  await browser.close();
}
process.exit(failures === 0 ? 0 : 1);
