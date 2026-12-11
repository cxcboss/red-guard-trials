// Exercise a real background tab without DevTools focus emulation or altered timer limits.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as wait } from "node:timers/promises";

const profile = await mkdtemp(join(tmpdir(), "guard-background-"));
const browser = spawn(process.env.GAME_BROWSER || "google-chrome", [
  "--remote-debugging-port=0", "--user-data-dir=" + profile,
  "--enable-unsafe-swiftshader", "--no-first-run", "--no-default-browser-check", "about:blank",
], {stdio:"ignore"});
let socket;
const exited = new Promise(resolve => {
  browser.once("exit", resolve);
  browser.once("error", resolve);
});
try {
  let port;
  for (let attempt = 0; attempt < 100 && !port; attempt++) {
    try { port = (await readFile(join(profile, "DevToolsActivePort"), "utf8")).split("\n")[0].trim(); }
    catch { await wait(150); }
  }
  assert.ok(port, "浏览器未启动");
  const version = await (await fetch("http://127.0.0.1:" + port + "/json/version")).json();
  console.log(process.platform, version.Browser);
  socket = new WebSocket(version.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = reject; });
  const pending = new Map();
  let sequence = 0;
  socket.onmessage = event => {
    const message = JSON.parse(event.data);
    if (!message.id) return;
    const request = pending.get(message.id);
    pending.delete(message.id);
    if (message.error) request.reject(Error(message.error.message));
    else request.resolve(message.result);
  };
  function send(method, params = {}, sessionId) {
    const id = ++sequence;
    return new Promise((resolve, reject) => {
      pending.set(id, { resolve, reject });
      socket.send(JSON.stringify({ id, method, params, sessionId }));
    });
  }
  const targets = await send("Target.getTargets");
  const game = targets.targetInfos.find(target => target.type === "page").targetId;
  const { sessionId } = await send("Target.attachToTarget", { targetId: game, flatten: true });
  const page = (method, params) => send(method, params, sessionId);
  async function evaluate(expression) {
    const value = await page("Runtime.evaluate", { expression, returnByValue: true });
    if (value.exceptionDetails) throw Error(value.exceptionDetails.exception?.description || expression);
    return value.result.value;
  }
  async function until(expression, timeout = 15000) {
    const end = Date.now() + timeout;
    while (Date.now() < end) {
      if (await evaluate(expression)) return;
      await wait(200);
    }
    throw Error(expression + " | " + await evaluate("document.visibilityState+' '+document.body.innerText"));
  }
  const other = (await send("Target.createTarget", { url: "about:blank", background: true })).targetId;
  const activate = targetId => send("Target.activateTarget", { targetId });
  const click = selector => evaluate("document.querySelector(" + JSON.stringify(selector) + ").click()");
  await activate(game);
  await page("Page.navigate", { url: process.argv[2] || "http://127.0.0.1:18437/" });
  await until('document.querySelector("#boot")?.hidden');
  await click("#free");
  await click("#start");
  await activate(other);
  await until("document.hidden");
  await until('document.querySelector("#sheet-title").textContent === "游戏已暂停"');
  await activate(game);
  await until("!document.hidden");
  await click("[data-setting=auto]");
  await click("[data-action=resume]");
  await activate(other);
  await until("document.hidden");
  await wait(1600);
  await page("Page.setWebLifecycleState", { state: "frozen" });
  await wait(5500);
  await page("Page.setWebLifecycleState", { state: "active" });
  await until("document.hidden");
  await until('JSON.parse(localStorage.getItem("red-guard-trials-v1"))?.completed?.[0]?.wins === 1', 45000);
  assert.equal(await evaluate("document.hidden"), true);
  // Leave time for the first bridge preview and landing.
  await wait(11000);
  await activate(game);
  await until("!document.hidden");
  await until('document.querySelector("#round-label").textContent === "玻璃桥" && /[1-9] \\/ 9/.test(document.querySelector("#goal").textContent)', 8000);
  assert.equal(await evaluate('JSON.parse(localStorage.getItem("red-guard-trials-v1")).completed[0].wins'), 1);
  assert.equal(await evaluate('document.querySelector("#instruction").textContent'), "");
  await click("#pause");
  await activate(other);
  await wait(1500);
  assert.equal(await evaluate('document.querySelector("#sheet-title").textContent'), "游戏已暂停");
  console.log("后台训练结算一次，玻璃桥已跃过首格，手动暂停有效");
} finally {
  socket?.close();
  browser.kill();
  await exited;
  await rm(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }).catch(() => {});
}
