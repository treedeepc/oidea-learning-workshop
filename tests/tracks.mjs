import assert from "node:assert/strict";
import {join,relative,resolve,dirname} from "node:path";
import {pathToFileURL} from "node:url";
import {readFileSync,readdirSync,writeFileSync,existsSync,mkdirSync} from "node:fs";
import {ZipWriter,Uint8ArrayReader,Uint8ArrayWriter} from "@zip.js/zip.js/lib/zip-core-native.js";
import {importFiles,fromProject,exportZip} from "../app/archives.js";
import {studentCopy} from "../app/atlas-course-format.js";
import {unlockCourse} from "../app/protection.js";
const {chromium}=await import(process.env.ATLAS_PLAYWRIGHT_MODULE||"playwright");
const root=resolve(process.argv[2]),dest=resolve(process.argv[3]);
const dirs=readdirSync(root,{withFileTypes:true}).filter(e=>e.isDirectory()).map(e=>e.name);
assert.equal(dirs.length,3);
mkdirSync(dest,{recursive:true});
const browser=await chromium.launch({headless:true,channel:process.env.ATLAS_CHANNEL});
try{
 const ui=await browser.newPage({locale:"zh-CN",viewport:{width:1580,height:960}});
 const err=[];ui.setDefaultTimeout(13000);ui.on("pageerror",e=>err.push(e.message));
 await ui.goto(new URL("../web/study.html",import.meta.url).href);
 const click=name=>ui.getByRole("button",{name,exact:true}).first().click();
 for(const title of dirs){
   const dir=join(root,title),read=name=>readFileSync(join(dir,name));
   const names=readdirSync(dir,{recursive:true,withFileTypes:true}).filter(e=>e.isFile()).map(e=>relative(dir,join(e.parentPath,e.name)).replaceAll("\\","/"));
   const pkg=await fromProject(name=>read(name));
   assert.equal(pkg.title,title);
   const manifest=JSON.parse(read("course.oicourse"));
   const lessons=pkg.stages.flatMap(s=>s.lessons);
   assert.ok(lessons.length===({"ai.personal":43,"ai.enterprise":37,"ai.trainer":10})[pkg.id]);
   const trainer=pkg.id==="ai.trainer";
   const ids=new Set(lessons.map(l=>l.id));
   assert.equal(lessons.filter(l=>/^(CX|CC|TO)/.test(l.id)).length,trainer?0:19);
   for(const f of names.filter(k=>/\.oilesson$/.test(k)||k==="course.oicourse")){
     assert.doesNotMatch(String(read(f)),/"(answer|answers|speakerNotes|explanation|preparation|recording)"\s*:/,f);
   }
   for(const ref of manifest.stages.flatMap(s=>s.lessons)){
     assert.deepEqual(Object.keys(ref).sort(),["id","lessonPath","minutes","teachingPath","title"]);
     const data=JSON.parse(read(ref.teachingPath));
     assert.equal(Object.keys(data.speakerNotes).length,8);
     assert.equal(Object.keys(data.answers).length,lessons.find(l=>l.id===ref.id).exercises.length);
   }
   for(const name of manifest.resourceFiles.filter(n=>n.endsWith(".md"))){
     for(const [,link] of String(read(name)).matchAll(/\]\(([^)\n]+)\)/g)){
       if(/^[a-z]+:|^#/i.test(link))continue;
       const [path,fragment]=link.split("#");
       if(path.endsWith("student.html")&&fragment)assert.ok(ids.has(fragment),name+" "+link);
       assert.ok(existsSync(join(dir,dirname(name),decodeURIComponent(path))),name+" "+link);
     }
   }
   const test=await browser.newPage({locale:"zh-CN"});test.setDefaultTimeout(4500);
   test.on("pageerror",e=>err.push(e.message));
   await test.goto(pathToFileURL(join(dir,"resources/student.html")).href);
   await test.waitForFunction(()=>document.querySelector("#lessonTitle")?.textContent.trim());
   assert.deepEqual(await test.evaluate(()=>LESSONS.map(r=>r.id)),[...ids]);
   if(!trainer){
     await test.goto(pathToFileURL(join(dir,"resources/software-map.html")).href);
     await test.locator("#cards article").first().waitFor();
     for(const a of await test.locator("#cards a").evaluateAll(links=>links.map(a=>a.getAttribute("href")))){
       if(a.startsWith("student.html#"))assert.ok(ids.has(a.split("#")[1]),a);
       else if(!a.startsWith("http"))assert.ok(existsSync(join(dir,"resources",a)),a);
     }
   }
   await test.close();
   const zip=new ZipWriter(new Uint8ArrayWriter(),{useWebWorkers:false});
   for(const name of names)await zip.add(title+"/"+name,new Uint8ArrayReader(read(name)));
   const bytes=await zip.close();
   const target=join(dest,title+".zip");
   assert.deepEqual(await importFiles(new File([bytes],"plain.zip")),pkg);
   writeFileSync(target,bytes,{flag:"wx"});
   const password=crypto.randomUUID();
   const visible=await importFiles(new File([await exportZip(pkg,password)],"locked.zip"));
   assert.deepEqual(visible,studentCopy(pkg));
   assert.deepEqual((await unlockCourse(visible,password)).pkg,pkg);
   await click("导入课程");
   await ui.locator("dialog input[type=file]").first().setInputFiles(target);
   await ui.locator(".course-list button").first().click();
   await click("资料与工具");
   await ui.locator(".resource-list .file-row").first().waitFor();
   assert.equal(await ui.locator(".resource-list .file-row").count(),manifest.resourceFiles.length);
   await click("切换教师端");
   await ui.getByText("备课与演示",{exact:true}).waitFor();
   await click("切换学生端");await click("我的课程");
   console.log("PASS unencrypted ZIP and project",title,ids.size,manifest.resourceFiles.length);
 }
 await ui.reload();await click("全部课程");
 for(const dir of dirs)assert.equal(await ui.locator(".cards h3").filter({hasText:dir}).count(),1);
 assert.deepEqual(err,[]);
 await ui.screenshot({path:"target/three-projects.png"});
}finally{await browser.close();}
