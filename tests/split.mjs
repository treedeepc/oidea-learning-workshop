import assert from "node:assert/strict";
import {fromProject,projectFiles} from "../app/archives.js";
import {starter,manifestName} from "../app/template.js";
import {studentCopy} from "../app/atlas-course-format.js";
import {expandProject} from "../app/project-format.js";

const source=starter(),lesson=source.stages[0].lessons[0];
source.stages[0].lessons.splice(2);
lesson.sections[0].speakerNotes="speech A";
lesson.sections.push({title:"第二页",type:"text",body:"第二段",speakerNotes:"speech B"});
lesson.teaching={preparation:"before",recording:"record"};
const files=projectFiles(source);
const raw=Object.fromEntries([...files].map(([name,v])=>[name,new TextDecoder().decode(v)]));
const manifest=JSON.parse(raw[manifestName]);
const ref=manifest.stages[0].lessons[0];
assert.deepEqual(Object.keys(ref).sort(),["id","lessonPath","minutes","teachingPath","title"]);
const studentFiles=projectFiles(studentCopy(source));
assert.ok(![...studentFiles.keys()].some(k=>k.startsWith("teaching/")));
assert.deepEqual(await fromProject(n=>studentFiles.get(n)),studentCopy(source));
for(const [key,value] of [["teachingPath","teaching/other.oiteach"],["lessonPath","teaching/observe.oiteach"],["exercises",[]]]){
 const bad=structuredClone(manifest);
 bad.stages[0].lessons[0][key]=value;
 await assert.rejects(expandProject(bad,()=>assert.fail("unexpected read")),/不匹配/);
}
await assert.rejects(fromProject(n=>n===ref.teachingPath?undefined:files.get(n)),/找不到/);
const bad=JSON.parse(raw[ref.lessonPath]);
bad.exercises[0].answer=0;
await assert.rejects(fromProject(n=>n===ref.lessonPath?Buffer.from(JSON.stringify(bad)):files.get(n)),/不匹配/);
const {chromium}=await import(process.env.ATLAS_PLAYWRIGHT_MODULE||"playwright");
const browser=await chromium.launch({headless:true,channel:process.env.ATLAS_CHANNEL});
try{
 const p=await browser.newPage({locale:"zh-CN",viewport:{width:1490,height:970}});
 p.setDefaultTimeout(5500);
 const errors=[];p.on("pageerror",e=>errors.push(e.message));
 await p.addInitScript(files=>{
   let version=1,reply;
   window.files=files;
   window.openidea={document:{
    get:async()=>({version,text:files["course.oicourse"]}),onChange(){},
    replace:async(v,text)=>{if(v!==version)throw Error("stale");files["course.oicourse"]=text;return{version:++version};}
   },onMessage(cb){reply=cb},postMessage(message){
     const {op,path,requestId,original,text}=JSON.parse(message);
     const send=(data,error)=>setTimeout(()=>reply({requestId,data,error}),4);
     if(op==="take-export")return send(false);
     if(op==="read-lesson")return send({text:files[path]??null});
     if(op==="save-lesson"){
       if((files[path]??null)!==original)return send(null,"conflict");
       files[path]=text;return send(null);
     }
     send(null,"unexpected "+op);
   }};
 },raw);
 const get=name=>p.getByLabel(name,{exact:true}).first();
 const click=name=>p.getByRole("button",{name,exact:true}).first().click();
 const idle=()=>p.waitForFunction(()=>/课时资料已保存|已同步/.test(document.querySelector(".editor-identity small")?.textContent));
 await p.goto(new URL("../web/manifest.html",import.meta.url).href);
 await p.locator(".block-card details summary").first().click();
 await get("仅教师端可见，投屏和学生版不显示").fill("updated speech");
 await click("下移");
 await p.getByText("讲师资料",{exact:true}).click();
 await get("备课与演示").fill("updated prep");
 await get("录制脚本").fill("updated video");
 await p.locator(".editor-tabs button").nth(2).click();
 await get("正确选项").selectOption("0");
 await get("解析").fill("new explanation");
 await idle();
 const snapshot=await p.evaluate(()=>window.files);
 assert.equal(snapshot["course.oicourse"],raw["course.oicourse"]);
 const pkg=await fromProject(n=>Buffer.from(snapshot[n]));
 const first=pkg.stages[0].lessons[0];
 assert.deepEqual(first.sections.map(s=>[s.body,s.speakerNotes]),[["第二段","speech B"],[lesson.sections[0].body,"updated speech"]]);
 assert.equal(first.exercises[0].answer,0);
 assert.equal(first.exercises[0].explanation,"new explanation");
 assert.deepEqual(first.teaching,{preparation:"updated prep",recording:"updated video"});
 await p.locator(".editor-info>summary").click();
 await click("选择图标");await click("职场");await click("图表");await idle();
 await get("学科").fill("数学");await idle();
 const updated=await p.evaluate(()=>JSON.parse(window.files["course.oicourse"]));
 assert.equal(updated.icon,"chart");assert.equal(updated.subject,"数学");
 await get("文字图标").fill("个人效率");await idle();
 assert.equal(await get("文字图标").inputValue(),"个人");
 assert.equal(await p.locator(".icon-picker .course-badge").innerText(),"个人");
 const textOnly=await p.evaluate(()=>JSON.parse(window.files["course.oicourse"]));
 assert.deepEqual(textOnly.icon,{type:"text",text:"个人"});assert.equal(textOnly.subject,"数学");
 await click("添加课时");await idle();
 const after=await p.evaluate(()=>window.files);
 const added=JSON.parse(after["course.oicourse"]).stages[0].lessons.at(-1);
 assert.ok(after[added.teachingPath]&&after[added.lessonPath]);
 assert.ok(!added.sections&&!added.teaching);
 await p.evaluate(path=>window.files[path]="edited outside",added.teachingPath);
 await p.getByText("讲师资料",{exact:true}).click();await get("备课与演示").fill("do not overwrite");
 await p.locator(".editor-warning").waitFor();
 assert.equal(await p.evaluate(path=>window.files[path],added.teachingPath),"edited outside");
 assert.deepEqual(errors,[]);
 console.log("PASS split records, student copy, guarded reads, reorder, teaching edits, answer index zero, new lesson and write conflict");
}finally{await browser.close();}
