import { chromium } from "playwright-core";
import { build } from "esbuild";
import { mkdir, writeFile } from "node:fs/promises";
import assert from "node:assert/strict";
const b = await chromium.launch({
  channel: process.env.GAME_BROWSER ? undefined : "chrome",
  executablePath: process.env.GAME_BROWSER,
});
try {
  const p = await b.newPage();
  const source = `
 import {GameAudio} from "./src/web/mix.js";
 import {tracks} from "./src/web/score.js";
 window.mixTest=async()=>{
   const ctx=new OfflineAudioContext(1,24000*22,24000);
   window.AudioContext=function(){return ctx};
   const settings={music:true,sound:true};
   const audio=new GameAudio(settings);
   audio.unlock();
   const heard=new Set(), measurements=[];
   let musicRef;
   const cue=(t,fn)=>ctx.suspend(t).then(()=>{fn();return ctx.resume()});
   cue(.3,()=>heard.add(audio.cue));
   for(let n=0;n<3;n++){
    cue(3+n*5,()=>{
      audio.enter({type:["run","sugar","bridge"][n]},n*3);
      heard.add(audio.cue);musicRef=audio.musicBus.gain.value;
    });
   }
   for(let [t,key] of [[3.35,"green"],[4,"step"],[4.35,"step"],[4.7,"step"],[5.05,"step"],[5.55,"warning"],[6,"red"],[7.45,"boost"],[8.9,"scratch"],[9.1,"scratch"],[10.6,"rope"],[11.4,"perfect"],[13.4,"jump"],[14.2,"land"],[15.1,"jump"],[15.9,"glass"],[17.4,"win"]]){
    cue(t,()=>audio.play(key));
   }
   for(const time of [5.44,5.64,7.1])cue(time,()=>measurements.push([audio.duck.gain.value,audio.musicBus.gain.value]));
   cue(16.3,()=>{audio.enter({type:"signal"}); heard.add(audio.cue)});
   for(const i of [0,1,2])cue(16.46+.29*i,()=>audio.play("signal",i));
   cue(18.4,()=>audio.setState("pause"));
   cue(19.35,()=>audio.setState("playing"));
   cue(20.6,()=>{settings.music=false;settings.sound=false;audio.sync();audio.play("red")});
   const buffer=await ctx.startRendering(), samples=buffer.getChannelData(0);
   let peak=0,pcm="";
   for(let i=0;i<samples.length;i++){
     peak=Math.max(peak,Math.abs(samples[i]));
     const v=Math.round(samples[i]*32767);
     pcm+=String.fromCharCode(v&255,(v>>8)&255);
   }
   const rms=(from,to)=>Math.sqrt(samples.slice(from*24000,to*24000).reduce((s,x)=>s+x*x,0)/((to-from)*24000));
   return {tracks:tracks.length,count:heard.size,musicRef,measurements,peak,pcm:btoa(pcm),levels:[[1,3],[4,6],[9,11],[14,16],[18.9,19.3],[19.75,20.4],[21.5,22]].map(a=>rms(...a))};
 }
 `;
  const code = await build({
    stdin: { contents: source, resolveDir: process.cwd() },
    bundle: true,
    write: false,
    platform: "browser",
  });
  await p.addScriptTag({ content: code.outputFiles[0].text });
  const { pcm, ...r } = await p.evaluate(() => window.mixTest());
  console.log(r);
  await mkdir("output/playwright", { recursive: true });
  await writeFile("output/playwright/mix.s16le", Buffer.from(pcm, "base64"));
  assert.equal(r.tracks, r.count);
  assert.ok(r.peak < 0.9 && r.peak > 0.1);
  const [before, dip, after] = r.measurements;
  assert.ok(before[0] > 0.96 && dip[0] < 0.51 && after[0] > 0.96);
  for (const [, gain] of r.measurements) assert.ok(Math.abs(gain - r.musicRef) < 0.002);
  assert.ok(r.levels.every((r, i) => (i === 4 || i === 6 ? r < 0.0001 : r > 0.01)));
} finally {
  await b.close();
}
