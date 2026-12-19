import {readFileSync,writeFileSync,mkdirSync,existsSync} from "node:fs";
import {resolve,join,dirname} from "node:path";
import {createHash} from "node:crypto";
import assert from "node:assert/strict";
import {fromProject} from "../app/archives.js";
import {manifestName,instructions,mediaGuide} from "../app/template.js";
import {studentCopy} from "../app/atlas-course-format.js";

const [source,destination]=process.argv.slice(2);
if(!destination)throw Error("node tools/course-tracks.mjs <split AI project> <new project collection>");
const root=resolve(destination);
assert.ok(!existsSync(root),"Choose a new output directory");
const read=name=>readFileSync(join(source,name));
const text=name=>read(name).toString("utf8");
const data=name=>JSON.parse(text(name));
const resource=name=>text("resources/"+name);
const all=data(manifestName);
assert.equal(all.projectVersion,2);
const student=resource("student.html");
const web=JSON.parse(student.match(/const LESSONS=(.*?),STUDENT=true;/s)[1]);
const format=value=>JSON.stringify(value,null,2);
const embed=value=>JSON.stringify(value).replaceAll("<","\\u003c");
const projects=[
 ["personal","AI 个人效率与自动化",/^(to|cx[ab]|cc[ab]|per\d+)$/,43,
 "从工具使用和任务判断开始，用客户资料搭建个人工作台，练习数据整理、可复用技能、协作交付与小工具开发。"],
 ["enterprise","企业 AI 应用与落地",/^(to|cx[ab]|cc[ab]|ent\d+)$/,37,
 "从工具准备进入企业应用实践，围绕周报业务完成需求确认、试点开发、协作迭代、评估上线和交接。"],
 ["trainer","AI 讲师训练",/^tr[nbt]$/,10,
 "完成 6 课共同基础，选择新手或技术实战 2 课，练习口头表达、现场演示、课堂提问与复盘，交付一节 15–20 分钟微课。"]
];
const used=new Set();
for(const [kind,title,select,total,description] of projects){
 const trainer=kind==="trainer";
 const dir=join(root,title);
 const stages=structuredClone(all.stages.filter(s=>select.test(s.id)));
 for(const stage of stages){
   stage.title=stage.title.replace(/^共同导学/,"共同导读").replace(/^(个人工作|企业试点)/,title).replace(/^讲师训练 · /,"");
 }
 const lessons=stages.flatMap(g=>g.lessons);
 const ids=new Set(lessons.map(l=>l.id));
 assert.equal(ids.size,total);
 const files=new Map();
 function copy(name){
   if(!files.has(name))files.set(name,read(name));
 }
 for(const l of lessons){
   used.add(l.id);
   copy(l.lessonPath);copy(l.teachingPath);
   const lesson=data(l.lessonPath),teacher=data(l.teachingPath);
   assert.equal(lesson.id,l.id);assert.equal(teacher.id,l.id);
   for(const s of lesson.sections)if(s.path)copy(s.path);
   for(const media of lesson.media)if(!media.base64)copy(media.path);
   if(teacher.coverPath)copy(teacher.coverPath);
   for(const id of lesson.prerequisites)assert.ok(ids.has(id),l.id+" needs "+id);
   copy("resources/assignments/"+l.id+".md");
 }
 const shared=["orientation","tool-academy","Orca"];
 const groups=trainer?["trainer-course"]:[...shared,kind+"-course"];
 for(const name of all.resourceFiles){
   if(groups.some(group=>name.startsWith("resources/materials/"+group+"/")))copy(name);
 }
 const put=(name,value)=>files.set("resources/"+name,Buffer.from(value));
 const rows=lessons.map(l=>{
   const row=structuredClone(web.find(r=>r.id===l.id));
   const stage=stages.find(g=>g.lessons.includes(l));
   row.module=stage.title;
   row.track=/^(PER|ENT)/.test(l.id)?title:stage.title;
   return row;
 });
 const tracks=Object.fromEntries(stages.map(s=>[s.title,s.lessons.length]));
 const pages=rows.reduce((n,r)=>n+r.slides.length,0);
 const summary=title+"共 "+total+" 课，"+pages+" 页课件。"+description;
 let html=student.replace(/const LESSONS=.*?,STUDENT=true;/s,()=>"const LESSONS="+embed(rows)+",STUDENT=true;")
   .replace(/<title>.*?<\/title>/,"<title>"+title+" · 学员版</title>").replace("AI 课程工作台",title);
 let tools=[];
 if(!trainer){
   tools=data("resources/tools.json");
   for(const tool of tools){
     tool.lessons=[...new Set([...tool.lessons.filter(id=>ids.has(id)),...rows.filter(r=>r.tool_ids.includes(tool.id)).map(r=>r.id)])];
     if(tool.id==="T07"&&kind==="personal")tool.material="materials/personal-course/validators/check_workbench.py";
     if(tool.material.startsWith("materials/"))assert.ok(files.has("resources/"+tool.material),tool.material);
   }
   put("tools.json",format(tools));
   const map=resource("software-map.html").replace(/const TOOLS=.*?;const E=/s,()=>"const TOOLS="+embed(tools)+";const E=").replaceAll("共同导学","共同导读");
   put("software-map.html",map);
   const intro=data("lessons/TO02.oilesson");
   intro.files.find(f=>f.path==="software-map.html").content=map;
   files.set("lessons/TO02.oilesson",Buffer.from(format(intro)));
   copy("resources/01-tool-setup.md");
 }else{
   html=html.replace('<a href="software-map.html">软件地图</a>','<a href="03-course-index.md">逐课目录</a>');
 }
 put("student.html",html);
 const records=resource("02-student-work-records.md").split("<!-- TRAINER-WORK-RECORDS:START -->");
 put("02-student-work-records.md",trainer?records[0].split("## 一次练习")[0]+records[1]:records[0]);
 const links="[学员课件](student.html)　[逐课目录](03-course-index.md)　[成果记录](02-student-work-records.md)";
 const first=lessons[0].id;
 const route=trainer?"从 [TRN01](student.html#TRN01) 开始，准备好录音录像设备、计时器和[训练手册](materials/trainer-course/01-training-workbook.md)。共同基础完成后，选择新手或技术路线，记录试讲反馈和复练变化。":
 "从 [TO01](student.html#TO01) 开始完成共同导读 3 课，查看[工具准备](01-tool-setup.md)和[软件地图](software-map.html)。Codex 和 Claude Code 各有 8 课，可按需要选学或全部学习。\n\n"+
 (kind==="personal"?"接下来从 [PER01](student.html#PER01) 学习 24 课个人效率与自动化。PER17 使用[工作台起始页面](materials/personal-course/workbench/workbench-starter.html)。":"接下来从 [ENT01](student.html#ENT01) 学习 18 课企业应用与落地。复制[练习工程](materials/enterprise-course/report_trial_starter/README.md)时保留相邻数据目录，按课程安排使用开发集和阶段验证集。");
 put("README.md","# "+title+"\n\n"+summary+"\n\n"+links+"　[使用指南](00-user-guide.md)\n");
 put("00-user-guide.md","# "+title+" · 学习指南\n\n"+summary+"\n\n"+links+"\n\n## 学习顺序\n\n"+route+"\n\n## 练习和保存\n\n完整解压资料目录，保留相对路径。每课从「练习与作业」下载原始作业单，在副本中练习。记录操作、证据和待解决的问题。作业中请勿写入凭据或验证码。\n");
 let index="# "+title+" · 逐课目录\n\n"+summary+"\n\n[使用指南](00-user-guide.md)　[开始学习](student.html#"+first+")\n";
 for(const g of stages){
   index+="\n## "+g.title+"\n\n| 课号 | 标题 | 分钟 | 练习 |\n| --- | --- | ---: | --- |\n";
   for(const l of g.lessons)index+="| ["+l.id+"](student.html#"+l.id+") | "+l.title.replace(/^\w+ · /,"").replaceAll("|","\\|")+" | "+l.minutes+" | [作业单](assignments/"+l.id+".md) |\n";
 }
 put("03-course-index.md",index);
 for(const row of rows)for(const p of row.material_paths)assert.ok(files.has("resources/"+p),row.id+" "+p);
 for(const ref of lessons)for(const file of data(ref.lessonPath).files)assert.ok(files.has("resources/"+file.path),file.path);
 put("student-package-check.json",format({package:title,lesson_count:total,slide_count:pages,assignment_count:total,tool_count:tools.length,tracks,
   packaged_student_html_sha256:createHash("sha256").update(html).digest("hex"),
   ...(trainer&&{trainer_routes:data("resources/student-package-check.json").trainer_routes})}));
 const resourceFiles=[...files.keys()].filter(n=>n.startsWith("resources/")).sort();
 const subject={personal:"个人效率与自动化",enterprise:"企业 AI 应用",trainer:"讲师训练"}[kind];
 const icon={personal:"bolt",enterprise:"building",trainer:"school"}[kind];
 const manifest={...all,id:"ai."+kind,title,subject,icon,description,stages,resourceFiles};
 files.set(manifestName,Buffer.from(format(manifest)));
 files.set("README.md",Buffer.from("# "+title+"\n\n"+summary+"\n\n"+instructions));
 files.set("media/README.md",Buffer.from(mediaGuide));
 const pkg=await fromProject(n=>files.get(n));
 const visible=studentCopy(pkg);
 assert.equal(pkg.stages.flatMap(s=>s.lessons).filter(l=>l.teaching?.recording&&l.teaching?.preparation&&l.teaching?.cover).length,total);
 assert.equal(pkg.stages.flatMap(s=>s.lessons.flatMap(l=>l.sections.filter(s=>s.speakerNotes))).length,pages);
 for(const g of visible.stages)for(const l of g.lessons)assert.ok(!l.teaching&&!l.sections.some(s=>s.speakerNotes)&&!l.exercises.some(e=>"answer" in e||"explanation" in e));
 for(const [name,value] of files){
   const path=join(dir,name);mkdirSync(dirname(path),{recursive:true});writeFileSync(path,value,{flag:"wx"});
 }
 assert.deepEqual(await fromProject(n=>readFileSync(join(dir,n))),pkg);
 console.log(title,{lessons:total,pages,resources:resourceFiles.length,files:files.size});
}
assert.equal(used.size,71);
