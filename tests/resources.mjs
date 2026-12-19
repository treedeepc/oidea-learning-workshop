import assert from "node:assert/strict";
import {readFileSync,readdirSync} from "node:fs";
import {join,relative} from "node:path";
import {fromProject,projectFiles,exportZip,importFiles} from "../app/archives.js";
import {resourceIndex,resourcePaths} from "../app/resources.js";
import {studentCopy,hasTeaching} from "../app/atlas-course-format.js";
import {english} from "../app/catalog.js";
import {manifestName} from "../app/template.js";

const files=projectFiles(english());
const raw=JSON.parse(new TextDecoder().decode(files.get(manifestName)));
const worksheet="resources/assignments/"+raw.stages[0].lessons[0].id+".md";
const first=raw.stages[0].lessons[0];
const coverPath="teaching/covers/intro.svg";
files.set(coverPath,Buffer.from("<svg/>"));
const teacher=JSON.parse(new TextDecoder().decode(files.get(first.teachingPath)));
teacher.coverPath=coverPath;
const published=[worksheet,"resources/materials/a/.gitignore","resources/materials/b/__init__.py","resources/student.html","resources/tools.json"];
for(const [i,name] of published.entries())files.set(name,Buffer.from(["# 作业单\r\n","dist/","","<html></html>","{}"][i]));
files.set("resources/secret.md",Buffer.from("private"));
const load=names=>fromProject(async name=>name===first.teachingPath?Buffer.from(JSON.stringify(teacher)):name===manifestName?Buffer.from(JSON.stringify({...raw,resourceFiles:names})):files.get(name));
for(const name of ["teaching/private.md","resources/../private.md","resources/.git/file.md","resources/.env","resources/aux.md","resources/a.exe"])assert.throws(()=>resourcePaths([name]));
assert.throws(()=>resourcePaths(["resources/a.md","resources/A.md"]));
await assert.rejects(load(["resources/missing.md"]));
const pkg=await load(published);
assert.equal(pkg.stages[0].lessons[0].teaching.cover,"<svg/>");
teacher.coverPath="resources/intro.svg";
await assert.rejects(load(published));
teacher.coverPath=coverPath;
assert.equal(pkg.practiceArchive,(await load([...published].reverse())).practiceArchive);
const copy=studentCopy(pkg);
assert.equal(copy.stages[0].lessons[0].teaching,undefined);
const reloaded=await importFiles(new File([await exportZip(copy)],"public.zip"));
const index=await resourceIndex(reloaded);
assert.deepEqual(index.paths,published.map(name=>name.slice(10)).sort());
for(const key of index.paths)assert.ok(files.get("resources/"+key).equals(await index.read(key)));
files.set(worksheet,Buffer.from("# 更新后"));
assert.notEqual(pkg.practiceArchive,(await load(published)).practiceArchive);
console.log("PASS original worksheets, empty files, explicit publication, updated sources and encrypted round trip");

const [file,root]=process.argv.slice(2);
if(file&&root){
 const master=await importFiles(new File([readFileSync(file)],"course.zip"));
 const student=studentCopy(master);
 assert.equal(hasTeaching(student),false);
 const lessons=master.stages.flatMap(g=>g.lessons);
 assert.equal(lessons.filter(l=>l.teaching?.preparation&&l.teaching?.recording).length,71);
 assert.equal(lessons.flatMap(l=>l.sections).filter(s=>s.speakerNotes).length,568);
 for(const l of lessons)for(const s of l.sections.filter(s=>s.speakerNotes)){
   const script=s.speakerNotes.split("\n\n课堂提问")[0].replace(/\s+/g,"");
   assert.ok(!s.body.replace(/\s+/g,"").includes(script),l.id+" private script in public text");
 }
 const idx=await resourceIndex(student);
 const names=readdirSync(root,{recursive:true,withFileTypes:true}).filter(e=>e.isFile()).map(e=>relative(root,join(e.parentPath,e.name)).replaceAll("\\","/")).sort();
 assert.deepEqual(idx.paths,names);
 for(const key of names)assert.ok(readFileSync(join(root,key)).equals(await idx.read(key)),key);
 for(const lesson of lessons)assert.ok(names.includes("assignments/"+lesson.id+".md"));
 const {chromium}=await import(process.env.ATLAS_PLAYWRIGHT_MODULE||"playwright");
 const browser=await chromium.launch({headless:true,channel:process.env.ATLAS_CHANNEL});
 try{
   const p=await browser.newPage({locale:"zh-CN",viewport:{width:1440,height:920}});
   const errors=[];p.on("pageerror",e=>errors.push(e.message));
   p.setDefaultTimeout(9000);
   const click=name=>p.getByRole("button",{name,exact:true}).first().click();
   const download=async name=>{
     const wait=p.waitForEvent("download");await click(name);
     return readFileSync(await (await wait).path());
   };
   await p.goto(new URL("../web/study.html",import.meta.url).href);
   await click("导入课程");
   await p.locator("dialog input[type=file]").first().setInputFiles(file);
   await p.locator(".course-list button").first().click();
   for(const role of ["student","teacher"]){
     if(role==="teacher"){
       await click("切换教师端");
       await p.getByText("备课与演示",{exact:true}).waitFor();
     }
     await click("资料与工具");
     const rows=p.locator(".resource-list .file-row");
     await rows.first().waitFor();
     assert.equal(await rows.count(),names.length);
     await rows.first().locator("summary").click();
     await p.locator(".resource-list .md-body h1").filter({hasText:"TO01"}).waitFor();
     await p.screenshot({path:"target/AI课程-资料与工具-"+role+".png"});
     const pick=p.getByLabel("资料分类");
     for(const [id,n] of [["lesson",3],["tasks",71],["materials",143],["other",9]]){
       await pick.selectOption(id);assert.equal(await rows.count(),n,id);
     }
     await pick.selectOption("all");
     await p.getByPlaceholder("搜索课号、文件名或目录").fill("per05.md");
     assert.equal(await rows.count(),1);
     assert.ok((await download("下载全课程练习资料")).equals(idx.bytes));
     await click("练习与作业");
     assert.ok((await download("下载作业单")).equals(readFileSync(join(root,"assignments/TO01.md"))));
     console.log("PASS",role,names.length,"files, filters, preview, original download, full archive");
   }
   assert.deepEqual(errors,[]);
 }finally{await browser.close();}
}
