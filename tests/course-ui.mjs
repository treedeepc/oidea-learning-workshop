import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {starter} from "../app/template.js";
import {projectFiles,importFiles} from "../app/archives.js";
const {chromium}=await import(process.env.ATLAS_PLAYWRIGHT_MODULE||"playwright");
const browser=await chromium.launch({headless:true,channel:process.env.ATLAS_CHANNEL});
const errors=[];
try{
 const p=await browser.newPage({locale:"zh-CN",viewport:{width:1140,height:790}});
 p.on("pageerror",e=>errors.push(e.message));
 p.setDefaultTimeout(10000);
 const click=name=>p.getByRole("button",{name,exact:true}).first().click();
 await p.goto(new URL("../web/study.html",import.meta.url).href);
 await click("添加材料");
 const footer=p.locator("dialog .dialog-actions button");
 await p.locator("dialog").screenshot({path:"target/material.png"});
 const [a,b]=await Promise.all([footer.nth(0).boundingBox(),footer.nth(1).boundingBox()]);
 assert.ok(b.x-a.x-a.width>=11&&Math.abs(b.y-a.y)<2);
 await p.setViewportSize({width:360,height:760});
 const [c,d]=await Promise.all([footer.nth(0).boundingBox(),footer.nth(1).boundingBox()]);
 assert.ok(d.y-c.y-c.height>=11&&Math.abs(d.x-c.x)<2);
 await p.locator("dialog").screenshot({path:"target/material-small.png"});
 await click("关闭");await p.setViewportSize({width:1140,height:790});
 await click("导入课程");
 const sampleDownload=p.waitForEvent("download");await click("下载示例项目 ZIP");
 const example=await sampleDownload;
 await p.locator('dialog input[type=file]').first().setInputFiles({name:example.suggestedFilename(),mimeType:"application/zip",buffer:readFileSync(await example.path())});
 await p.waitForSelector(".course-list");
 assert.equal(await p.locator(".course-list button").count(),5);
 await click("导出课程");
 const pending=p.waitForEvent("download");await click("导出 ZIP");
 const saved=await pending;
 assert.equal(saved.suggestedFilename(),"workshop.example.zip");
 const pkg=await importFiles(new File([readFileSync(await saved.path())],"test.zip"));
 assert.equal(pkg.stages[0].lessons[0].title,"观察与判断");
 const demos=pkg.stages[0].lessons.slice(2).map(l=>l.media[0]);
 assert.deepEqual(demos.map(m=>m.type),["audio","video","video"]);
 for(const m of demos)assert.ok(readFileSync("docs/media/"+m.path.split("/").pop()).equals(Buffer.from(m.base64,"base64")));
 async function playSamples(lang){
   await p.locator(".course-list button").nth(2).click();
   for(const [i,kind] of ["audio","video","video"].entries()){
     if(i)await click("下一课");
     const node=p.locator(".lesson "+kind);
     await node.waitFor({state:"attached"});
     const result=await node.evaluate(async media=>{
       media.muted=true;
       await media.play();
       await new Promise((done,fail)=>{
         if(media.currentTime>.1)return done();
         const timer=setTimeout(()=>fail(Error("playback timeout")),4800);
         media.ontimeupdate=()=>{if(media.currentTime>.1){clearTimeout(timer);done()}};
       });
       media.pause();
       return [Math.round(media.duration),media.videoWidth];
     });
     assert.equal(result[0],[90,52,90][i]);
     if(i)assert.ok(result[1]>0);
     if(i===1){
       await node.evaluate(media=>new Promise(resolve=>{media.onseeked=resolve;media.currentTime=8}));
       await p.screenshot({path:"target/video-sample-"+lang+".png"});
     }
   }
   await click("返回");await p.waitForSelector(".course-list");
 }
 await playSamples("zh");
 console.log("PASS spacing, ZIP download, reimport and playback of all three sample files");
 await p.addInitScript(files=>{
  if(location.pathname.endsWith("/export.html"))return;
  const store=new Map();let reply;
  window.openidea={onMessage(f){reply=f},postMessage(raw){
   const {requestId,op,key,value,path,offset}=JSON.parse(raw);
   let data;
   if(op==="get")data=store.get(key);
   else if(op==="put")store.set(key,value);
   else if(op==="open-export"){window.opened=JSON.parse(raw);window.catalog=[...store];data=true;}
   else if(op==="read-course"){
    const v=atob(files[path]);data={size:v.length,data:btoa(v.slice(offset,offset+180))};
   }else throw Error(op);
   reply(JSON.stringify({requestId,data}));
  },async saveFile({data,name}){window.archive=data;return name;}};
 },Object.fromEntries([...projectFiles(starter(true),{template:true})].map(([k,v])=>[k,Buffer.from(v).toString("base64")])));
 await p.reload();
 await click("切换教师端");await click("创建课程包");
 assert.equal(await p.locator(".guide-steps li").count(),5);
 await p.screenshot({path:"target/package-guide.png",fullPage:true});
 await p.locator(".guide-steps summary").first().click();
 const sample=JSON.parse(await p.locator(".guide-steps pre").first().textContent());
 assert.equal(sample.lessonPath,"lessons/observe.oilesson");
 assert.equal(sample.teachingPath,"teaching/observe.oiteach");
 assert.ok(!sample.sections&&!sample.exercises);
 await p.setViewportSize({width:360,height:780});
 assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 await p.setViewportSize({width:1140,height:790});
 await p.locator(".guide-steps button").click();
 await p.locator("dialog").screenshot({path:"target/import-project.png"});
 await click("当前项目");await p.waitForSelector(".course-list");
 await playSamples("en");
 await click("导出课程");
 assert.equal(await p.locator("dialog[open]").count(),0);
 await p.addInitScript(({key,owner,entries})=>{
   const store=new Map(entries);let reply;
   window.openidea={onMessage(f){reply=f},postMessage(raw){const {op,key,requestId}=JSON.parse(raw);if(op!=="get")throw Error(op);reply({requestId,data:store.get(key)});},tab:{get:async()=>({key,params:owner}),close:async()=>window.closedTab=true},async saveFile({data,name}){window.archive=data;return name;}};
 },await p.evaluate(()=>({...window.opened,entries:window.catalog})));
 await p.goto(new URL("../web/export.html",import.meta.url).href);
 await p.getByLabel("导出内容").selectOption("student");
 await click("导出 ZIP");await p.waitForFunction(()=>window.archive instanceof Uint8Array);
 const bytes=await p.evaluate(()=>window.archive.slice(0,4).join(","));
 assert.equal(bytes,"80,75,3,4");
 const zipDownload=p.waitForEvent("download");
 await p.evaluate(()=>{
   const url=URL.createObjectURL(new Blob([window.archive]));
   const link=document.createElement("a");link.href=url;link.download="student.zip";link.click();
 });
 const copy=await importFiles(new File([readFileSync(await (await zipDownload).path())],"student.zip"));
 assert.equal(copy.edition,"student");
 assert.equal(copy.stages[0].lessons[0].exercises[0].answer,undefined);
 await p.waitForFunction(()=>window.closedTab);
 assert.deepEqual(errors,[]);
 console.log("PASS mock project reader and binary host save, student answers excluded");
 const svg=readFileSync("web/toolwindow-icon.svg","utf8"),icon=readFileSync("web/icon.svg","utf8");
 await p.setViewportSize({width:660,height:110});
 await p.setContent('<style>body{margin:0;display:flex}section{flex:1;height:110px;gap:16px;display:flex;justify-content:center;align-items:center}section:nth-child(1){color:#6c7183;background:#f7f8fa}section:nth-child(2){color:#191e28;background:#d2d5da}section:nth-child(3){color:#c8cad1;background:#21252b}</style>'+[1,2,3].map(()=>'<section>'+icon.replace('<svg ','<svg width="48" ')+[16,20,24].map(n=>svg.replace('<svg ','<svg width="'+n+'" ')).join('')+'</section>').join(''));
 await p.screenshot({path:"target/icons.png"});
}finally{await browser.close();}
