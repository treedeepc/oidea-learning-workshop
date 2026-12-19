import {readFileSync} from "node:fs";
import assert from "node:assert/strict";
import {starter} from "../app/template.js";
import {projectFiles} from "../app/archives.js";
import {expandProject} from "../app/project-format.js";
import {manifestName} from "../app/template.js";
const {chromium}=await import(process.env.ATLAS_PLAYWRIGHT_MODULE||"playwright");
const browser=await chromium.launch({headless:true,channel:process.env.ATLAS_CHANNEL});
const errors=[];
try{
 const p=await browser.newPage({locale:"zh-CN",viewport:{width:1250,height:900}});
 p.on("pageerror",e=>errors.push(e.message));p.setDefaultTimeout(6000);
 const goto=entry=>p.goto(new URL("../web/"+entry+".html",import.meta.url).href);
 const click=name=>p.getByRole("button",{name,exact:true}).first().click();
 const label=name=>p.getByLabel(name,{exact:true}).first();
 const tab=n=>p.locator(".editor-tabs button").nth(n).click();
 const checkAddPosition=async()=>{
   const add=p.getByRole("button",{name:"添加段落",exact:true});
   const last=await p.locator(".editor-list .editor-item").last().boundingBox();
   assert.ok((await add.boundingBox()).y>=last.y+last.height,"添加段落应位于最后一段下方");
 };
 const size=async width=>{
   await p.setViewportSize({width,height:890});
   const overflow=await p.evaluate(()=>[document.documentElement,...document.querySelectorAll(".editor-body,.editor-pane,.editor-item,.editor-tabs,.editor-toolbar,.editor-fields,.editor-outline,.player-controls")].filter(el=>el.scrollWidth>el.clientWidth+1).map(el=>el.className));
   assert.deepEqual(overflow,[],width+" px");
 };
 await goto("study");
 await click("切换教师端");await click("编辑");
 assert.equal(await p.locator("dialog").count(),0);
 await click("选择图标");
 assert.equal(await p.locator(".icon-grid button").count(),160);
 await p.screenshot({path:"target/icon-library.png"});
 await p.getByLabel("搜索图标",{exact:true}).fill("相机");
 await click("相机");
 await label("学科").fill("视觉艺术与摄影");
 assert.equal(await p.locator(".icon-picker .course-badge").getAttribute("data-icon"),"camera");
 await p.screenshot({path:"target/editor.png"});
 await label("课程名称").fill("实验课程");
 await click("添加阶段");await label("阶段名").fill("实践");
 await p.getByRole("button",{name:"添加课时",exact:true}).last().click();await label("课时名").fill("课后复习");
 await checkAddPosition();
 await click("添加段落");await p.getByLabel("内容",{exact:true}).last().fill("阅读案例。");
 await checkAddPosition();
 await p.screenshot({path:"target/editor-sections.png"});
 const draft=p.waitForEvent("download");await click("导出草稿");
 assert.equal((await draft).suggestedFilename(),"draft.oicourse");
 await size(360);await checkAddPosition();await size(1250);
 await tab(2);await click("添加选择题");
 await label("题干").fill("选谁？");await label("选项 1").fill("甲");await label("选项 2").fill("乙");
 await label("正确选项").selectOption("1");await label("解析").fill("第二项");
 await p.screenshot({path:"target/editor-exercises.png"});
 for(const width of [840,620,360])await size(width);
 await p.locator(".editor-outline>summary").click();await p.screenshot({path:"target/editor-small.png"});
 await click("返回");await click("继续编辑");
 await size(1250);await tab(1);
 await p.locator(".editor-tools input[type=file]").first().setInputFiles("docs/media/walk.wav");
 await label("媒体标题").fill("朗读示范");
 await click("保存并预览");await p.waitForSelector(".course-list");
 await click("编辑课程");assert.equal(await label("课程名称").inputValue(),"实验课程");
 assert.equal(await label("学科").inputValue(),"视觉艺术与摄影");
 assert.equal(await p.locator(".icon-picker .course-badge").getAttribute("data-icon"),"camera");
 await p.locator(".editor-group").last().locator("summary").click();
 await p.getByText("课后复习",{exact:true}).click();await tab(1);
 assert.equal(await label("媒体标题").inputValue(),"朗读示范");
 await tab(2);assert.equal(await label("正确选项").inputValue(),"1");
 await label("课时名").fill("不要保留");await click("返回");await click("放弃修改");
 await p.waitForSelector(".course-list");
 console.log("PASS page editing, sections, media, questions, responsive layout, copy, save and discard");
 const files=projectFiles(starter(),{template:true});
 const load=name=>JSON.parse(new TextDecoder().decode(files.get(name)));
 const raw=await expandProject(load(manifestName),load); // Legacy single-manifest editor regression.
 raw.custom={tag:"metadata",preserve:true};
 const audio=readFileSync("docs/media/walk.wav").toString("base64");
 await p.addInitScript(({raw,audio})=>{
   let listener;
   window.snap={version:1,text:JSON.stringify(raw,null,2)+"\n",readOnly:false};
   window.external=text=>listener({...window.snap={...window.snap,version:window.snap.version+1,text}});
   let reply;
   window.files={[raw.stages[0].lessons[0].sections[0].path]:"第一行\r\n第二行"};
   window.openidea={
     onMessage(callback){reply=callback;},
     postMessage(rawMessage){
       const {requestId,op,path,text,original,offset}=JSON.parse(rawMessage);
       const send=(data,error)=>queueMicrotask(()=>reply({requestId,data,error}));
       const source=window.files[path]??null;
       if(op==="take-export")return send(false);
       if(op==="read-lesson")return send({text:source});
       if(op==="save-lesson"){
         if(original!==source)return send(null,"课文已在其他位置修改，请复制草稿后重新读取");
         window.files[path]=text;return send(null);
       }
       if(op==="read-media"&&path==="media/walk.wav"){
         const binary=atob(audio);
         return send({size:binary.length,data:btoa(binary.slice(offset,offset+64000))});
       }
       send(null,"not found");
     },
     document:{
     async get(){return {...window.snap}},
     onChange(fn){listener=fn},
     async replace(version,text){
       await new Promise(resolve=>setTimeout(resolve,15));
       if(window.snap.version!==version||window.snap.readOnly)throw Error("stale");
       window.snap={...window.snap,version:version+1,text};return {version:version+1};
     }
   }};
 },{raw,audio});
 await goto("manifest");
 await p.waitForSelector(".manifest-editor");
 const synced=()=>p.waitForFunction(()=>document.querySelector(".editor-identity small")?.textContent.startsWith("已同步"));
 const read=()=>p.evaluate(()=>JSON.parse(window.snap.text));
 assert.equal(await p.evaluate(()=>window.snap.version),1);
 const body=label("课文内容");
 const path=raw.stages[0].lessons[0].sections[0].path;
 assert.equal(await body.inputValue(),"第一行\n第二行");
 await checkAddPosition();
 await body.fill("第一行\n写回文件");
 await tab(1);await tab(0);
 assert.equal(await body.inputValue(),"第一行\n写回文件");
 await click("保存课文");
 assert.equal(await p.evaluate(path=>window.files[path],path),"第一行\r\n写回文件");
 await body.fill("待保存");
 await p.evaluate(path=>window.files[path]="外部修改",path);
 await click("保存课文");
 await p.waitForSelector(".asset-preview small:text('其他位置')");
 assert.equal(await p.evaluate(path=>window.files[path],path),"外部修改");
 await click("重新读取");
 assert.equal(await body.inputValue(),"外部修改");
 const choose=async n=>p.locator(".editor-link").nth(n).click();
 await choose(2);await tab(1);
 await p.waitForFunction(()=>document.querySelector("audio")?.duration>0);
 await p.locator(".asset-preview select").selectOption("1.5");
 await p.locator(".player-seek").press("ArrowRight");
 assert.equal(await p.evaluate(()=>window.snap.version),1);
 await label("媒体文件路径").fill("media/walk.wav");await label("媒体文件路径").press("Tab");
 await p.waitForFunction(()=>document.querySelector("audio")?.src.startsWith("data:audio/wav")&&document.querySelector("audio").duration>0);
 await synced();
 const version=await p.evaluate(()=>window.snap.version);
 await choose(3);await tab(1);
 await p.waitForFunction(()=>document.querySelector("video")?.duration>0);
 await p.locator("video").evaluate(v=>{v.muted=true;return v.play();});
 await p.waitForFunction(()=>document.querySelector("video")?.currentTime>0);
 await p.locator("video").evaluate(v=>v.pause());
 await size(480);await size(1250);
 await p.locator("video").evaluate(v=>v.currentTime=8);
 await p.waitForFunction(()=>document.querySelector("video")?.readyState>=2&&!document.querySelector("video").seeking);
 await p.locator(".video-player").scrollIntoViewIfNeeded();
 await p.waitForSelector("#status",{state:"hidden",timeout:8500});
 await p.screenshot({path:"target/manifest-player.png"});
 assert.equal(await p.evaluate(()=>window.snap.version),version);
 assert.equal((await read()).stages[0].lessons[2].media[0].base64,undefined);
 await choose(0);
 await p.screenshot({path:"target/manifest.png"});
 await p.locator(".editor-info>summary").click();
 await label("课程名称").fill("课程");await label("课程名称").pressSequentially("ABC");
 await synced();assert.equal((await read()).title,"课程ABC");
 await label("课文文件路径").fill("lessons/01/01/new.md");await synced();
 await label("课文文件路径").press("Tab");
 await body.fill("新文件的内容");await body.press("Control+s");
 await p.waitForFunction(()=>window.files["lessons/01/01/new.md"]==="新文件的内容");
 const updated=await read();const section=updated.stages[0].lessons[0].sections[0];
 assert.equal(section.path,"lessons/01/01/new.md");assert.ok(!("body" in section));
 assert.deepEqual(updated.custom,raw.custom);assert.equal(updated.workshopSamples,true);
 await click("校验清单");assert.match(await p.innerText("#status"),/通过校验/);
 await p.evaluate(raw=>window.external(JSON.stringify(raw)),raw);
 assert.equal(await label("课程名称").inputValue(),raw.title);
 await p.evaluate(()=>window.external("{"));
 await p.waitForSelector(".manifest-message");assert.equal(await p.evaluate(()=>window.snap.text),"{");
 await p.evaluate(raw=>window.external(JSON.stringify(raw)),raw);
 await p.locator(".editor-info>summary").click();
 await label("课程名称").evaluate(i=>{i.value="draft";i.dispatchEvent(new Event("input",{bubbles:true}));window.external('{"other":1}')});
 await p.waitForSelector(".editor-warning");assert.deepEqual(await read(),{other:1});
 await click("重新读取");await p.waitForSelector(".manifest-message");
 await p.evaluate(raw=>{window.snap.readOnly=true;window.snap.text=JSON.stringify(raw)},raw);
 await click("重新读取");assert.equal(await label("课程名称").isDisabled(),true);
 assert.ok(await body.evaluate(t=>t.readOnly));
 assert.deepEqual(errors,[]);
 console.log("PASS versioned manifest editing, unknown metadata, file references, external undo, invalid JSON, conflict and read-only state");
}finally{await browser.close();}
