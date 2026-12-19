import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {importFiles} from "../app/archives.js";
import {starter} from "../app/template.js";
import {resourceIndex} from "../app/resources.js";
const {chromium}=await import(process.env.ATLAS_PLAYWRIGHT_MODULE||"playwright");
const browser=await chromium.launch({headless:true,channel:process.env.ATLAS_CHANNEL});
const errors=[];
async function open(file){
 const p=await browser.newPage({locale:"zh-CN",viewport:{width:1680,height:1050}});
 p.setDefaultTimeout(9000);
 p.on("pageerror",e=>errors.push(e.message));
 p.on("request",req=>{if(/^https?:/.test(req.url()))errors.push(req.url())});
 await p.goto(new URL("../web/study.html",import.meta.url).href);
 await click(p,"导入课程");
 await p.locator('dialog input[type=file]').first().setInputFiles(file);
 await p.locator(".course-list button").first().click();
 return p;
}
const click=(p,name)=>p.getByRole("button",{name,exact:true}).first().click();
const download=async(p,row)=>{
 const pending=p.waitForEvent("download");
 await click(row,"另存文件");
 return readFileSync(await (await pending).path());
};
try{
 const pkg=starter();
 pkg.stages[0].lessons.splice(1);
 const l=pkg.stages[0].lessons[0];
 const body=['# Test title','**bold** and *italic* and ~~gone~~','> quotation','- [x] Task\n- Item','~~~js\nalert("code")\n~~~','[local](sub/help.md) [web](https://example.org/) [bad](javascript:alert(1))','![image](https://example.org/tracker.png)','<img src=x onerror=alert(1)>','<script>alert(1)</script>','| A | B |\n| --- | ---: |\n| One | 23 |'].join('\n\n');
 l.files=[{path:"intro.MD",content:body},{path:"sub/help.md",content:"## Linked file"},{path:"test.txt",content:"# Plain"}];
 l.teaching={preparation:"prep"};
 const p=await open({name:"demo.oicourse",mimeType:"application/octet-stream",buffer:Buffer.from(JSON.stringify(pkg))});
 await click(p,"资料与工具");
 const row=p.locator(".file-row").first();
 await row.locator("summary").click();
 const article=row.locator(".md-body");
 await article.locator("h1").waitFor();
 for(const selector of ["strong","em","del","blockquote","ul input:disabled:checked","pre code","table thead","tbody td","a[href='https://example.org/']"])assert.ok(await article.locator(selector).count(),selector);
 assert.equal(await article.locator("script,img,[onerror],a[href^='javascript:']").count(),0);
 await click(article,"local");
 assert.equal(await p.locator(".md-dialog .md-body h2").innerText(),"Linked file");
 await p.keyboard.press("Escape");
 await click(row,"源码");
 assert.equal(await row.locator(".md-source").innerText(),body);
 await click(row,"预览");
 assert.equal((await download(p,row)).toString(),body);
 await row.locator("summary").click();await row.locator("summary").click();
 assert.equal(await row.locator(".md-viewer").count(),1);
 await p.getByText("test.txt",{exact:true}).click();
 assert.equal(await p.locator("pre.code").innerText(),"# Plain");
 console.log("PASS Markdown formatting, safe links, HTML as text, local links, source toggle, plain files and download");
 if(process.argv[2]){
   const file=process.argv[2];
   const course=await importFiles(new File([readFileSync(file)],"real.zip"));
   const path="materials/Orca/student-inputs/case-repo/inputs/fact-sources.md";
   const original=course.stages.flatMap(g=>g.lessons).find(l=>l.id==="PER13").files.find(f=>f.path===path).content;
   const bytes=await (await resourceIndex(course)).read(path);
   const real=await open(file);
   await click(real,"我的课程");await click(real,"课程库");
   const card=real.locator(".course").filter({hasText:course.title});
   assert.equal(await card.locator(".course-subject").innerText(),course.subject);
   assert.equal(await card.locator(".course-badge svg").count(),1);
   await real.locator("#status").waitFor({state:"hidden"});
   await real.screenshot({path:"target/course-icons.png"});
   await click(card,"查看课件");
   await real.locator(".course-list button").first().click();
   await real.locator(".directory-head input").fill("PER13");
   await real.locator(".directory-list button").first().click();
   for(const role of ["student","teacher"]){
     if(role==="teacher")await click(real,"切换教师端");
     await click(real,"资料与工具");
     for(const [selector,expected] of [[".lesson-pane > .file-row",Buffer.from(original)],[".resource-list .file-row",bytes]]){
       const target=real.locator(selector).filter({hasText:path}).first();
       await target.locator("summary").click();
       await target.locator(".md-body table").waitFor();
       assert.equal(await target.locator("tbody tr").count(),8);
       assert.deepEqual(await target.locator("thead th").allTextContents(),["来源ID","消息时间","提供人","原始消息"]);
       assert.match(await target.locator(".md-body h1").innerText(),/AI 分享会筹备/);
       await target.evaluate(e=>e.scrollIntoView({block:"center"}));
       if(selector.startsWith(".lesson-pane")){
         await real.screenshot({path:"target/markdown-"+role+".png"});
         await click(target,"放大阅读");
         const dialog=real.locator("dialog.md-dialog");
         await dialog.locator("table").waitFor();
         await real.screenshot({path:"target/markdown-expanded.png"});
         await real.setViewportSize({width:390,height:810});
         await real.emulateMedia({colorScheme:"dark"});
         assert.ok(await real.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
         assert.ok(await dialog.locator(".md-table").evaluate(e=>e.scrollWidth>e.clientWidth));
         await real.screenshot({path:"target/markdown-narrow.png",animations:"disabled"});
         await real.keyboard.press("Escape");
         await real.setViewportSize({width:1680,height:1050});
         await real.emulateMedia({colorScheme:"light"});
       }
       await click(target,"源码");
       assert.match(await target.locator(".md-source").innerText(),/\| S08/);
       await click(target,"预览");
       assert.ok((await download(real,target)).equals(expected));
     }
     console.log("PASS PER13",role,"both locations, table, source, download, expanded and narrow dark layout");
   }
 }
 assert.deepEqual(errors,[]);
}finally{await browser.close();}
