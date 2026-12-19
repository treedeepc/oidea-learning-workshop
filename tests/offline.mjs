import assert from "node:assert/strict";
import fs from "node:fs";
import {english,rust} from "../app/catalog.js";
import {parseCourse,serializeCourse,studentCopy} from "../app/atlas-course-format.js";
import {importFiles} from "../app/archives.js";
const {chromium}=await import(process.env.ATLAS_PLAYWRIGHT_MODULE||"playwright");
const browser=await chromium.launch({headless:true,channel:process.env.ATLAS_CHANNEL});
const page=await browser.newPage({locale:'zh-CN'});
const errors=[];
page.on("pageerror",e=>errors.push(e.message));
page.on("console",m=>{if(m.type()==="error")console.log(m.text().slice(0,140));});
page.setDefaultTimeout(4800);
try{
 const html=fs.readFileSync("web/study.html","utf8");
 const mock=`<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; media-src data:"><script>
 const db=new Map();
 let respond;
 window.openidea={onMessage(fn){respond=fn},postMessage(raw){
 const {op,key,value,requestId}=JSON.parse(raw);
 if(op==="open-export")return respond(JSON.stringify({requestId,data:false})); // Single-frame fallback.
 if(op==="put")db.set(key,value);else if(op==="remove")db.delete(key);else if(op!=="get")throw Error(op);
 respond(JSON.stringify({requestId,data:db.get(key)}));
 },saveFile({data}){window.exported=data;return true;}};
 </script>`;
 await page.route("http://localhost:12345/",r=>r.fulfill({contentType:"text/html",body:'<iframe sandbox="allow-scripts" style="width:1100px;height:700px"></iframe>'}));
 await page.goto('http://localhost:12345/');
 await page.locator("iframe").evaluate((f,body)=>f.srcdoc=body,html.replace("<head>",()=>"<head>"+mock));
 const ui=page.frameLocator("iframe");
 const click=name=>ui.getByRole("button",{name,exact:true}).first().click();
 await ui.locator(".hero").waitFor();
 const load=async data=>{
  await click("导入课程");
  await ui.locator('dialog input[type=file]').first().setInputFiles({name:"sample.oicourse",mimeType:"application/octet-stream",buffer:Buffer.from(JSON.stringify(data))});
  await ui.locator("dialog").waitFor({state:"hidden"});
 };
 const pkg=english(), rs=rust();
 await click("开始学习");await ui.locator(".lesson").waitFor();
 await ui.getByLabel("个人记录").fill("第一课笔记");
 await click("保存笔记");
 await click("下一课");await click("上一课");
 assert.equal(await ui.getByLabel("个人记录").inputValue(),"第一课笔记");
 const all=p=>p.stages.flatMap(g=>g.lessons);
 const sample={...pkg,id:"new.music",title:"音画练习",subject:"音乐",stages:[{id:"practice",title:"第一阶段",lessons:[{...all(pkg)[0],prerequisites:[],media:[...all(pkg),...all(rs)].flatMap(l=>l.media)}]}]};
 await load(sample);
 assert.equal(await ui.getByText("另存为 JSON").count(),0);
 await click("导出课程");await click("导出 ZIP");
 await ui.locator("dialog").waitFor({state:"hidden"});
 const zip=await ui.locator("body").evaluate(()=>Array.from(window.exported));
 assert.deepEqual(await importFiles(new File([Uint8Array.from(zip)],"saved.zip")),parseCourse(sample));
 assert.deepEqual(zip.slice(0,4),[80,75,3,4]);
 await click("导入课程");
 await ui.locator("dialog input[type=file]").first().setInputFiles({name:"media.zip",mimeType:"application/zip",buffer:Buffer.from(zip)});
 await ui.locator("dialog").waitFor({state:"hidden"});
 await ui.locator(".course-list button").first().click();
 for(const kind of ["audio","video"]){
  const media=ui.locator(kind);
  await media.waitFor({state:"attached"});
  assert.equal(await media.evaluate(n=>new Promise(resolve=>{
   const done=()=>resolve(n.duration>0&&Number.isFinite(n.duration));
   if(n.readyState>0)return done();
   n.onloadedmetadata=done;setTimeout(()=>resolve(false),2800);
  })),true,kind);
 }
 assert.deepEqual(errors,[]);
 console.log("PASS isolated plugin frame, offline notes, music course import/export, audio & video metadata");
}finally{await browser.close();}
