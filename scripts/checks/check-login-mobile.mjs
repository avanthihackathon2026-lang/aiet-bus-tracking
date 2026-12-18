import { openBrowser, sleep } from "../cdp.mjs";

const OUT = "C:/Users/venka/AppData/Local/Temp/opencode";
const BASE = process.env.BASE_URL || "http://localhost:3100";

const browser = await openBrowser({ width: 390, height: 844 });
try {
  const page = await browser.newPage();
  await page.setViewport(390, 844, { mobile: true, deviceScaleFactor: 2 });
  await page.goto(`${BASE}/login`, { waitMs: 1200 });
  await sleep(800);
  await page.screenshot(`${OUT}/login-mobile.png`, { fullPage: true });

  // Interaction checks (client-side only)
  const results = {};

  // 1. Submit empty → inline validation
  await page.click('button[type="submit"]');
  await sleep(200);
  results.emptySubmitErrors = await page.eval(`Array.from(document.querySelectorAll('.error-text')).map(e => e.textContent.trim())`);

  // 2. Invalid email
  await page.fill("#login-email", "not-an-email");
  await page.fill("#login-password", "abc");
  await page.click('button[type="submit"]');
  await sleep(200);
  results.invalidEmailErrors = await page.eval(`Array.from(document.querySelectorAll('.error-text')).map(e => e.textContent.trim())`);

  // 3. Password show/hide toggle
  await page.click('button[aria-label="Show password"]');
  await sleep(150);
  results.passwordTypeAfterToggle = await page.eval(`document.querySelector('#login-password').type`);
  await page.click('button[aria-label="Hide password"]');

  // 4. Demo quick-fill button
  await page.eval(`Array.from(document.querySelectorAll('button')).find(b => b.title && b.title.includes('bus04@aietbustracking.app')).click()`);
  await sleep(250);
  results.afterQuickFill = await page.eval(`({
    email: document.querySelector('#login-email').value,
    password: document.querySelector('#login-password').value,
    notice: (document.querySelector('[role="status"]') || {}).innerText || null,
    focused: document.activeElement?.innerText?.trim() || document.activeElement?.tagName,
  })`);

  // 5. Forgot password mode
  await page.eval(`Array.from(document.querySelectorAll('button')).find(b => b.textContent.trim() === 'Forgot password?').click()`);
  await sleep(250);
  results.forgotMode = await page.eval(`({
    heading: document.querySelector('h2')?.textContent,
    pwFieldPresent: Boolean(document.querySelector('#login-password')),
  })`);
  await page.screenshot(`${OUT}/login-mobile-forgot.png`, { fullPage: true });

  const layout = await page.eval(`({
    viewport: [innerWidth, innerHeight],
    docScroll: [document.documentElement.scrollWidth, document.documentElement.scrollHeight],
    overflowX: document.documentElement.scrollWidth > innerWidth,
  })`);
  console.log(JSON.stringify({ results, layout }, null, 2));
  console.log("logs:", JSON.stringify(page.logs.slice(0, 6)));
} finally {
  await browser.close();
}
