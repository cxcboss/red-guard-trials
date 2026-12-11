// npm run check:web [-- URL] runs against a production bundle in a clean browser profile.
import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { cookiePath } from "../src/staging.js";
import { levels, storageKey as key } from "../src/campaign.js";
import { pathToFileURL } from "node:url";
import { wardrobe } from "../src/uniforms.js";
const offline = process.argv[2] === "--offline";
const root = offline
  ? pathToFileURL("output/红衣守卫.html").href
  : process.argv[2] || "http://127.0.0.1:8176/";
const output = "output/playwright";
await mkdir(output, { recursive: true });
const browser = await chromium.launch({
  channel: process.env.GAME_BROWSER ? undefined : "chrome",
  executablePath: process.env.GAME_BROWSER,
  args: ["--enable-unsafe-swiftshader"],
});
const errors = [];

async function newPage(width = 1280, height = 720, touch = false) {
  const page = await browser.newPage({
    viewport: { width, height },
    timezoneId: "Asia/Shanghai",
    hasTouch: touch,
    isMobile: touch,
  });
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  page.setDefaultTimeout(9000);
  return page;
}
const read = (page) => page.evaluate((k) => JSON.parse(localStorage.getItem(k)), key);
async function boot(page) {
  if (offline) await page.context().setOffline(true);
  if (offline)
    page.on("request", (req) => {
      if (!req.url().startsWith("data:") && req.url() !== root) errors.push("外部请求 " + req.url());
    });
  await page.goto(root);
  await page.locator("#boot").waitFor({ state: "hidden" });
}
async function snapshot(page, name) {
  await page.waitForTimeout(320);
  await page.screenshot({ path: output + "/" + name + ".png" });
}
async function trace(page, pattern = 0) {
  const { width, height } = page.viewportSize();
  const r = Math.min(width * 0.255, height * 0.22);
  const points = cookiePath(pattern).filter((_, i) => i % 2 === 0);
  for (const [i, [x, y]] of points.entries()) {
    await page.mouse.move(width * 0.5 + r * x, height * 0.49 + r * y);
    if (!i) await page.mouse.down();
  }
  await page.mouse.up();
  await page.locator('#overlay[data-page="result"]').waitFor();
  assert.match(await page.locator(".result-title").innerText(), /成功|每日挑战完成/);
}

