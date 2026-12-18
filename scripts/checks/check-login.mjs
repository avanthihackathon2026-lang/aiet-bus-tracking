import { openBrowser, sleep } from "../cdp.mjs";

const OUT = "C:/Users/venka/AppData/Local/Temp/opencode";
const BASE = process.env.BASE_URL || "http://localhost:3100";

const browser = await openBrowser({ width: 1440, height: 900 });
try {
  const page = await browser.newPage();
  await page.setViewport(1440, 900);
  await page.goto(`${BASE}/login`, { waitMs: 800 });

  // Wait for the Remotion animation to advance a few seconds in real time
  await sleep(4500);
  const anim = await page.eval(`(() => {
    const root = document.querySelector('[aria-label^="Animated preview"]');
    if (!root) return null;
    const cam = Array.from(root.querySelectorAll('div')).find(d => (d.getAttribute('style') || '').includes('transform-origin'));
    return cam ? cam.getAttribute('style').slice(0, 160) : null;
  })()`);
  console.log("animation camera style after 4.5s:", anim);
  await page.screenshot(`${OUT}/login-desktop-anim.png`);

  // Layout checks
  const layout = await page.eval(`(() => {
    const aside = document.querySelector('aside');
    const main = document.querySelector('main');
    return {
      viewport: [innerWidth, innerHeight],
      docScroll: [document.documentElement.scrollWidth, document.documentElement.scrollHeight],
      asideScroll: aside ? [aside.scrollHeight, aside.clientHeight] : null,
      mainScroll: main ? [main.scrollHeight, main.clientHeight] : null,
    };
  })()`);
  console.log("desktop layout:", JSON.stringify(layout));
  console.log("logs:", JSON.stringify(page.logs.slice(0, 8)));
} finally {
  await browser.close();
}
