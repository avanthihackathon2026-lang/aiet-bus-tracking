import { openBrowser, sleep } from "../cdp.mjs";

const OUT = "C:/Users/venka/AppData/Local/Temp/opencode";
const BASE = process.env.BASE_URL || "http://localhost:3100";

let failures = 0;
function check(name, cond, detail) {
  if (cond) {
    console.log(`  PASS  ${name}`);
  } else {
    failures += 1;
    console.log(`  FAIL  ${name}${detail !== undefined ? ` → ${JSON.stringify(detail)}` : ""}`);
  }
}

async function login(page, email, expectedPath) {
  await page.goto(`${BASE}/login`, { waitMs: 1000 });
  await page.fill("#login-email", email);
  await page.fill("#login-password", "AietBus@2026");
  await page.click('button[type="submit"]');
  await page.waitFor(`location.pathname === ${JSON.stringify(expectedPath)}`, { timeout: 20000 });
}

const SNAP = `(() => {
  const norm = (s) => (s || "").replace(/\\s+/g, " ").trim();
  const kpis = Array.from(document.querySelectorAll('section[aria-label="Driver summary"] > div')).map(k => {
    const lines = (k.innerText || "").split("\\n").map(s => s.trim()).filter(Boolean);
    return { value: lines[0], label: lines[1], sub: lines[2] || "" };
  });
  const cards = Array.from(document.querySelectorAll('section[aria-label="Driver directory"] article')).map(a => {
    const name = a.querySelector("h3")?.innerText.trim();
    const phone = a.querySelector('a[href^="tel:"]');
    return {
      name,
      badges: Array.from(a.querySelectorAll(".badge")).map(b => b.innerText.trim()),
      inactiveClass: /inactive/i.test(a.className || ""),
      phoneText: phone?.innerText.trim(),
      phoneHref: phone?.getAttribute("href"),
      text: norm(a.innerText),
      hasEdit: Boolean(a.querySelector('button[aria-label^="Edit "]')),
      hasRemove: Boolean(a.querySelector('button[aria-label^="Remove "]')),
    };
  });
  const roster = Array.from(document.querySelectorAll('[aria-label="Bus roster"] li')).map(li => {
    const main = li.children[1];
    const drvRow = main?.children[2];
    const nameEl = drvRow?.querySelector("span:not([aria-hidden])");
    const btn = li.querySelector("button");
    return {
      bus: li.querySelector("strong")?.innerText.trim(),
      route: main?.children[1]?.innerText.trim(),
      driver: nameEl?.innerText.trim() || null,
      hasButton: Boolean(btn),
      buttonText: btn?.innerText.trim() || null,
      own: (li.innerText || "").includes("YOUR BUS"),
      badges: Array.from(li.querySelectorAll(".badge")).map(b => b.innerText.trim()),
    };
  });
  const filters = Array.from(document.querySelectorAll('[aria-label="Filter drivers"] button')).map(b => ({
    text: norm(b.innerText),
    pressed: b.getAttribute("aria-pressed") === "true",
  }));
  const directory = document.querySelector('section[aria-label="Driver directory"]');
  const empty = directory?.querySelector(".empty-state");
  const d = document.querySelector('[role="dialog"]');
  const infoAlert = Array.from(document.querySelectorAll("main .alert")).find(x => /alert-info/.test(x.className || ""));
  return {
    path: location.pathname,
    title: document.title,
    h1: document.querySelector("h1")?.innerText.trim(),
    notice: norm(document.querySelector("main .alert:not(.alert-info)")?.innerText) || null,
    infoAlert: norm(infoAlert?.innerText) || null,
    kpis,
    countPill: directory?.querySelector(":scope > div:first-child > span")?.innerText.trim() || null,
    cardCount: cards.length,
    cards,
    rosterCount: roster.length,
    roster,
    filters,
    query: document.querySelector("#driver-search")?.value ?? null,
    empty: empty ? {
      title: empty.querySelector("h3")?.innerText.trim(),
      body: empty.querySelector("p")?.innerText.trim(),
      img: empty.querySelector("img")?.getAttribute("src"),
      action: empty.querySelector("button")?.innerText.trim(),
    } : null,
    dialog: d ? {
      title: d.querySelector("h2")?.innerText.trim(),
      eyebrow: d.querySelector("h2")?.previousElementSibling?.innerText.trim() || null,
      focusId: document.activeElement?.id || null,
      focusType: document.activeElement?.type || null,
      focusText: norm(document.activeElement?.innerText) || null,
      focusValue: document.activeElement?.value ?? null,
      bodyOverflow: document.body.style.overflow,
      rect: (() => { const r = d.getBoundingClientRect(); return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height), vw: innerWidth, vh: innerHeight }; })(),
      text: norm(d.innerText),
    } : null,
    overflowX: document.documentElement.scrollWidth > innerWidth,
    scrollW: document.documentElement.scrollWidth,
    innerW: innerWidth,
    docH: document.documentElement.scrollHeight,
  };
})()`;

const FORM_SNAP = `(() => {
  const d = document.querySelector('[role="dialog"]');
  if (!d) return null;
  const norm = (s) => (s || "").replace(/\\s+/g, " ").trim();
  const errTexts = Array.from(d.querySelectorAll(".error-text")).map(e => norm(e.innerText));
  return {
    title: d.querySelector("h2")?.innerText.trim(),
    nameError: norm(d.querySelector("#driver-name-error")?.innerText) || null,
    phoneError: norm(d.querySelector("#driver-phone-error")?.innerText) || null,
    licenseError: norm(d.querySelector("#driver-license-error")?.innerText) || null,
    photoError: errTexts.find(t => /http|photo/i.test(t) && !/^Photo must|too large/i.test(t)) || null,
    uploadError: errTexts.find(t => /upload|photo file|too large/i.test(t)) || null,
    formError: norm(d.querySelector(".alert-error")?.innerText) || null,
    busHint: norm(d.querySelector("#driver-bus-hint")?.innerText) || null,
    busDisabled: d.querySelector("#driver-bus")?.disabled ?? null,
    busOptions: Array.from(d.querySelectorAll("#driver-bus option")).map(o => ({ v: o.value, t: norm(o.innerText) })),
    busValue: d.querySelector("#driver-bus")?.value ?? null,
    nameValue: d.querySelector("#driver-name")?.value ?? null,
    phoneValue: d.querySelector("#driver-phone")?.value ?? null,
    licenseValue: d.querySelector("#driver-license")?.value ?? null,
    photoValue: d.querySelector("#driver-photo-url")?.value ?? null,
    activeChecked: d.querySelector("#driver-active")?.checked ?? null,
    nameDisabled: d.querySelector("#driver-name")?.disabled ?? null,
    submitDisabled: d.querySelector('button[form="driver-form"]')?.disabled ?? null,
    uploadBtn: Array.from(d.querySelectorAll("button")).find(b => /upload/i.test(b.innerText))?.innerText.trim() || null,
    footerBtns: Array.from(d.querySelectorAll(":scope > div:last-child button")).map(b => ({ text: norm(b.innerText), disabled: b.disabled, h: Math.round(b.getBoundingClientRect().height) })),
  };
})()`;