try {
  const page = await newPage();
  const click = (selector) => page.locator(selector).click();
  const esc = () => page.keyboard.press("Escape");
  await boot(page);
  await snapshot(page, offline ? "offline" : "desktop");
  assert.equal(
    await page.evaluate(
      () => [...document.images].filter((img) => !img.complete || !img.naturalWidth).length,
    ),
    0,
  );
  for (const [width, height] of [
    [320, 568],
    [375, 812],
    [390, 844],
    [768, 1024],
    [844, 390],
    [667, 375],
    [1024, 768],
    [1280, 720],
    [1920, 1080],
  ]) {
    await page.setViewportSize({ width, height });
    for (const tab of ["tour", "night", "daily", "free"]) {
      await click("#" + tab);
      const outside = await page.evaluate(() =>
        Array.from(document.querySelectorAll("#home button"))
          .filter((el) => {
            const rect = el.getBoundingClientRect();
            return (
              rect.width &&
              (rect.top < -1 ||
                rect.left < -1 ||
                rect.right > innerWidth + 1 ||
                rect.bottom > innerHeight + 1 ||
                rect.height < 43 ||
                rect.width < 43)
            );
          })
          .map((el) => el.outerHTML.slice(0, 160)),
      );
      assert.deepEqual(outside, [], width + "x" + height + " " + tab + ": " + outside);
    }
  }
  console.log("9 个视口的主控件、零点和每日挑战均在可用范围内");
  await page.setViewportSize({ width: 1024, height: 660 });
  for (const l of levels) {
    await click('.board [data-action="level-' + l.id + '"]');
    await click("#start");
    assert.equal(await page.locator("#round-label").textContent(), l.name);
    await page.waitForTimeout(220);
    if ([1, 3, 4, 5, 7].includes(l.id)) await snapshot(page, l.type);
    await click("#pause");
    await page.locator('[data-action="home"]').focus();
    await page.keyboard.press("Tab");
    assert.equal(await page.evaluate(() => document.activeElement.id), "close");
    await esc();
    assert.equal(await page.locator("#overlay").isVisible(), false);
    await esc();
    await click('[data-action="home"]');
  }
  console.log("9 个关卡均能进入、暂停、恢复、返回大厅，弹窗焦点有效");
  await click('.board [data-action="level-7"]');
  await click("#start");
  await page.waitForTimeout(1100);
  assert.equal(await page.locator("#timer").innerText(), "00:30");
  await trace(page);
  const first = await read(page);
  assert.ok(first.records[7] > 0 && first.completed[7].wins === 1 && first.coins === 57);
  await snapshot(page, "won");
  await click('[data-action="retry"]');
  await page.mouse.move(512, 660 * 0.49);
  await page.mouse.down();
  await page.locator('#overlay[data-page="result"]').waitFor();
  await page.mouse.up();
  assert.match(await page.locator(".result-detail").innerText(), /受压/);
  assert.deepEqual(await read(page), { ...first, selected: 7 });
  await click('[data-action="retry"]');
  await trace(page, 1);
  const second = await read(page);
  assert.equal(second.coins, first.coins * 2);
  assert.ok(second.records[7] <= first.records[7]);
  await click('[data-action="home"]');
  await click('[data-page="gear"]');
  await click('[data-action="up-capacity"]');
  await esc();
  const upgraded = await read(page);
  assert.equal(upgraded.coins, second.coins - 70);
  assert.equal(upgraded.capacity, 1);
  await click('[data-page="skins"]');
  await click('[data-action="skin-4"]');
  await page.locator("#skin-turn").press("ArrowRight");
  await esc();
  await page.reload();
  await page.locator("#boot").waitFor({ state: "hidden" });
  assert.equal((await read(page)).skin, 4);
  await click("#free");
  await click('[data-page="records"]');
  assert.match(await page.locator('[data-page="records"] [data-action="level-7"]').innerText(), /秒/);
  await esc();
  console.log("指针通关糖饼、失败重试、最佳纪录、扣币升级和换装持久化通过");
  await click(".board [data-action=level-5]");
  for (const duringBoot of [true, false]) {
    // Cover both a loss in the first draw's animation frame and a later reset.
    if (!duringBoot) {
      await click("#start");
      await page.waitForTimeout(400);
    }
    await page.evaluate((early) => {
      window.loss = document
        .querySelector("#world")
        .getContext("webgl2")
        .getExtension("WEBGL_lose_context");
      if (early)
        requestAnimationFrame(() => {
          requestAnimationFrame(() => window.loss.loseContext());
          document.querySelector("#start").click();
        });
      else window.loss.loseContext();
    }, duringBoot);
    await page.locator("#reload").waitFor();
    assert.equal(await page.locator("#boot-label").textContent(), "图形连接中断");
    await page.waitForTimeout(250);
    await page.evaluate(() => window.loss.restoreContext());
    await page.locator("#boot").waitFor({ state: "hidden" });
    await page.locator("[data-action=resume]").click();
    await page.waitForTimeout(300);
    assert.equal(await page.locator("#timer").innerText(), "00:35");
    assert.equal(await page.locator("#boot").isVisible(), false);
    await page.click("#pause");
    await page.click("[data-action=home]");
  }
  console.log("WebGL 中断后可恢复，手动局保留暂停状态");
  await page.close();
  const mobile = await newPage(390, 844, true);
  await boot(mobile);
  await snapshot(mobile, "mobile");
  await mobile.tap("#free");
  await mobile.tap('[data-page="levels"]');
  await mobile.tap('#sheet [data-action="level-5"]');
  await mobile.tap("#start");
  const cdp = await mobile.context().newCDPSession(mobile);
  const touch = (type) =>
    cdp.send("Input.dispatchTouchEvent", {
      type,
      touchPoints: type === "touchStart" ? [{ x: 190, y: 530 }] : [],
    });
  await touch("touchStart");
  await mobile.waitForFunction(() => document.querySelector("#goal").textContent.includes("前进 · 1"));
  await touch("touchCancel");
  await mobile.waitForFunction(() => document.querySelector("#goal").textContent.includes("按住前进"));
  const progress = await mobile.locator("#goal").textContent();
  await mobile.waitForTimeout(600);
  assert.equal(await mobile.locator("#goal").textContent(), progress);
  await mobile.tap("#pause");
  await mobile.tap('[data-action="home"]');
  await mobile.tap("#daily");
  await snapshot(mobile, "mobile-daily");
  await mobile.tap("#start");
  await mobile.tap("#pause");
  assert.equal(await mobile.locator('[data-setting="auto"]').count(), 0);
  await mobile.close();
  console.log("模拟触屏选关、松手取消、每日手动限制通过");
  const daily = await newPage(1024, 660);
  await daily.clock.setFixedTime("2026-12-13T12:00:00+08:00");
  await boot(daily);
  await daily.click("#free");
  await daily.click("#settings");
  await daily.click('[data-setting="auto"]');
  await daily.keyboard.press("Escape");
  await daily.click("#daily");
  await daily.click("#start");
  assert.equal(await daily.locator("#round-label").innerText(), "糖饼挑战");
  await trace(daily, 1);
  await daily.keyboard.press("Escape");
  assert.equal(await daily.locator("#start").innerText(), "继续挑战");
  await daily.reload();
  await daily.click("#daily");
  assert.equal(await daily.locator("#start").innerText(), "继续挑战");
  const saved = await read(daily);
  assert.equal(saved.daily.step, 1);
  assert.equal(saved.settings.auto, true);
  assert.equal(saved.selected, 0);
  await daily.close();
  console.log("每日首关手动通关后可刷新续玩，自由选关和自动设置保留");
  const fitting = await newPage(320, 568, true);
  await boot(fitting);
  await fitting.tap("#settings");
  const mixer = fitting.locator("[data-range=musicVolume]");
  await mixer.press("End");
  await mixer.press("ArrowLeft");
  await fitting.locator("[data-range=soundVolume]").press("Home");
  await fitting.locator("[data-range=gain]").press("Home");
  await fitting.tap('[data-setting="music"]');
  await snapshot(fitting, "settings-small");
  assert.equal(
    await fitting.evaluate(
      () =>
        document.querySelector("#sheet-body").scrollWidth >
        document.querySelector("#sheet-body").clientWidth,
    ),
    false,
  );
  await fitting.reload();
  await fitting.tap("#settings");
  assert.equal(await mixer.inputValue(), "99");
  assert.equal(await fitting.locator("[data-range=soundVolume]").inputValue(), "0");
  assert.equal(await fitting.locator("[data-range=gain]").inputValue(), "55");
  assert.equal(await fitting.locator("[data-setting=music]").getAttribute("aria-checked"), "false");
  await fitting.keyboard.press("Escape");
  console.log("窄屏音量、静音、灵敏度可独立保存");
  await fitting.evaluate(
    (k) => localStorage.setItem(k, JSON.stringify({ schema: 2, coins: 999999999 })),
    key,
  );
  await fitting.reload();
  await fitting.tap('[data-page="skins"]');
  for (const [i, u] of wardrobe.entries()) {
    await fitting.tap('[data-action="skin-' + i + '"]');
    assert.equal(await fitting.locator("#skin-name").innerText(), u.name);
    if (!u.cost) continue;
    const before = await read(fitting);
    assert.ok(!before.owned.includes(i));
    await fitting.tap('[data-action="buy-' + i + '"]');
    const after = await read(fitting);
    assert.equal(after.coins, before.coins - u.cost);
    assert.equal(after.skin, i);
    assert.ok(after.owned.includes(i));
  }
  await fitting.reload();
  await fitting.tap('[data-page="skins"]');
  assert.equal(await fitting.locator(".skin-option .i-lock").count(), 0);
  await snapshot(fitting, "uniforms-small");
  await fitting.close();
  console.log("八套试穿、三套解锁，极大余额和刷新通过");
  const blocked = await newPage(360, 740);
  await blocked.addInitScript(() =>
    Object.defineProperty(window, "localStorage", {
      get() {
        throw new DOMException("Blocked", "SecurityError");
      },
    }),
  );
  await boot(blocked);
  await blocked.click("#settings");
  await blocked.click('[data-setting="music"]');
  assert.match(await blocked.locator("#notice").textContent(), /无法保存/);
  await blocked.close();
  assert.deepEqual(errors, []);
  console.log("禁用存储仍可运行，无页面或控制台错误");
} finally {
  await browser.close();
}
