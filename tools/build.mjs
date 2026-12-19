import fs from "node:fs";
import {sampleFiles} from "../app/samples.js";
// A classic local script works in a file:// browser as well as the IDE sandbox.
fs.mkdirSync("web/samples",{recursive:true});
for(const name of sampleFiles){
 const data=fs.readFileSync("docs/media/"+name).toString("base64");
 const script="document.currentScript.mediaData="+JSON.stringify(data)+";";
 if(script.length>8*1024*1024)throw Error("Sample exceeds the IDE asset limit: "+name);
 fs.writeFileSync("web/samples/"+name+".js",script);
}
for(const [entry,name] of [["main","study"],["manifest","manifest"],["export","export"]]){
const r=await Bun.build({entrypoints:["app/"+entry+".js"],minify:true,format:"esm",target:"browser"});
if(!r.success)throw new AggregateError(r.logs);
const brand="data:image/svg+xml;base64,"+fs.readFileSync("web/icon.svg").toString("base64");
const js=(await r.outputs[0].text()).replace("__WORKSHOP_BRAND__",brand).replace(/<\/script/gi,"<\\/script");
const page=`<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light dark"><link rel="icon" href="data:,"><title>学习工坊</title><style>${["study","editor","player",...(entry==="main"?["reader","markdown"]:[])].map(name=>fs.readFileSync("app/"+name+".css","utf8")).join("\n")}</style></head><body><div id="app"></div><output id="status" role="status" hidden></output><script type="module">${js}</script></body></html>`;
fs.writeFileSync("web/"+name+".html",page);
console.log(name, Buffer.byteLength(page));
}
fs.copyFileSync("node_modules/@noble/hashes/LICENSE","web/noble-hashes-license.txt");
fs.copyFileSync("node_modules/@zip.js/zip.js/LICENSE","web/zip-js-license.txt");
fs.copyFileSync("node_modules/marked/LICENSE","web/marked-license.txt");

fs.copyFileSync("node_modules/lucide/LICENSE","web/lucide-license.txt");