const ASSIGN_SNAP = `(() => {
  const d = document.querySelector('[role="dialog"]');
  if (!d) return null;
  const norm = (s) => (s || "").replace(/\\s+/g, " ").trim();
  const labels = Array.from(d.querySelectorAll("label")).map(l => ({
    text: norm(l.innerText),
    checked: Boolean(l.querySelector("input")?.checked),
    hasMove: /will move/i.test(l.innerText || ""),
  }));
  const hints = Array.from(d.querySelectorAll("p.hint")).map(p => norm(p.innerText));
  const submit = d.querySelector('button[type="submit"]');
  const addNewBtn = Array.from(d.querySelectorAll("button")).find(b => /Add a new driver instead/i.test(b.innerText));
  return {
    title: d.querySelector("h2")?.innerText.trim(),
    current: norm(d.querySelector("fieldset")?.previousElementSibling?.innerText) || null,
    labels,
    hints,
    submitDisabled: submit?.disabled ?? null,
    submitText: norm(submit?.innerText) || null,
    addNew: Boolean(addNewBtn),
    addNewDisplay: addNewBtn ? getComputedStyle(addNewBtn).display : null,
    addNewRect: addNewBtn ? [Math.round(addNewBtn.getBoundingClientRect().width), Math.round(addNewBtn.getBoundingClientRect().height)] : null,
    focusType: document.activeElement?.type || null,
    focusValue: document.activeElement?.value ?? null,
    focusChecked: document.activeElement?.checked ?? null,
  };
})()`;

const busId = (label) =>
  `Array.from(document.querySelectorAll('[aria-label="Bus roster"] li')).find(li => li.querySelector("strong")?.innerText.trim() === ${JSON.stringify(label)})`;

async function clickRosterButton(page, label) {
  const ok = await page.eval(`(() => {
    const li = ${busId(label)};
    const btn = li?.querySelector("button");
    if (!btn) return null;
    btn.click();
    return btn.innerText.trim();
  })()`);
  if (!ok) throw new Error(`No roster button for ${label}`);
  await page.waitFor(`!!document.querySelector('[role="dialog"]')`, { timeout: 8000 });
  await sleep(180);
  return ok;
}

async function chooseDriver(page, namePrefix) {
  const res = await page.eval(`(() => {
    const d = document.querySelector('[role="dialog"]');
    const labels = Array.from(d.querySelectorAll("label"));
    const label = labels.find(l => (l.querySelector("strong")?.innerText || "").trim().startsWith(${JSON.stringify(namePrefix)}));
    if (!label) return { ok: false, options: labels.map(l => (l.innerText || "").replace(/\\s+/g, " ").trim().slice(0, 60)) };
    label.querySelector("input").click();
    return { ok: true };
  })()`);
  if (!res.ok) throw new Error(`Driver option not found: ${namePrefix} (${JSON.stringify(res.options)})`);
  await sleep(220);
}

async function submitDialog(page) {
  await page.eval(`document.querySelector('[role="dialog"] button[type="submit"]')?.click()`);
}

async function waitRosterDriver(page, label, driverName) {
  await page.waitFor(
    `(() => {
      const li = ${busId(label)};
      if (!li || !document.querySelector('section[aria-label="Driver directory"]')) return false;
      const drvRow = li.children[1]?.children[2];
      const nameEl = drvRow?.querySelector("span:not([aria-hidden])");
      return Boolean(nameEl && nameEl.innerText.trim() === ${JSON.stringify(driverName)});
    })()`,
    { timeout: 15000 }
  );
  await sleep(250);
}

const rosterMap = (snap) => Object.fromEntries(snap.roster.map((r) => [r.bus, r.driver]));

