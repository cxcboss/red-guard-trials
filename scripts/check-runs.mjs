import assert from "node:assert/strict";
import { levels } from "../src/campaign.js";
import { chromium } from "playwright-core";
import { build } from "esbuild";
import { readFile } from "node:fs/promises";
const b = await chromium.launch({
  channel: process.env.GAME_BROWSER ? undefined : "chrome",
  executablePath: process.env.GAME_BROWSER,
  args: ["--enable-unsafe-swiftshader"],
});
try {
  const page = await b.newPage({ viewport: { width: 390, height: 844 } });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  const source = `
    import {WebWorld} from "./src/web/studio.js";
    import {WebRound} from "./src/web/play.js";
    import {beginRun,finishRun,openProfile} from "./src/web/session.js";
    const data=openProfile({getItem(){return null}});
    data.settings.auto=true;
    const world=new WebWorld(document.querySelector("canvas"),null,data.settings);
    window.simulate=(id)=>{
      let seed=9950;
      Math.random=()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296);
      data.selected=id;
      world.simulationOnly=true;
      let outcome;
      const run=beginRun(data,false);
      const round=new WebRound(run,world,{play(){}},r=>{outcome=finishRun(data,run,round,r.win)});
      for(let n=0;n<5000&&!round.ended;n++)round.update(1/30);
      return {seconds:round.elapsed.toFixed(1),reason:round.ending?.reason,ended:round.ended,win:outcome?.win,payout:outcome?.payout,records:data.records};
    }
  `;
  await page.setContent(
    (await readFile("index.html", "utf8")).replace(/<script[\s\S]+/, "").replace(/<link.*>/g, ""),
  );
  const bundle = await build({
    stdin: { contents: source, resolveDir: process.cwd() },
    write: false,
    bundle: true,
    platform: "browser",
  });
  await page.addScriptTag({ content: bundle.outputFiles[0].text });
  for (const level of levels) {
    const result = await page.evaluate((id) => window.simulate(id), level.id);
    assert.ok(result.ended && result.win && result.payout > 0, level.name + JSON.stringify(result));
    assert.deepEqual(result.records, {});
    console.log(level.name, result.seconds + " 秒", "通过");
  }
  assert.deepEqual(errors, []);
} finally {
  await b.close();
}
