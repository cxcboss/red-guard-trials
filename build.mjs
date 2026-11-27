import { build } from "esbuild";
import { mkdir, copyFile } from "node:fs/promises";
await mkdir("play", { recursive: true });
await build({
  entryPoints: ["src/app.js"],
  bundle: true,
  minify: true,
  target: "es2020",
  outfile: "play/game.js",
  legalComments: "eof",
});
await copyFile("node_modules/three/LICENSE", "play/three-LICENSE.txt");
