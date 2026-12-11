import { build } from "esbuild";
import { mkdir, copyFile, readFile, writeFile } from "node:fs/promises";
import { levels } from "./src/campaign.js";

const options = {
  entryPoints: ["src/app.js"],
  bundle: true,
  minify: true,
  target: "es2020",
  legalComments: "eof",
};
await mkdir("play", { recursive: true });
await build({ ...options, outfile: "play/game.js" });
await copyFile("node_modules/three/LICENSE", "play/three-LICENSE.txt");

// Share one HTML shell. Only the standalone build embeds the artwork and JS.
async function encode(path, type) {
  return "data:image/" + type + ";base64," + (await readFile(path)).toString("base64");
}
const crest = "./play/crest.svg";
const images = { [crest]: await encode(crest, "svg+xml") };
for (const level of levels) {
  const path = "./play/scenes/" + level.type + ".webp";
  images[path] = await encode(path, "webp");
}
const standalone = await build({
  ...options,
  write: false,
  define: { __EMBEDDED_ART__: JSON.stringify(images) },
});
const js = standalone.outputFiles[0].text.replace(/<\/script/gi, "<\\/script");
const css = await readFile("style.css", "utf8");
const licence = await readFile("play/three-LICENSE.txt", "utf8");
const html = (await readFile("index.html", "utf8"))
  .replaceAll(crest, images[crest])
  .replace(/<link\s+rel="stylesheet"[^>]*>/, () => "<style>" + css + "</style>")
  .replace(
    /<script\s+[^>]*src="\.\/play\/game\.js[^>]*>\s*<\/script>/,
    () => "<!-- Three.js\n" + licence + "-->\n<script>" + js + "</script>",
  );
if (/(src|href)="\.\//.test(html) || !html.includes(js) || !html.includes(css))
  throw new Error("离线版仍有外部资源或缺少脚本，请检查页面入口");
await mkdir("output", { recursive: true });
await writeFile("output/红衣守卫.html", html);
