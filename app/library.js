import {tr,locale} from "./i18n.js";
import {projectFiles,exportZip,importFiles,fromProject} from "./archives.js";
import {fillSamples} from "./samples.js";
import {starter,manifestName} from "./template.js";
import {parseCourse,serializeCourse,studentCopy} from "./atlas-course-format.js";
import {english,rust} from "./catalog.js";
import {host,projectRead,read,save,storePackage,erase,cached,fileOut} from "./platform.js";
import {btn,el,row,dlg,notice,fileButton,flat,uid,select} from "./ui.js";
import {digest} from "./peers.js";
export const builtins=[english(),rust()];
export const courseTitle=(pkg,part=pkg)=>builtins.includes(pkg)?tr(part.title):part.title;
export const courses=new Map(builtins.map(pkg=>[pkg.id,pkg]));
export const progress=new Map();
export const sources=new Map();
let imports={};
function empty(){return {done:[],mistakes:{},notes:{},attempts:{},current:"",updated:0};}
async function restoreState(key){
 const data=await read("progress/"+key,empty());
 if(!data.snapshot)return data;
 const raw=await cached(data.snapshot);
 if(!raw)throw Error(tr("学习记录分片损坏，请检查存储空间"));
 return JSON.parse(raw);
}
export async function restore(){
 imports=await read("catalog",{});
 for(const [key,h] of Object.entries(imports)){
  try{const pkg=parseCourse(await cached(h));courses.set(key,pkg);sources.set(key,h);}
  catch{notice(tr("本地课程损坏，请重新导入 ")+key);}
 }
 for(const key of courses.keys())progress.set(key,await restoreState(key));
}
export async function state(key){
 if(!progress.has(key))progress.set(key,await restoreState(key));
 return progress.get(key);
}
const pending=new Map();
export function persist(key){
 const s=progress.get(key);s.updated=Date.now();
 const prev=pending.get(key)||Promise.resolve();
 const task=prev.catch(()=>{}).then(async()=>{
   const raw=JSON.stringify(s);
   const old=await read("progress/"+key,null);
   const next=raw.length>300000?{snapshot:await storePackage(raw)}:s;
   await save("progress/"+key,next);
   if(old?.snapshot&&old.snapshot!==next.snapshot)await erase(old.snapshot);
 });
 pending.set(key,task);
 return task;
}
export function seed(subject=tr("通识"),title=tr("我的课程")){
 return {format:"atlas.course",schemaVersion:1,id:"mine."+uid(),version:"1.0.0",subject,title,description:tr("自主学习课程"),stages:[{title:tr("第一阶段"),id:"start",lessons:[{
  id:"intro",title:tr("第一课"),objectives:[tr("掌握核心概念")],minutes:20,sections:[{title:tr("讲解"),type:"text",body:tr("请在这里填写正文。")}],
  exercises:[],media:[],files:[],sources:[],vocabulary:[],prerequisites:[]
 }]}]};
}
// Only teacher-owned imports and built-ins can ever enter the publication picker.
export function libraryEntries(teacher=false){
 return [...courses].filter(([key,pkg])=>builtins.includes(pkg)||key.startsWith("teacher.")===teacher);
}
export function teachingCopy(key){
 const found=libraryEntries(true).find(([id])=>id===key);
 if(!found)throw Error(tr("学生本地课包不能发布到服务器"));
 return studentCopy(found[1]);
}
export async function addCourse(pkg,teacher=false,editing=null){
 pkg=parseCourse(pkg);
 const key=(teacher?"teacher.":"local.")+digest([pkg.id,pkg.edition||"full"].join("/"));
 const text=serializeCourse(pkg);
 if(courses.has(key)&&courses.get(key)!==editing&&sources.get(key)!==digest(text)&&!confirm(tr("同一 ID 的本地课程已存在，替换教材并沿用相同课时 ID 的学习进度？")))return;
 const h=await storePackage(text);
 const old=sources.get(key);
 const next={...imports,[key]:h};await save("catalog",next);imports=next;
 courses.set(key,pkg);sources.set(key,h);
 await state(key);
 if(old&&old!==h&&!Object.values(imports).includes(old))await erase(old);
 return key;
}
export async function removeCourse(key){
 if(!imports[key]||!confirm(tr("移除本地课程？学习记录将保留。")))return false;
 const next={...imports},h=next[key];delete next[key];await save("catalog",next);
 imports=next;courses.delete(key);sources.delete(key);
 if(!Object.values(imports).includes(h))await erase(h);
 return true;
}
function sampleButton(parent,style){
 btn(parent,tr("下载示例项目 ZIP"),async()=>{
   notice(tr("正在打包课程…"));
   const bytes=await exportZip(await fillSamples(starter(locale==="en")));
   notice(await fileOut("learning-workshop.zip",bytes)?tr("课程已导出"):tr("已取消保存"));
 },style,"down");
}
export function projectGuide(root,openImport){
 const guide=el(root,"article","package-guide");
 const top=row(guide,"split");
 const intro=el(top,"div");
 el(intro,"h1","",tr("创建课程包"));
 el(intro,"p","muted",tr("示例项目包含两课文字练习、一课音频和两课视频。修改后可导出独立的 ZIP 课程包。"));
 sampleButton(top,"primary");
 const steps=el(guide,"ol","box guide-steps");
 function step(title){
   const li=el(steps,"li");
   el(li,"h2","",title);
   return li;
 }
 function example(parent,title,value){
   const details=el(parent,"details");
   el(details,"summary","",title);
   el(details,"pre","",JSON.stringify(value,null,2));
 }
 const start=step(tr("准备课程项目"));
 el(start,"p","",tr("在 OpenIDEA 欢迎页或「文件 → 新建项目」中选择「Learning Workshop」，填写名称、学科和示例语言。"));
 el(start,"p","muted",tr("也可以下载示例 ZIP，解压后打开文件夹。首次制作自己的课程时，给示例换一个唯一的课程 id。"));
 const files=el(start,"dl","guide-files");
 for(const [file,hint] of [[manifestName,"课程信息、阶段、课时与练习"],["lessons/","每课的正文与代码示例"],["media/","本地音频、视频"],["README.md","编写与导入说明"]]){
   el(files,"dt","",file);el(files,"dd","",tr(hint));
 }
 const plan=step(tr("编排阶段与课时"));
 el(plan,"p","",tr("在清单中填写 title、subject 和 description。按教学顺序排列 stages，每个阶段的 lessons 里放课时。复制课时后，修改 id、标题、时长和学习目标，再为新课指定独立的正文路径。"));
 const manifest=projectFiles(starter(locale==="en"),{template:true}).get(manifestName);
 example(plan,tr("查看示例课时 JSON"),JSON.parse(new TextDecoder().decode(manifest)).stages[0].lessons[0]);
 const write=step(tr("编写正文、练习和音视频"));
 for(const [label,hint] of [[tr("正文"),tr("把 UTF-8 编码的 .md 或 .txt 放入 lessons/。每段用 path 引用文件，或用 body 直接写入正文。")],[tr("练习"),tr("在 exercises 中填写题目。选择题的 answer 从 0 开始，第二个选项填 1。实践题可写参考答案和解析。")],[tr("音视频"),tr("将文件放进 media/，在课时的 media 数组中写明类型、标题和相对路径。单个文件最多 32 MiB。")]]){
   const p=el(write,"p");el(p,"strong","",label);p.append(hint);
 }
 example(write,tr("查看音视频引用示例"),{media:[{type:"audio",title:tr("朗读"),path:"media/audio/intro.mp3"},{type:"video",title:tr("演示"),path:"media/video/demo.mp4"}]});
 const test=step(tr("导入并试学"));
 el(test,"p","",tr("保存后点击「导入课程」，选择「当前项目」并允许读取，也可以选择整个文件夹或 ZIP。若正文引用了文件，请连同目录一起导入。"));
 el(test,"p","",tr("打开「我的课程 → 查看课件」，逐课检查正文、媒体播放和练习。修改项目后更新 version，保留原有课程和课时 id，再次导入即可更新本地副本。"));
 btn(test,tr("导入课程"),openImport,"","up");
 const share=step(tr("导出并分享"));
 el(share,"p","",tr("在课件详情中选择「导出课程 → 导出 ZIP」。自学 / 教师版保留答案和解析，学生版会移除练习答案和解析。分享前请检查正文和附件中是否包含答案。"));
 el(share,"p","muted",tr("接收者可以直接导入 ZIP，无需解压。导入和导出都在本机完成，只有在教室中确认发布后才会上传学生版。"));
}
export function importDialog(done,teacher=false){
 const {d,body}=dlg(tr("导入课程"));
 el(body,"p","",tr("支持任意学科。可直接打开 ZIP、单文件 JSON，或选择包含课程清单和资源的目录。"));
 el(body,"p","muted",teacher?tr("仅保存到教师课程库。选择教室并确认发布后才上传学生版。"):tr("只保存到学生课程库，不能上传到教室服务器。"));
 let working=false;
 async function load(source){
   if(working)return;
   working=true;
   try{
     notice(tr("正在检查课程…"));
     const pkg=await source();
     if(!d.open)return;
     const key=await addCourse(pkg,teacher);
     if(!key){notice(tr("已取消保存"));return;}
     notice(tr("已导入 ")+pkg.title+" · "+flat(pkg).length+tr(" 课"));
     d.close();done(key);
   }finally{working=false;}
 }
 const bar=row(body,"course-import");
 fileButton(bar,tr("选择 ZIP 或 JSON"),".zip,.json",file=>load(()=>importFiles(file)),"primary");
 fileButton(bar,tr("选择课程目录"),"",files=>load(()=>importFiles(files)),"","file",true);
 if(host)btn(bar,tr("当前项目"),()=>load(()=>fromProject(projectRead)),"","book");
 if(host)el(body,"p","muted",tr("读取当前项目需要项目读取权限。仅加载根目录 course.atlas-course.json 及引用的课文和媒体。"));
 sampleButton(body,"plain");
}
export function exportDialog(pkg){
 const {d,body}=dlg(tr("导出课程"));
 el(body,"p","muted",pkg.title+" · "+flat(pkg).length+tr(" 课。学习记录、作业、密钥和 AI 笔记不会写入课程包。"));
 const edition=select(body,tr("导出内容"),pkg.edition==="student"?[["student",tr("学生版")]]:[["all",tr("自学 / 教师版 · 含答案和解析")],["student",tr("学生版 · 移除练习答案和解析")]]);
 el(body,"p","muted",tr("ZIP 包含可编辑的清单、课文、说明和媒体。解压后可以继续制作课程。"));
 const l=el(body,"label","line",tr("另存为 JSON 时内嵌音视频"));const check=el(null,"input");check.type="checkbox";check.checked=true;l.prepend(check);
 const bar=row(body,"dialog-actions");
 const output=()=>edition.value==="student"?studentCopy(pkg):pkg;
 btn(bar,tr("另存为 JSON"),async()=>{
  if(await fileOut(pkg.id+".atlas-course.json",serializeCourse(output(),check.checked))){d.close();notice(tr("课程已导出"));}
 },"","down");
 btn(bar,tr("导出 ZIP"),async()=>{
   notice(tr("正在打包课程…"));
   const bytes=await exportZip(output());
   if(!d.open)return;
   if(await fileOut(pkg.id+".zip",bytes)){d.close();notice(tr("课程已导出"));}
   else notice(tr("已取消保存"));
 },"primary","down");
}