const browser = await openBrowser({ width: 1440, height: 900 });
try {
  // ═══════════════════════════════════════════════════════════
  // 1. Admin default landing + initial data
  // ═══════════════════════════════════════════════════════════
  console.log("\n── 1. Admin default /drivers ─────────────────────────");
  const admin = await browser.newWindowPage();
  await admin.setViewport(1440, 900);
  await login(admin, "admin@aietbustracking.app", "/drivers");
  await admin.waitFor(
    `document.querySelectorAll('section[aria-label="Driver directory"] article').length === 10 && document.querySelectorAll('[aria-label="Bus roster"] li').length === 10`,
    { timeout: 25000 }
  );
  await sleep(900);
  let st = await admin.eval(SNAP);
  const initialMap = rosterMap(st);
  console.log("  initial map:", JSON.stringify(initialMap));

  check("admin lands on /drivers", st.path === "/drivers", st.path);
  check("document title", st.title === "Drivers · AIET Bus Tracking", st.title);
  check("page h1", st.h1 === "Drivers", st.h1);
  check(
    "KPI values 10 / 10/10 / 0 / 0",
    JSON.stringify(st.kpis.map((k) => k.value)) === JSON.stringify(["10", "10/10", "0", "0"]),
    st.kpis
  );
  check("KPI labels", st.kpis.map((k) => k.label).join("|") === "Active drivers|Buses covered|Needs a driver|Inactive drivers", st.kpis.map((k) => k.label));
  check("10 driver cards", st.cardCount === 10, st.cardCount);
  check("count pill 10 of 10", st.countPill === "10 of 10", st.countPill);
  check("10 roster rows", st.rosterCount === 10, st.rosterCount);
  check(
    "every roster row has Change button",
    st.roster.every((r) => r.hasButton && r.buttonText === "Change"),
    st.roster.map((r) => [r.bus, r.buttonText])
  );
  check("admin sees no YOUR BUS tag", !st.roster.some((r) => r.own));
  check("admin sees no bus-role info alert", st.infoAlert === null, st.infoAlert);
  check("every card has Edit + Remove", st.cards.every((c) => c.hasEdit && c.hasRemove));
  check("all call links are tel:", st.cards.every((c) => (c.phoneHref || "").startsWith("tel:+91")), st.cards.map((c) => c.phoneHref));
  check("all cards show Active badge", st.cards.every((c) => c.badges.includes("Active")));
  check("filter counts All 10 / Active 10 / Inactive 0 / No bus 0", st.filters.map((f) => f.text).join(" | ") === "All 10 | Active 10 | Inactive 0 | No bus 0", st.filters);
  check("no horizontal overflow desktop", !st.overflowX, [st.scrollW, st.innerW]);
  await admin.screenshot(`${OUT}/drivers-admin-desktop-initial.png`);

  // ═══════════════════════════════════════════════════════════
  // 2. Add driver modal: keyboard, validation, create unassigned
  // ═══════════════════════════════════════════════════════════
  console.log("\n── 2. Add unassigned driver ──────────────────────────");
  await admin.clickText("Add driver", "button");
  await admin.waitFor(`!!document.querySelector('[role="dialog"]')`, { timeout: 5000 });
  await sleep(180);
  st = await admin.eval(SNAP);
  check("Add modal opens", st.dialog?.title === "Add a driver", st.dialog?.title);
  check("Add modal eyebrow", (st.dialog?.eyebrow || "").toLowerCase() === "driver details", st.dialog?.eyebrow);
  check("initial focus on name input", st.dialog?.focusId === "driver-name", st.dialog?.focusId);
  check("body scroll locked while modal open", st.dialog?.bodyOverflow === "hidden", st.dialog?.bodyOverflow);
  let form = await admin.eval(FORM_SNAP);
  check("form starts with default bus + active toggle", form.busValue === "" && form.activeChecked === true, form);
  check("upload button present", /upload/i.test(form.uploadBtn || ""), form.uploadBtn);
  check("add form hints bus available", /stays available/.test(form.busHint || ""), form.busHint);

  // Escape closes and restores focus to the opener
  await admin.pressKey("Escape", "Escape", 27);
  await admin.waitFor(`!document.querySelector('[role="dialog"]')`, { timeout: 5000 });
  await sleep(180);
  const focusAfterEscape = await admin.eval(`({ text: (document.activeElement?.innerText || "").trim(), bodyOverflow: document.body.style.overflow })`);
  check("Escape closes modal", true);
  check("focus restored to opener button", /Add driver/.test(focusAfterEscape.text), focusAfterEscape.text);
  check("body scroll unlocked after close", focusAfterEscape.bodyOverflow !== "hidden", focusAfterEscape.bodyOverflow);

  // Reopen for real create
  await admin.clickText("Add driver", "button");
  await admin.waitFor(`!!document.querySelector('[role="dialog"]')`, { timeout: 5000 });
  await sleep(160);

  // Empty submit → validation
  await submitDialog(admin);
  await sleep(220);
  form = await admin.eval(FORM_SNAP);
  check("empty submit shows name error", /Enter the driver's full name/.test(form.nameError || ""), form.nameError);
  check("empty submit shows phone error", /Enter a phone number/.test(form.phoneError || ""), form.phoneError);
  check("empty submit shows form alert", /fix the highlighted fields/i.test(form.formError || ""), form.formError);

  // Short phone + unsafe photo URL
  await admin.fill("#driver-name", "Test Driver One");
  await admin.fill("#driver-phone", "98480");
  await admin.fill("#driver-license", "AP31 TEST 0001");
  await admin.fill("#driver-photo-url", "javascript:alert(1)");
  await submitDialog(admin);
  await sleep(220);
  form = await admin.eval(FORM_SNAP);
  check("short phone rejected", /10 to 15 digits/.test(form.phoneError || ""), form.phoneError);
  check("unsafe photo URL rejected", /http\(s\) image link/.test(form.photoError || ""), form.photoError);
  await admin.screenshot(`${OUT}/drivers-admin-modal-validation.png`);

  // Fix and submit
  await admin.fill("#driver-phone", "+91 98480 30001");
  await admin.fill("#driver-photo-url", "");
  await submitDialog(admin);
  await admin.waitFor(`!document.querySelector('[role="dialog"]')`, { timeout: 15000 });
  await admin.waitFor(`document.querySelectorAll('section[aria-label="Driver directory"] article').length === 11`, { timeout: 15000 });
  await sleep(350);
  st = await admin.eval(SNAP);
  let card = st.cards.find((c) => c.name === "Test Driver One");
  check("notice confirms new driver added", /Test Driver One was added to the driver directory\./.test(st.notice || ""), st.notice);
  check("11 cards after add", st.cardCount === 11, st.cardCount);
  check(
    "KPIs after add: 11 active, 10/10 covered, 0 needs, 0 inactive",
    JSON.stringify(st.kpis.map((k) => k.value)) === JSON.stringify(["11", "10/10", "0", "0"]),
    st.kpis.map((k) => k.value)
  );
  check("new driver card has no fixed bus", Boolean(card) && /No bus assigned/.test(card.text || "") && !/AIET-0/.test(card.text || ""), card?.text);
  check("new driver card shows phone + tel link", card?.phoneHref === "tel:+919848030001" && /\+91 98480 30001/.test(card?.phoneText || ""), card?.phoneText + " / " + card?.phoneHref);
  check("new driver card shows licence", /AP31 TEST 0001/.test(card?.text || ""), card?.text);
  check("new driver card Active badge", card?.badges.includes("Active"));
  check("count pill now 11 of 11", st.countPill === "11 of 11", st.countPill);
  const kpi0Sub = st.kpis[0].sub;
  check("Active drivers sub says 11 drivers on record", /11 drivers on record/.test(kpi0Sub), kpi0Sub);

  // ═══════════════════════════════════════════════════════════
  // 3. Assign modal → "Add a new driver instead" → replacement
  // ═══════════════════════════════════════════════════════════
  console.log("\n── 3. Assign modal + add driver fixed to AIET-02 ─────");
  const assignedName = initialMap["AIET-02"];
  await clickRosterButton(admin, "AIET-02");
  let assign = await admin.eval(ASSIGN_SNAP);
  check("Assign modal title for AIET-02", assign.title === "Change driver for AIET-02", assign.title);
  check("Assign modal current shows existing driver", (assign.current || "").includes(assignedName) && (assign.current || "").includes("+91 98480 20002"), assign.current);
  check("Assign modal has No fixed driver + 11 drivers = 12 options", assign.labels.length === 12, assign.labels.length);
  check("no move tags for current and unassigned options", assign.labels[0].hasMove === false && assign.labels[1].hasMove === false && !assign.labels.find((l) => l.text.startsWith("Test Driver One"))?.hasMove, assign.labels);
  check("9 other-bus drivers flagged 'Will move'", assign.labels.filter((l) => l.hasMove).length === 9, assign.labels.filter((l) => l.hasMove).map((l) => l.text.slice(0, 30)));
  check("initial focus on checked radio (current driver)", assign.focusType === "radio" && assign.focusChecked === true, assign);
  check("Save disabled because unchanged", assign.submitDisabled === true);
  check("Add new driver link present", assign.addNew === true);
  check("Add new driver link is compact flex ≥44px", /flex/.test(assign.addNewDisplay || "") && assign.addNewRect && assign.addNewRect[1] >= 44 && assign.addNewRect[0] < 260, [assign.addNewDisplay, assign.addNewRect]);
  await admin.screenshot(`${OUT}/drivers-admin-assign-modal.png`);

  await admin.clickText("Add a new driver instead", "button");
  await admin.waitFor(`document.querySelector('[role="dialog"] h2')?.innerText === "Add a driver"`, { timeout: 8000 });
  await sleep(200);
  form = await admin.eval(FORM_SNAP);
  check("preset fixed bus = AIET-02", form.busValue === "bus-02", form.busValue);
  check(
    "bus hint explains replacement of current driver",
    /Replaces .*AIET-02/.test(form.busHint || "") && /fixed driver on AIET-02/.test(form.busHint || ""),
    form.busHint
  );
  await admin.fill("#driver-name", "Test Driver Two");
  await admin.fill("#driver-phone", "+91 98480 30003");
  await admin.fill("#driver-license", "AP31 TEST 0002");
  await submitDialog(admin);
  await admin.waitFor(`!document.querySelector('[role="dialog"]')`, { timeout: 15000 });
  await waitRosterDriver(admin, "AIET-02", "Test Driver Two");
  st = await admin.eval(SNAP);
  let row02 = st.roster.find((r) => r.bus === "AIET-02");
  check("notice confirms new driver fixed to AIET-02", /Test Driver Two was added and fixed to AIET-02\./.test(st.notice || ""), st.notice);
  check("AIET-02 roster now lists Test Driver Two", row02?.driver === "Test Driver Two" && row02?.hasButton && row02?.buttonText === "Change", row02);
  check(
    "KPIs after assignment: 12 active, 10/10 covered, 0 needs",
    JSON.stringify(st.kpis.map((k) => k.value)) === JSON.stringify(["12", "10/10", "0", "0"]),
    st.kpis.map((k) => k.value)
  );
  const replaced = st.cards.find((c) => c.name === assignedName);
  check("replaced driver now unassigned", /No bus assigned/.test(replaced?.text || ""), replaced?.text);
  const twoCard = st.cards.find((c) => c.name === "Test Driver Two");
  check("Test Driver Two card fixed to AIET-02", /AIET-02/.test(twoCard?.text || ""), twoCard?.text);
  check("No bus filter count = 2", st.filters[3].text === "No bus 2", st.filters);
  const afterReplaceMap = rosterMap(st);

  // ═══════════════════════════════════════════════════════════
  // 4. Search + filters + empty states
  // ═══════════════════════════════════════════════════════════
  console.log("\n── 4. Search, filters, empty states ──────────────────");
  await admin.fill("#driver-search", "test driver");
  await sleep(280);
  st = await admin.eval(SNAP);
  check("search 'test driver' finds 2", st.cardCount === 2 && st.countPill === "2 of 12", [st.cardCount, st.countPill]);

  await admin.clickText("No bus", "button");
  await sleep(250);
  st = await admin.eval(SNAP);
  check("filter No bus + search → 1 (Test Driver One)", st.cardCount === 1 && st.cards[0].name === "Test Driver One", st.cards.map((c) => c.name));

  await admin.click('[aria-label="Clear search"]');
  await sleep(250);
  st = await admin.eval(SNAP);
  check("clear search keeps filter → 2 unassigned drivers", st.cardCount === 2 && st.query === "", [st.cardCount, st.query]);

  await admin.clickText("All", "button");
  await sleep(250);
  await admin.fill("#driver-search", "30003");
  await sleep(280);
  st = await admin.eval(SNAP);
  check("search by phone digits finds Test Driver Two", st.cardCount === 1 && st.cards[0].name === "Test Driver Two", st.cards.map((c) => c.name));

  await admin.fill("#driver-search", "30001");
  await sleep(280);
  st = await admin.eval(SNAP);
  check("search by phone digits finds Test Driver One", st.cardCount === 1 && st.cards[0].name === "Test Driver One", st.cards.map((c) => c.name));

  await admin.fill("#driver-search", "AIET-02");
  await sleep(280);
  st = await admin.eval(SNAP);
  check("search by bus number finds Test Driver Two only", st.cardCount === 1 && st.cards[0].name === "Test Driver Two", st.cards.map((c) => c.name));

  await admin.fill("#driver-search", "srinivasa");
  await sleep(280);
  st = await admin.eval(SNAP);
  check("search by name is case-insensitive", st.cardCount === 1 && st.cards[0].name === assignedName, st.cards.map((c) => c.name));

  await admin.fill("#driver-search", "zzzz");
  await sleep(280);
  st = await admin.eval(SNAP);
  check("no-match empty state shown", st.cardCount === 0 && st.empty?.title === "No drivers match your search", st.empty);
  check("empty state uses search.svg", st.empty?.img === "/illustrations/search.svg", st.empty?.img);
  check("empty state has clear button", st.empty?.action === "Clear search & filters", st.empty?.action);
  await admin.screenshot(`${OUT}/drivers-admin-empty-search.png`);

  await admin.clickText("Clear search & filters", "button");
  await sleep(280);
  st = await admin.eval(SNAP);
  check("clear search & filters restores 12 cards", st.cardCount === 12 && st.query === "" && st.filters[0].pressed === true, [st.cardCount, st.query]);

  await admin.clickText("Inactive", "button");
  await sleep(250);
  st = await admin.eval(SNAP);
  check("Inactive filter empty state", st.cardCount === 0 && st.empty?.title === "No inactive drivers", st.empty);

  await admin.clickText("No bus", "button");
  await sleep(250);
  st = await admin.eval(SNAP);
  check("No bus filter shows 2 unassigned", st.cardCount === 2 && st.cards.every((c) => !/AIET-0/.test(c.text)), st.cards.map((c) => c.name));

  await admin.clickText("All", "button");
  await sleep(250);

  // ═══════════════════════════════════════════════════════════
  // 5. Edit driver details + active toggle
  // ═══════════════════════════════════════════════════════════
  console.log("\n── 5. Edit driver ────────────────────────────────────");
  await admin.eval(`document.querySelector('[aria-label="Edit Test Driver One"]')?.click()`);
  await admin.waitFor(`document.querySelector('[role="dialog"] h2')?.innerText === "Edit driver"`, { timeout: 5000 });
  await sleep(200);
  form = await admin.eval(FORM_SNAP);
  check("Edit modal prefilled", form.nameValue === "Test Driver One" && form.phoneValue === "+91 98480 30001" && form.licenseValue === "AP31 TEST 0001" && form.activeChecked === true, form);
  check("Edit modal bus unset (no bus assigned)", form.busValue === "", form.busValue);
  check("Edit modal focus on name", (await admin.eval(`document.activeElement?.id`)) === "driver-name");

  await admin.fill("#driver-name", "Test Driver Renamed");
  await admin.fill("#driver-phone", "+91 98480 30004");
  await admin.eval(`document.querySelector("#driver-active").click()`);
  await sleep(150);
  form = await admin.eval(FORM_SNAP);
  check("Active toggle flips off", form.activeChecked === false, form.activeChecked);
  await submitDialog(admin);
  await admin.waitFor(`!document.querySelector('[role="dialog"]')`, { timeout: 15000 });
  await admin.waitFor(`Boolean(document.querySelector('[aria-label="Edit Test Driver Renamed"]'))`, { timeout: 15000 });
  await sleep(300);
  st = await admin.eval(SNAP);
  card = st.cards.find((c) => c.name === "Test Driver Renamed");
  check("notice confirms edit saved", /Test Driver Renamed's details were saved\./.test(st.notice || ""), st.notice);
  check("renamed card shows new phone", card?.phoneHref === "tel:+919848030004" && /\+91 98480 30004/.test(card?.phoneText || ""), card?.phoneText);
  check("renamed card marked Inactive", card?.badges.includes("Inactive") && !card?.badges.includes("Active") && card?.inactiveClass === true, card?.badges);
  check(
    "KPIs: 11 active, 1 inactive, covered 10/10",
    st.kpis[0].value === "11" && st.kpis[3].value === "1" && st.kpis[1].value === "10/10",
    st.kpis.map((k) => k.value)
  );
  check("Inactive filter count = 1", st.filters[2].text === "Inactive 1", st.filters);

  await admin.clickText("Inactive", "button");
  await sleep(250);
  st = await admin.eval(SNAP);
  check("Inactive filter shows only renamed driver", st.cardCount === 1 && st.cards[0].name === "Test Driver Renamed", st.cards.map((c) => c.name));
  await admin.screenshot(`${OUT}/drivers-admin-inactive-filter.png`);

  // Re-open edit from filtered list → toggle back active + clear licence
  await admin.eval(`document.querySelector('[aria-label="Edit Test Driver Renamed"]')?.click()`);
  await admin.waitFor(`document.querySelector('[role="dialog"] h2')?.innerText === "Edit driver"`, { timeout: 5000 });
  await sleep(200);
  form = await admin.eval(FORM_SNAP);
  check("Edit modal reflects saved values", form.nameValue === "Test Driver Renamed" && form.phoneValue === "+91 98480 30004" && form.activeChecked === false, form);
  await admin.eval(`document.querySelector("#driver-active").click()`);
  await admin.fill("#driver-license", "");
  await submitDialog(admin);
  await admin.waitFor(`!document.querySelector('[role="dialog"]')`, { timeout: 15000 });
  await sleep(600);
  await admin.clickText("All", "button");
  await sleep(600);
  st = await admin.eval(SNAP);
  card = st.cards.find((c) => c.name === "Test Driver Renamed");
  check("re-activated card shows Active badge", card?.badges.includes("Active") && card?.inactiveClass === false, card?.badges);
  check("cleared licence shows placeholder", /Licence not on file/.test(card?.text || ""), card?.text);
  check("KPI active/inactive back to 12 / 0", st.kpis[0].value === "12" && st.kpis[3].value === "0", st.kpis.map((k) => k.value));

  // Edit modal → change fixed bus (assign to AIET-10, then release, then restore)
  console.log("\n── 5b. Change fixed bus from Edit modal ──────────────");
  const d10 = initialMap["AIET-10"];
  await admin.eval(`document.querySelector('[aria-label="Edit Test Driver Renamed"]')?.click()`);
  await admin.waitFor(`document.querySelector('[role="dialog"] h2')?.innerText === "Edit driver"`, { timeout: 5000 });
  await sleep(200);
  await admin.fill("#driver-bus", "bus-10");
  await sleep(180);
  form = await admin.eval(FORM_SNAP);
  check("edit bus: hint names replaced driver + bus", new RegExp(`Replaces ${d10} on AIET-10`).test(form.busHint || "") && /fixed driver on AIET-10/.test(form.busHint || ""), form.busHint);
  await submitDialog(admin);
  await admin.waitFor(`!document.querySelector('[role="dialog"]')`, { timeout: 15000 });
  await waitRosterDriver(admin, "AIET-10", "Test Driver Renamed");
  st = await admin.eval(SNAP);
  check("edit bus: renamed driver now fixed to AIET-10", st.cards.find((c) => c.name === "Test Driver Renamed")?.text.includes("AIET-10"));
  check("edit bus: replaced driver released", /No bus assigned/.test(st.cards.find((c) => c.name === d10)?.text || ""), st.cards.find((c) => c.name === d10)?.text);
  check("edit bus: 10/10 covered with no needs", st.kpis[1].value === "10/10" && st.kpis[2].value === "0", st.kpis.map((k) => k.value));

  // Re-open edit → hint about removal, release bus
  await admin.eval(`document.querySelector('[aria-label="Edit Test Driver Renamed"]')?.click()`);
  await admin.waitFor(`document.querySelector('[role="dialog"] h2')?.innerText === "Edit driver"`, { timeout: 5000 });
  await sleep(200);
  form = await admin.eval(FORM_SNAP);
  check("edit prefill shows current fixed bus AIET-10", form.busValue === "bus-10", form.busValue);
  await admin.fill("#driver-bus", "");
  await sleep(180);
  form = await admin.eval(FORM_SNAP);
  check("edit bus removal hint names AIET-10", /Saving removes this driver from AIET-10/.test(form.busHint || ""), form.busHint);
  await submitDialog(admin);
  await admin.waitFor(`!document.querySelector('[role="dialog"]')`, { timeout: 15000 });
  await waitRosterDriver(admin, "AIET-10", "Needs a driver");
  st = await admin.eval(SNAP);
  check("edit bus released: AIET-10 needs a driver, covered 9/10", st.kpis[1].value === "9/10" && st.kpis[2].value === "1", st.kpis.map((k) => k.value));
  // Restore Mohan Rao back to AIET-10
  await clickRosterButton(admin, "AIET-10");
  await chooseDriver(admin, d10);
  await submitDialog(admin);
  await admin.waitFor(`!document.querySelector('[role="dialog"]')`, { timeout: 15000 });
  await waitRosterDriver(admin, "AIET-10", d10);
  st = await admin.eval(SNAP);
  check("AIET-10 restored, covered 10/10, Test Driver Renamed unassigned", st.kpis[1].value === "10/10" && /No bus assigned/.test(st.cards.find((c) => c.name === "Test Driver Renamed")?.text || ""));

  // ═══════════════════════════════════════════════════════════
  // 6. Move driver between buses + unassign + restore
  // ═══════════════════════════════════════════════════════════
  console.log("\n── 6. Move driver, one-bus rule, unassign, restore ───");
  const d7 = initialMap["AIET-07"];
  const d8 = initialMap["AIET-08"];
  console.log(`  using ${d7} (AIET-07) and ${d8} (AIET-08)`);

  await clickRosterButton(admin, "AIET-07");
  await chooseDriver(admin, d8);
  assign = await admin.eval(ASSIGN_SNAP);
  const movedRow = assign.labels.find((l) => l.text.startsWith(d8));
  const movedFrom = assign.labels.find((l) => l.text.startsWith(d7));
  check("moving driver row flagged 'Will move'", movedRow?.hasMove === true && movedRow?.checked === true, movedRow);
  check("moving driver row shows current bus AIET-08", /Currently on AIET-08/.test(movedRow?.text || ""), movedRow?.text);
  check(
    "move hint names both buses",
    (assign.hints || []).some((h) => h.includes(`Saving moves ${d8} from AIET-08 to AIET-07`)),
    assign.hints
  );
  check("current driver row is not flagged move", movedFrom?.hasMove === false, movedFrom);
  check("Save enabled once changed", assign.submitDisabled === false);
  await admin.screenshot(`${OUT}/drivers-admin-assign-move-warning.png`);

  // Choose "No fixed driver" → unassign AIET-07
  await admin.eval(`document.querySelector('[role="dialog"] fieldset label input[value=""]')?.click()`);
  await sleep(220);
  assign = await admin.eval(ASSIGN_SNAP);
  check("No fixed driver clears move hint", assign.labels[0].checked === true && !assign.hints.some((h) => /Saving moves/.test(h)), assign.hints);
  await submitDialog(admin);
  await admin.waitFor(`!document.querySelector('[role="dialog"]')`, { timeout: 15000 });
  await waitRosterDriver(admin, "AIET-07", "Needs a driver");
  st = await admin.eval(SNAP);
  row02 = st.roster.find((r) => r.bus === "AIET-07");
  check("notice: AIET-07 has no fixed driver", /AIET-07 now has no fixed driver\./.test(st.notice || ""), st.notice);
  check("AIET-07 row needs a driver with Assign button", row02?.driver === "Needs a driver" && row02?.buttonText === "Assign", row02);
  check("KPIs: covered 9/10, needs 1", st.kpis[1].value === "9/10" && st.kpis[2].value === "1", st.kpis.map((k) => k.value));
  check("needs-driver KPI sub explains uncovered bus", /1 bus is waiting for a driver/.test(st.kpis[2].sub || ""), st.kpis[2].sub);
  check("released driver card shows No bus assigned", /No bus assigned/.test(st.cards.find((c) => c.name === d7)?.text || ""));
  check("No bus filter count = 3", st.filters[3].text === "No bus 3", st.filters);
  await admin.eval(`window.scrollTo(0, 0)`);
  await sleep(200);
  await admin.screenshot(`${OUT}/drivers-admin-needs-driver.png`);

  // Assign d8 (currently on AIET-08) to AIET-07 → AIET-08 becomes uncovered
  await clickRosterButton(admin, "AIET-07");
  await chooseDriver(admin, d8);
  assign = await admin.eval(ASSIGN_SNAP);
  check(
    "assign hint warns AIET-08 will need a new driver",
    (assign.hints || []).some((h) => h.includes(`Saving moves ${d8} from AIET-08 to AIET-07`)),
    assign.hints
  );
  await submitDialog(admin);
  await admin.waitFor(`!document.querySelector('[role="dialog"]')`, { timeout: 15000 });
  await waitRosterDriver(admin, "AIET-07", d8);
  st = await admin.eval(SNAP);
  check("notice confirms fixed driver change", new RegExp(`${d8} is now the fixed driver on AIET-07`).test(st.notice || ""), st.notice);
  check("AIET-08 released after move", st.roster.find((r) => r.bus === "AIET-08")?.driver === "Needs a driver", st.roster.find((r) => r.bus === "AIET-08"));
  check("AIET-07 shows moved driver", st.roster.find((r) => r.bus === "AIET-07")?.driver === d8);
  check("driver card shows single new bus", /AIET-07/.test(st.cards.find((c) => c.name === d8)?.text || "") && !/AIET-08/.test(st.cards.find((c) => c.name === d8)?.text || ""), st.cards.find((c) => c.name === d8)?.text);
  check("still 9/10 covered, 1 needs driver", st.kpis[1].value === "9/10" && st.kpis[2].value === "1", st.kpis.map((k) => k.value));

  // Restore original mapping: d7 → AIET-07, then d8 → AIET-08
  await clickRosterButton(admin, "AIET-07");
  await chooseDriver(admin, d7);
  await submitDialog(admin);
  await admin.waitFor(`!document.querySelector('[role="dialog"]')`, { timeout: 15000 });
  await waitRosterDriver(admin, "AIET-07", d7);
  await clickRosterButton(admin, "AIET-08");
  await chooseDriver(admin, d8);
  await submitDialog(admin);
  await admin.waitFor(`!document.querySelector('[role="dialog"]')`, { timeout: 15000 });
  await waitRosterDriver(admin, "AIET-08", d8);
  st = await admin.eval(SNAP);
  check("restored mapping equals original for buses 7 & 8", st.roster.find((r) => r.bus === "AIET-07")?.driver === d7 && st.roster.find((r) => r.bus === "AIET-08")?.driver === d8);
  check("covered back to 10/10, needs 0", st.kpis[1].value === "10/10" && st.kpis[2].value === "0", st.kpis.map((k) => k.value));

  // ═══════════════════════════════════════════════════════════
  // 7. Delete driver with assigned bus + unassigned driver
  // ═══════════════════════════════════════════════════════════
  console.log("\n── 7. Delete drivers ─────────────────────────────────");
  await admin.eval(`document.querySelector('[aria-label="Remove Test Driver Two"]')?.click()`);
  await admin.waitFor(`!!document.querySelector('[role="dialog"]')`, { timeout: 5000 });
  await sleep(200);
  st = await admin.eval(SNAP);
  check("delete modal title", st.dialog?.title === "Remove this driver?", st.dialog?.title);
  check("delete modal initial focus on Cancel", st.dialog?.focusText === "Cancel", st.dialog?.focusText);
  check("delete warning names affected bus AIET-02", /This bus will need a new driver/.test(st.dialog?.text || "") && /AIET-02/.test(st.dialog?.text || ""), st.dialog?.text);
  await admin.screenshot(`${OUT}/drivers-admin-delete-modal.png`);

  await admin.pressKey("Escape", "Escape", 27);
  await admin.waitFor(`!document.querySelector('[role="dialog"]')`, { timeout: 5000 });
  check("Escape cancels delete modal", true);

  await admin.eval(`document.querySelector('[aria-label="Remove Test Driver Two"]')?.click()`);
  await admin.waitFor(`!!document.querySelector('[role="dialog"]')`, { timeout: 5000 });
  await sleep(160);
  await admin.eval(`document.querySelector('[role="dialog"] .btn-danger')?.click()`);
  await admin.waitFor(`!document.querySelector('[role="dialog"]')`, { timeout: 15000 });
  await waitRosterDriver(admin, "AIET-02", "Needs a driver");
  st = await admin.eval(SNAP);
  check("notice confirms delete + released bus", /Test Driver Two was removed and released from AIET-02\./.test(st.notice || ""), st.notice);
  check("deleted driver gone from directory", st.cardCount === 11 && !st.cards.some((c) => c.name === "Test Driver Two"), st.cards.map((c) => c.name));
  check("AIET-02 needs a driver after delete", st.roster.find((r) => r.bus === "AIET-02")?.driver === "Needs a driver", st.roster.find((r) => r.bus === "AIET-02"));
  check("KPIs after delete: 11 active, covered 9/10, needs 1", st.kpis[0].value === "11" && st.kpis[1].value === "9/10" && st.kpis[2].value === "1", st.kpis.map((k) => k.value));

  // Restore AIET-02 original driver (now unassigned after replacement)
  await clickRosterButton(admin, "AIET-02");
  await chooseDriver(admin, assignedName);
  await submitDialog(admin);
  await admin.waitFor(`!document.querySelector('[role="dialog"]')`, { timeout: 15000 });
  await waitRosterDriver(admin, "AIET-02", assignedName);
  st = await admin.eval(SNAP);
  check("AIET-02 restored to original driver", st.roster.find((r) => r.bus === "AIET-02")?.driver === assignedName);
  check("covered restored 10/10", st.kpis[1].value === "10/10" && st.kpis[2].value === "0", st.kpis.map((k) => k.value));

  // Delete unassigned renamed test driver
  await admin.eval(`document.querySelector('[aria-label="Remove Test Driver Renamed"]')?.click()`);
  await admin.waitFor(`!!document.querySelector('[role="dialog"]')`, { timeout: 5000 });
  await sleep(200);
  st = await admin.eval(SNAP);
  check("delete modal for unassigned driver has no bus warning", /isn't fixed to a bus/.test(st.dialog?.text || "") && !/will need a new driver/.test(st.dialog?.text || ""), st.dialog?.text);
  await admin.eval(`document.querySelector('[role="dialog"] .btn-danger')?.click()`);
  await admin.waitFor(`!document.querySelector('[role="dialog"]')`, { timeout: 15000 });
  await admin.waitFor(`document.querySelectorAll('section[aria-label="Driver directory"] article').length === 10`, { timeout: 15000 });
  await sleep(350);
  st = await admin.eval(SNAP);
  check("notice confirms unassigned driver removed", /Test Driver Renamed was removed from the driver directory\./.test(st.notice || ""), st.notice);
  check("back to 10 drivers, 10 active, 0 inactive", st.cardCount === 10 && st.kpis[0].value === "10" && st.kpis[3].value === "0", [st.cardCount, st.kpis.map((k) => k.value)]);
  check("back to 10/10 covered, 0 needs", st.kpis[1].value === "10/10" && st.kpis[2].value === "0", st.kpis.map((k) => k.value));
  check("final mapping equals initial mapping", JSON.stringify(rosterMap(st)) === JSON.stringify(initialMap), rosterMap(st));
  check("No bus filter back to 0", st.filters[3].text === "No bus 0", st.filters);
  await admin.eval(`window.scrollTo(0, 0)`);
  await sleep(150);
  await admin.screenshot(`${OUT}/drivers-admin-desktop-restored.png`);

  // Refresh
  await admin.clickText("Refresh", "button");
  await sleep(1200);
  st = await admin.eval(SNAP);
  check("Refresh reload keeps 10 cards and no errors", st.cardCount === 10);

  // ═══════════════════════════════════════════════════════════
  // 8. Bus-role restrictions
  // ═══════════════════════════════════════════════════════════
  console.log("\n── 8. Bus-role account (bus04 / AIET-04) ─────────────");
  const bus = await browser.newWindowPage();
  await bus.setViewport(1440, 900);
  await login(bus, "bus04@aietbustracking.app", "/bus");
  await bus.waitFor(`document.body.innerText.includes("Final Student List")`, { timeout: 20000 });
  await bus.goto(`${BASE}/drivers`, { waitMs: 800 });
  await bus.waitFor(
    `document.querySelectorAll('[aria-label="Bus roster"] li').length === 10 && document.querySelectorAll('section[aria-label="Driver directory"] article').length === 10`,
    { timeout: 25000 }
  );
  await sleep(1100);
  let bs = await bus.eval(SNAP);
  check("bus role can open /drivers", bs.path === "/drivers", bs.path);
  check("bus role sees info alert naming AIET-04", /AIET-04/.test(bs.infoAlert || "") && /Only the transport office can move drivers between other buses/.test(bs.infoAlert || ""), bs.infoAlert);
  const ownRow = bs.roster.find((r) => r.bus === "AIET-04");
  check("own bus row tagged YOUR BUS + actionable", ownRow?.own === true && ownRow?.hasButton === true && ownRow?.buttonText === "Change", ownRow);
  const otherRows = bs.roster.filter((r) => r.bus !== "AIET-04");
  check("other 9 roster rows are read-only", otherRows.length === 9 && otherRows.every((r) => !r.hasButton && !r.own), otherRows.filter((r) => r.hasButton || r.own));
  const ownDriverCard = bs.cards.find((c) => c.text.includes("Your driver"));
  check("own driver card tagged Your driver + Your bus", ownDriverCard?.name === "Surya Prakash Reddy" && /AIET-04/.test(ownDriverCard?.text || "") && /your bus/i.test(ownDriverCard?.text || ""), ownDriverCard?.text);
  check("exactly one driver card has Your driver badge", bs.cards.filter((c) => /Your driver/.test(c.text)).length === 1);
  check("bus role still has Add driver button", (await bus.eval(`Array.from(document.querySelectorAll("button")).some(b => b.innerText.trim() === "Add driver")`)) === true);
  check("bus role desktop no overflow", !bs.overflowX);
  await bus.screenshot(`${OUT}/drivers-bus-desktop.png`);

  // Add driver modal: only own bus selectable
  await bus.clickText("Add driver", "button");
  await bus.waitFor(`!!document.querySelector('[role="dialog"]')`, { timeout: 5000 });
  await sleep(200);
  form = await bus.eval(FORM_SNAP);
  check("bus-role add modal presets own bus", form.busValue === "bus-04", form.busValue);
  check("bus-role bus options limited to No bus + AIET-04", JSON.stringify(form.busOptions.map((o) => o.v)) === JSON.stringify(["", "bus-04"]), form.busOptions);
  check("bus-role hint names AIET-04", /fixed driver on AIET-04/.test(form.busHint || ""), form.busHint);
  await bus.screenshot(`${OUT}/drivers-bus-add-modal.png`);
  await bus.pressKey("Escape", "Escape", 27);
  await bus.waitFor(`!document.querySelector('[role="dialog"]')`, { timeout: 5000 });

  // Editing a driver fixed to ANOTHER bus → assignment select locked
  await bus.eval(`document.querySelector('[aria-label="Edit ${d7}"]')?.click()`);
  await bus.waitFor(`document.querySelector('[role="dialog"] h2')?.innerText === "Edit driver"`, { timeout: 5000 });
  await sleep(200);
  form = await bus.eval(FORM_SNAP);
  check("other-bus driver: select disabled", form.busDisabled === true);
  check("other-bus driver: hint explains lock", /fixed to AIET-07/.test(form.busHint || "") && /Only the transport office can move them/.test(form.busHint || ""), form.busHint);
  check("other-bus driver: details still editable", form.nameDisabled === false);
  await bus.screenshot(`${OUT}/drivers-bus-locked-edit.png`);
  await bus.pressKey("Escape", "Escape", 27);
  await bus.waitFor(`!document.querySelector('[role="dialog"]')`, { timeout: 5000 });

  // Editing own driver → assignment select limited to own bus
  await bus.eval(`document.querySelector('[aria-label="Edit Surya Prakash Reddy"]')?.click()`);
  await bus.waitFor(`document.querySelector('[role="dialog"] h2')?.innerText === "Edit driver"`, { timeout: 5000 });
  await sleep(200);
  form = await bus.eval(FORM_SNAP);
  check("own driver: select enabled with own bus selected", form.busDisabled === false && form.busValue === "bus-04", [form.busDisabled, form.busValue]);
  check("own driver: options No bus + AIET-04", JSON.stringify(form.busOptions.map((o) => o.v)) === JSON.stringify(["", "bus-04"]), form.busOptions);
  check("own driver: hint says already fixed", /Already fixed to AIET-04/.test(form.busHint || ""), form.busHint);
  await bus.pressKey("Escape", "Escape", 27);
  await bus.waitFor(`!document.querySelector('[role="dialog"]')`, { timeout: 5000 });

  // Assign modal for own bus → only current + unassigned drivers offered
  await clickRosterButton(bus, "AIET-04");
  assign = await bus.eval(ASSIGN_SNAP);
  check("bus-role assign modal title", assign.title === "Change driver for AIET-04", assign.title);
  check("bus-role assign offers only No fixed driver + current", assign.labels.length === 2 && assign.labels[0].text.startsWith("No fixed driver") && assign.labels[1].text.startsWith("Surya Prakash Reddy"), assign.labels);
  check("bus-role assign has Add new driver link", assign.addNew === true);
  await bus.screenshot(`${OUT}/drivers-bus-assign-modal.png`);
  await bus.pressKey("Escape", "Escape", 27);
  await bus.waitFor(`!document.querySelector('[role="dialog"]')`, { timeout: 5000 });

  // ═══════════════════════════════════════════════════════════
  // 9. Mobile (390×844) admin layout + bottom sheet modal
  // ═══════════════════════════════════════════════════════════
  console.log("\n── 9. Mobile 390×844 ─────────────────────────────────");
  await admin.eval(`window.scrollTo(0, 0)`);
  await admin.setViewport(390, 844, { mobile: true, deviceScaleFactor: 2 });
  await sleep(1000);
  const mob = await admin.eval(`(() => {
    const rect = (el) => { if (!el) return null; const r = el.getBoundingClientRect(); return [Math.round(r.width), Math.round(r.height)]; };
    const kpiTops = Array.from(document.querySelectorAll('section[aria-label="Driver summary"] > div')).map(el => Math.round(el.getBoundingClientRect().top));
    const cards = document.querySelectorAll('section[aria-label="Driver directory"] article');
    const editBtn = document.querySelector('section[aria-label="Driver directory"] article button[aria-label^="Edit "]');
    const addBtn = Array.from(document.querySelectorAll("button")).find(b => b.innerText.trim() === "Add driver");
    const refreshBtn = Array.from(document.querySelectorAll("button")).find(b => /Refresh/.test(b.innerText));
    const chip = document.querySelector('[aria-label="Filter drivers"] button');
    const rosterBtn = document.querySelector('[aria-label="Bus roster"] button');
    const nav = document.querySelector(".app-bottom-nav");
    return {
      overflowX: document.documentElement.scrollWidth > innerWidth,
      scrollW: document.documentElement.scrollWidth, innerW: innerWidth,
      docH: document.documentElement.scrollHeight,
      kpiTops, kpiCols: new Set(kpiTops).size,
      cardCount: cards.length,
      cardWidth: cards[0] ? Math.round(cards[0].getBoundingClientRect().width) : null,
      addRect: rect(addBtn), refreshRect: rect(refreshBtn), editRect: rect(editBtn), chipRect: rect(chip),
      rosterBtnRect: rect(rosterBtn),
      searchRect: rect(document.querySelector("#driver-search")),
      navVisible: nav ? nav.getBoundingClientRect().height > 0 : false,
      filterCount: document.querySelectorAll('[aria-label="Filter drivers"] button').length,
    };
  })()`);
  console.log("  mobile metrics:", JSON.stringify(mob));
  check("mobile: no horizontal overflow", !mob.overflowX, [mob.scrollW, mob.innerW]);
  check("mobile: KPIs in 2 columns", mob.kpiCols === 2, mob.kpiTops);
  check("mobile: 10 single-column cards fit width", mob.cardCount === 10 && mob.cardWidth > 300 && mob.cardWidth <= 390, mob.cardWidth);
  check("mobile: Add button ≥ 44px tall", mob.addRect && mob.addRect[1] >= 44, mob.addRect);
  check("mobile: Refresh button ≥ 44px tall", mob.refreshRect && mob.refreshRect[1] >= 44, mob.refreshRect);
  check("mobile: edit icon target ≥ 44×44", mob.editRect && mob.editRect[0] >= 44 && mob.editRect[1] >= 44, mob.editRect);
  check("mobile: filter chip ≥ 44px tall", mob.chipRect && mob.chipRect[1] >= 44, mob.chipRect);
  check("mobile: roster button ≥ 44px tall", mob.rosterBtnRect && mob.rosterBtnRect[1] >= 44, mob.rosterBtnRect);
  check("mobile: search input ≥ 44px tall", mob.searchRect && mob.searchRect[1] >= 44, mob.searchRect);
  check("mobile: bottom nav visible", mob.navVisible === true);
  await admin.screenshot(`${OUT}/drivers-admin-mobile.png`);

  // Mobile modal → bottom sheet
  await admin.clickText("Add driver", "button");
  await admin.waitFor(`!!document.querySelector('[role="dialog"]')`, { timeout: 5000 });
  await sleep(450);
  const sheet = await admin.eval(`(() => {
    const d = document.querySelector('[role="dialog"]');
    const r = d.getBoundingClientRect();
    const body = d.children[1];
    const footer = d.children[2];
    const submit = d.querySelector('button[type="submit"]');
    const sr = submit.getBoundingClientRect();
    return {
      rect: { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height), vw: innerWidth, vh: innerHeight },
      anchoredBottom: Math.abs(r.bottom - innerHeight) <= 2,
      bodyScrollable: body ? body.scrollHeight >= body.clientHeight : null,
      bodyOverflowY: body ? getComputedStyle(body).overflowY : null,
      footerVisible: footer ? footer.getBoundingClientRect().bottom <= innerHeight + 1 : null,
      submitRect: [Math.round(sr.width), Math.round(sr.height)],
      overflowX: document.documentElement.scrollWidth > innerWidth,
      focusId: document.activeElement?.id || null,
    };
  })()`);
  console.log("  mobile modal:", JSON.stringify(sheet));
  check("mobile modal is a bottom sheet", sheet.rect.w === 390 && sheet.anchoredBottom === true && sheet.rect.h < 844, sheet.rect);
  check("mobile modal footer stays visible", sheet.footerVisible === true);
  check("mobile modal submit ≥ 44px", sheet.submitRect[1] >= 44, sheet.submitRect);
  check("mobile modal focus on name", sheet.focusId === "driver-name", sheet.focusId);
  await admin.screenshot(`${OUT}/drivers-admin-mobile-modal.png`);
  await admin.pressKey("Escape", "Escape", 27);
  await admin.waitFor(`!document.querySelector('[role="dialog"]')`, { timeout: 5000 });
  check("mobile modal closes with Escape", true);
  await admin.setViewport(1440, 900);
  await sleep(500);

  // ═══════════════════════════════════════════════════════════
  // 10. Console logs
  // ═══════════════════════════════════════════════════════════
  console.log("\n── 10. Console logs ──────────────────────────────────");
  const adminErrors = admin.logs.filter((l) => l.type === "exception" || l.type === "error");
  const busErrors = bus.logs.filter((l) => l.type === "exception" || l.type === "error");
  check("admin window: no console errors/exceptions", adminErrors.length === 0, adminErrors.slice(0, 5));
  check("bus window: no console errors/exceptions", busErrors.length === 0, busErrors.slice(0, 5));

  console.log(`\n═══════════════════════════════════════════════════════`);
  console.log(failures === 0 ? "ALL DRIVER CHECKS PASSED" : `${failures} CHECK(S) FAILED`);
} catch (err) {
  failures += 1;
  console.error("\nSCRIPT ERROR:", err?.stack || err);
} finally {
  await browser.close();
}
process.exit(failures === 0 ? 0 : 1);
