// Play through the production UI. Only the bridge fixture starts from a prepared save.
import { chromium } from "playwright-core";
import { mkdir } from "node:fs/promises";
import assert from "node:assert/strict";
import { storageKey } from "../src/campaign.js";
import { cookiePath } from "../src/staging.js";
const url = process.argv[2] || "http://127.0.0.1:8176/";
const dir = "output/playwright";
await mkdir(dir, { recursive: true });
const browser = await chromium.launch({
  channel: process.env.GAME_BROWSER ? undefined : "chrome",
  executablePath: process.env.GAME_BROWSER,
  args: ["--enable-unsafe-swiftshader"],
});
const page = await browser.newPage({ viewport: { width: 1024, height: 660 }, hasTouch: true });
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
const read = () => page.evaluate((k) => JSON.parse(localStorage.getItem(k)), storageKey);
const shot = async (name) => {
  await page.waitForTimeout(350);
  await page.screenshot({ path: dir + "/" + name + ".png" });
};
const press = (selector) => page.locator(selector).click();
const overlay = page.locator('#overlay[data-page="result"]');
const done = async (win = true) => {
  await overlay.waitFor();
  assert.equal(await page.locator(".result-title.won").isVisible(), win, await overlay.innerText());
};
page.setDefaultTimeout(12000);
try {
  await page.goto(url);
  await press(".poster");
  assert.equal(await page.locator("[data-action=stage-1]").isDisabled(), true);
  await press("[data-action=stage-0]");
  await press("#start");
  for (let i = 0; i < 7; i++) {
    await page.waitForFunction(
      () =>
        document.querySelector("#guide").dataset.state === "go" ||
        document.querySelector("#overlay[data-page=result]"),
    );
    if (await overlay.isVisible()) break;
    await page.keyboard.down("Space");
    await page.waitForFunction(
      () =>
        document.querySelector("#guide").dataset.state !== "go" ||
        document.querySelector("#overlay[data-page=result]"),
    );
    await page.keyboard.up("Space");
    if (await overlay.isVisible()) break;
  }
  await done();
  assert.ok((await read()).tour[0] >= 2);
  await shot("tour-win");
  console.log("空格冲刺", (await read()).tour);
  await press("[data-action=next]");
  for (const [i, [x, y]] of cookiePath()
    .filter((_, i) => i % 2 === 0)
    .entries()) {
    await page.mouse.move(512 + x * 660 * 0.22, 660 * 0.49 + y * 660 * 0.22);
    if (!i) await page.mouse.down();
  }
  await page.mouse.up();
  await done();
  assert.equal((await read()).tour[1], 3);
  await page.reload();
  await press("#start");
  assert.equal(await page.locator("#round-label").textContent(), "拔河对决");
  for (let i = 0; i < 7; i++) {
    await page.waitForFunction(() => {
      if (document.querySelector("#overlay[data-page=result]")) return true;
      if (document.querySelector("#event-pad").dataset.rest !== "false") return false;
      const band = document.querySelector("#zone").getBoundingClientRect();
      return (
        Math.abs(
          document.querySelector("#needle").getBoundingClientRect().left - band.x - band.width * 0.5,
        ) <
        band.width * 0.21
      );
    });
    if (await overlay.isVisible()) break;
    const before = await page.locator("#goal").innerText();
    await page.keyboard.press("Space");
    await page.waitForFunction(
      (previous) => document.querySelector("#goal").innerText !== previous,
      before,
    );
  }
  await done();
  assert.match(await overlay.innerText(), /赛段完成/);
  assert.ok((await read()).tour[2] > 0);
  await shot("chapter");
  await press("[data-action=home]");
  await press(".poster");
  assert.ok(await page.locator("[data-action=stage-3]").isEnabled());
  assert.ok(await page.locator("[data-action=stage-4]").isDisabled());
  await shot("schedule");
  console.log("一笔脱模，刷新续玩，拔河，解锁晋级赛", (await read()).tour);
  await page.evaluate((key) => {
    const data = JSON.parse(localStorage.getItem(key));
    data.tour.push(1, 2, 3);
    localStorage.setItem(key, JSON.stringify(data));
  }, storageKey);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.reload();
  await press("#start");
  const arrows = async (n) => {
    await page.waitForFunction((count) => {
      const nodes = [...document.querySelectorAll("#steps span")];
      return nodes.length === count && nodes.every((s) => ["←", "→"].includes(s.textContent));
    }, n);
    return (await page.locator("#steps span").allTextContents()).map((k) =>
      k === "←" ? "left" : "right",
    );
  };
  const first = await arrows(2);
  await page.tap(first[0] === "left" ? "#right" : "#left");
  await done(false);
  assert.equal((await read()).tour.length, 6);
  await page.tap("[data-action=retry]");
  for (const n of [2, 3, 4]) {
    const path = await arrows(n);
    if (n === 4) await shot("crossing");
    for (const lane of path) await page.tap("#" + lane);
  }
  await done();
  assert.ok((await read()).tour[6] >= 1);
  console.log("触控过桥，选错失败，重试三段跳跃通过", (await read()).tour);
  assert.deepEqual(errors, []);
} catch (e) {
  console.log(await page.locator("body").innerText(), errors);
  await shot("tour-error");
  throw e;
} finally {
  await browser.close();
}
