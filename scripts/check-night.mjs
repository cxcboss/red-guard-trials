// Full night shift in a real browser, responding to the displayed game cues.
// Seed only the main campaign and initial shift, never the stage outcomes.
import { chromium } from "playwright-core";
import { mkdir } from "node:fs/promises";
import assert from "node:assert/strict";
import { storageKey } from "../src/campaign.js";
import { cookiePath } from "../src/staging.js";
const root = process.argv[2] || "http://127.0.0.1:8176/";
const output = "output/playwright";
await mkdir(output, { recursive: true });
const browser = await chromium.launch({
  channel: process.env.GAME_BROWSER ? undefined : "chrome",
  executablePath: process.env.GAME_BROWSER,
  args: ["--enable-unsafe-swiftshader"],
});
const width = 920,
  height = 620;
const followSignal = process.argv.includes("--signal");
const page = await browser.newPage({ viewport: { width, height }, hasTouch: true });
page.setDefaultTimeout(16000);
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
page.on("console", (m) => {
  if (m.type() === "error") errors.push(m.text());
});
const click = (s) => page.locator(s).click();
const save = () => page.evaluate((k) => JSON.parse(localStorage.getItem(k)), storageKey);
const shot = async (name) => {
  await page.waitForTimeout(300);
  return page.screenshot({ path: output + "/" + name + ".png" });
};
const done = async (step) => {
  await page.locator(".result-title.won").waitFor();
  const data = await save();
  assert.equal(data.night.step, step);
  assert.equal(data.settings.auto, true);
  console.log(
    await page.locator("#sheet-title").textContent(),
    await page.locator(".result-title").innerText(),
  );
};
try {
  await page.goto(root);
  await click("#night");
  assert.equal(await page.locator("#start").isDisabled(), true);
  await page.evaluate(
    (k) =>
      localStorage.setItem(
        k,
        JSON.stringify({
          schema: 2,
          settings: { auto: true },
          tour: [2, 1, 3, 1, 2, 1],
          night: { seed: 0x8712bce },
        }),
      ),
    storageKey,
  );
  await page.reload();
  await click("#night");
  if (!followSignal) await click("[data-action=route-1]");
  await click("#start");
  if (followSignal) {
    await shot("night-sprint");
    for (let i = 0; i < 10; i++) {
      await page.waitForFunction(
        () =>
          document.getElementById("guide").dataset.state === "go" ||
          document.querySelector(".result-title"),
      );
      if (await page.locator(".result-title").count()) break;
      await page.keyboard.down("Space");
      await page.waitForFunction(
        () =>
          document.getElementById("guide").dataset.state !== "go" ||
          document.querySelector(".result-title"),
      );
      await page.keyboard.up("Space");
      if (await page.locator(".result-title").count()) break;
    }
    await done(1);
    await click("[data-action=next]");
  }
  await click("#pause");
  assert.equal(await page.locator("[data-setting=auto]").count(), 0);
  await click("[data-action=resume]");
  assert.equal(await page.evaluate(() => document.activeElement.id), "feedback");
  for (let i = 0; i < 7; i++) {
    await page.waitForFunction(() => {
      if (document.querySelector(".result-title")) return true;
      if (document.querySelector("#event-pad").dataset.rest !== "false") return false;
      const band = document.querySelector("#zone").getBoundingClientRect();
      const pointer = document.querySelector("#needle").getBoundingClientRect();
      return Math.abs(pointer.left - band.left - band.width * 0.5) < band.width * 0.21;
    });
    if (await page.locator(".result-title").count()) break;
    const before = await page.locator("#goal").innerText();
    await page.keyboard.press("Space");
    await page.waitForFunction(
      (previous) => document.querySelector("#goal").innerText !== previous,
      before,
    );
  }
  if (!followSignal) {
    await done(1);
    await page.reload();
    await click("#night");
    assert.equal(await page.locator("[data-action=route-0]").isDisabled(), true);
    await click("#start");
    const prompt = await page.locator("#instruction").textContent();
    const pattern = prompt.includes("花") ? 1 : 2;
    const r = Math.min(width * 0.255, height * 0.22);
    for (const [i, [x, y]] of cookiePath(pattern)
      .filter((_, i) => i % 2 === 0)
      .entries()) {
      await page.mouse.move(width * 0.5 + r * x, height * 0.49 + r * y);
      if (!i) await page.mouse.down();
    }
    await page.mouse.up();
  }
  await done(2);
  await page.setViewportSize({ width: 390, height: 844 });
  await click("[data-action=next]");
  for (const n of [4, 5]) {
    await page.waitForFunction((n) => {
      const cells = Array.from(document.querySelectorAll("#steps span"));
      return cells.length === n && cells.every((c) => ["→", "←"].includes(c.textContent));
    }, n);
    const lanes = await page.locator("#steps span").allTextContents();
    if (n === 4) {
      await page.tap("#recall");
      await page.waitForFunction(
        () =>
          document.querySelector("#steps").textContent.includes("→") ||
          document.querySelector("#steps").textContent.includes("←"),
      );
      assert.equal(await page.locator("#recall").isDisabled(), true);
    } else await shot("night-bridge");
    for (const lane of lanes) await page.tap(lane === "→" ? "#right" : "#left");
  }
  await done(3);
  await click("[data-action=next]");
  for (const n of [3, 4, 5]) {
    const keys = await page.evaluate(
      () =>
        new Promise((resolve, reject) => {
          const timeout = setTimeout(() => reject(new Error("回声室未切换到输入")), 12000);
          const phrase = [];
          let prev = -1;
          function sample() {
            const keys = [...document.querySelectorAll(".relay button")];
            if (keys[0] && !keys[0].disabled) {
              clearTimeout(timeout);
              resolve(phrase);
              return;
            }
            const lit = keys.findIndex((k) => k.dataset.lit === "true");
            if (
              lit !== prev &&
              lit >= 0 &&
              (!keys[0] || !document.querySelector("#echo-progress .done"))
            )
              phrase.push(lit);
            prev = lit;
            requestAnimationFrame(sample);
          }
          sample();
        }),
    );
    // The previous key may still light briefly on a successful input.
    assert.ok(keys.length >= n);
    const phrase = keys.slice(-n);
    for (const i of phrase) {
      if (n === 3) await page.tap("#key-" + i);
      else await page.keyboard.press(String(i + 1));
    }
  }
  await done(0);
  const data = await save();
  assert.ok(data.night.best[followSignal ? 0 : 1] > 0);
  assert.equal(data.coins, 400);
  await shot("night-end");
  await click("[data-action=home]");
  await click("[data-page=archive].dock-item");
  assert.match(
    await page.locator("#sheet-body").innerText(),
    followSignal ? /传遍了赛场/ : /走出了大门/,
  );
  await shot("night-archive");
  assert.deepEqual(errors, []);
} catch (e) {
  console.log(await page.locator("body").innerText(), errors);
  await shot("night-error");
  throw e;
} finally {
  await browser.close();
}
