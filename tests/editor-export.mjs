import assert from "node:assert/strict";
import {readFileSync,readdirSync} from "node:fs";
import {join} from "node:path";
import {starter,manifestName} from "../app/template.js";
import {projectFiles,importFiles,fromProject} from "../app/archives.js";
import {unlockCourse,protectionOf} from "../app/protection.js";
import {studentCopy} from "../app/atlas-course-format.js";

const {chromium}=await import(process.env.ATLAS_PLAYWRIGHT_MODULE||"playwright");
const dir=process.argv[2];
const sample=starter();
sample.stages[0].lessons.splice(2);
sample.stages[0].lessons[0].sections[0].speakerNotes="private notes";
const files=dir?new Map():projectFiles(sample);
if(dir){
 for(const path of readdirSync(dir,{recursive:true,withFileTypes:true})){
   if(!path.isFile())continue;
   const file=join(path.parentPath,path.name);
   const relative=file.slice(dir.length+1).replaceAll("\\","/");
   if(relative===manifestName||/^(resources|lessons|teaching|media)\//.test(relative))files.set(relative,readFileSync(file));
 }
}
const original=await fromProject(name=>files.get(name));
const browser=await chromium.launch({headless:true,channel:process.env.ATLAS_CHANNEL});
try{
 const p=await browser.newPage({locale:"zh-CN",viewport:{width:1440,height:920}});
 const errors=[];p.on("pageerror",e=>errors.push(e.message));
 p.setDefaultTimeout(12000);
 await p.addInitScript(files=>{
   const read=path=>atob(files[path]);
   const text=path=>new TextDecoder().decode(Uint8Array.from(read(path),c=>c.charCodeAt(0)));
   let reply,pending=true;
   window.trigger=()=>{pending=true;reply({event:"export-course"});};
   window.openidea={
     document:{get:async()=>({version:1,text:text("course.oicourse")}),onChange(){}},
     onMessage(cb){reply=cb;},
     postMessage(raw){
       const {requestId,op,path,offset}=JSON.parse(raw);
       const send=data=>queueMicrotask(()=>reply({requestId,data}));
       if(op==="take-export"){send(pending);pending=false;return;}
       if(op==="read-lesson")return send({text:text(path)});
       if(op==="read-editor-file"){
         const bytes=read(path);
         return send({data:btoa(bytes.slice(offset,offset+64000)),size:bytes.length});
       }
       throw Error(op);
     }
   };
 },Object.fromEntries([...files].map(([k,v])=>[k,Buffer.from(v).toString("base64")])));
 await p.goto(new URL("../web/manifest.html",import.meta.url).href);
 const modal=p.locator("dialog.export-dialog[open]");
 const click=name=>p.getByRole("button",{name,exact:true}).first().click();
 const centered=async()=>{
   await modal.waitFor();
   const {x,y,width,height}=await modal.boundingBox(),window=p.viewportSize();
   assert.ok(Math.abs(x+width/2-window.width/2)<2&&Math.abs(y+height/2-window.height/2)<2);
   assert.ok(await modal.evaluate(d=>d.scrollWidth<=d.clientWidth+1));
 };
 await centered();
 assert.ok((await modal.boundingBox()).width>=500);
 assert.ok((await modal.innerText()).includes(original.title));
 await p.screenshot({path:"target/editor-export.png"});
 await click("取消");
 await p.getByLabel("课文内容",{exact:true}).first().fill("export draft");
 await p.evaluate(()=>window.trigger());
 await centered();
 await p.getByLabel("教师端密码（选填）").fill("teacher-test");
 const download=p.waitForEvent("download");
 await click("导出 ZIP");
 const pkg=await importFiles(new File([readFileSync(await (await download).path())],"test.zip"));
 assert.ok(protectionOf(pkg).teacher);
 original.stages[0].lessons[0].sections[0].body="export draft";
 assert.deepEqual(pkg,studentCopy(original));
 assert.deepEqual((await unlockCourse(pkg,"teacher-test")).pkg,original);
 await p.setViewportSize({width:368,height:580});
 await click("加密导出课件");
 await centered();
 await p.getByLabel("导出内容").selectOption("student");
 assert.equal(await p.locator("dialog input[type=password]").isVisible(),false);
 await p.keyboard.press("Escape");
 await modal.waitFor({state:"detached"});
 assert.deepEqual(errors,[]);
 console.log("PASS centered export, toolbar, right-click, draft, teacher unlock and student copy",original.title);
}finally{await browser.close();}
