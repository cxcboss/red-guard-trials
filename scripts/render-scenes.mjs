// Render the level selector from the authored 3D sets and rigs, without HUD text.
import { chromium } from "playwright-core";
import { build } from "esbuild";
import { mkdir, writeFile } from "node:fs/promises";
import { levels } from "../src/campaign.js";

const folder = process.argv[2] || "play/scenes";
await mkdir(folder, { recursive: true });
const browser = await chromium.launch({
  channel: process.env.GAME_BROWSER ? undefined : "chrome",
  executablePath: process.env.GAME_BROWSER,
  args: ["--enable-unsafe-swiftshader"],
});
try {
  const page = await browser.newPage({ viewport: { width: 864, height: 472 } });
  page.on("pageerror", (e) => console.error(e));
  const { outputFiles } = await build({
    entryPoints: ["scripts/scene-camera.js"],
    bundle: true,
    write: false,
    target: "es2020",
  });
  await page.setContent(
    '<style>html,body{margin:0}canvas{position:absolute;inset:0;width:100%;height:100%}</style><canvas id="world"></canvas>',
  );
  await page.addScriptTag({ content: outputFiles[0].text });
  for (const level of levels) {
    const url = await page.evaluate((id) => window.photograph(id), level.id);
    await writeFile(folder + "/" + level.type + ".webp", Buffer.from(url.split(",")[1], "base64"));
  }
} finally {
  await browser.close();
}
