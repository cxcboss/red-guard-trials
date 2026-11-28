import { build } from "esbuild";
import { fileURLToPath } from "node:url";
import { copyFile, readFile, writeFile } from "node:fs/promises";

const root = fileURLToPath(new URL("../", import.meta.url));
await build({
  absWorkingDir: root,
  entryPoints: ["wechat/src/main.js"],
  outfile: "wechat/runtime/game.js",
  inject: ["wechat/src/host.js"],
  bundle: true,
  target: "es2019",
  platform: "neutral",
  mainFields: ["module", "main"],
  conditions: ["browser"],
  format: "iife",
  minify: true,
  legalComments: "eof",
});
await copyFile(
  new URL("../node_modules/three/LICENSE", import.meta.url),
  new URL("runtime/three-LICENSE.txt", import.meta.url),
);

const configUrl = new URL("project.config.json", import.meta.url);
const template = JSON.parse(
  await readFile(new URL("project.template.json", import.meta.url), "utf8"),
);
let existing = {};
try {
  existing = JSON.parse(await readFile(configUrl, "utf8"));
} catch (error) {
  if (error.code !== "ENOENT") throw error;
}
const appid = process.env.WECHAT_GAME_APPID?.trim() || existing.appid;
if (appid) {
  if (!/^wx[0-9a-f]{16}$/i.test(appid))
    throw new Error("请填写本项目或专用测试号的小游戏 AppID。");
  await writeFile(
    configUrl,
    JSON.stringify({ ...template, ...existing, appid }, null, 2) + "\n",
  );
  console.log("微信小游戏已构建，可在开发者工具中导入 wechat 目录。");
} else {
  console.log(
    "微信小游戏已构建。首次导入开发者工具前，设置 WECHAT_GAME_APPID 并再执行一次 npm run build:wechat。",
  );
}
