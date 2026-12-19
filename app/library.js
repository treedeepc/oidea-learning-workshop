import {tr,locale} from "./i18n.js";
import {projectFiles,exportZip,sampleProjectZip,importFiles,fromProject} from "./archives.js";
import {protectionOf,openCourse,sealCourse,unlockCourse} from "./protection.js";
import {fillSamples} from "./samples.js";
import {starter,manifestName} from "./template.js";
import {parseCourse,serializeCourse,studentCopy,hasTeaching} from "./atlas-course-format.js";
import {english,rust} from "./catalog.js";
import {host,request,projectRead,read,save,storePackage,erase,cached,fileOut} from "./platform.js";
import {btn,el,row,dlg,notice,fileButton,flat,uid,select,input} from "./ui.js";
import {digest} from "./peers.js";
export const builtins=[english(),rust()];
export const courseTitle=(pkg,part=pkg)=>builtins.includes(pkg)?tr(part.title):part.title;
export const courses=new Map(builtins.map(pkg=>[pkg.id,pkg]));
export const progress=new Map();
export const sources=new Map();
// Only the master is stored. Its student view has independent learning records.
const counterparts=new Map();
export const otherView=key=>counterparts.get(key);
// For a locked course the registry and the persistent catalog contain no private lesson data.
const protectedViews=new Map();
const sharedCourse=pkg=>hasTeaching(pkg)||pkg.edition!=="student"&&(pkg.practiceArchive||pkg.stages.some(g=>g.lessons.some(l=>l.blockOrder)));
const credentials=new WeakMap();
export const credentialFor=pkg=>credentials.get(pkg);
export const locked=key=>protectedViews.has(key)&&courses.get(key)===protectedViews.get(key);
export function lockTeachers(){
 for(const [key,visible] of protectedViews){
   credentials.delete(courses.get(key));
   courses.set(key,visible);
 }
}
export function authorizeTeacher(key){
 const choices=key?[key].filter(locked):[...protectedViews.keys()].filter(locked);
 if(!choices.length)return true;
 const {d,body}=dlg(tr("验证教师身份"));
 const picker=choices.length>1?select(body,tr("课程"),choices.map(k=>[k,courses.get(k).title])):null;
 if(!picker)el(body,"strong","",courses.get(choices[0]).title);
 const password=input(body,tr("教师端密码"),tr("输入导出时设置的密码"),"","password");
 password.autocomplete="off";
 const verify=btn(body,tr("验证并进入"),async()=>{
   const selected=picker?.value||choices[0], visible=protectedViews.get(selected);
   const result=await unlockCourse(visible,password.value);
   if(!d.open||protectedViews.get(selected)!==visible)return;
   courses.set(selected,result.pkg);credentials.set(result.pkg,result.credential);
   d.close("ok");
 },"primary");
 password.onkeydown=e=>{if(e.key==="Enter"&&!e.isComposing)verify.click();};
 password.focus();
 return new Promise(resolve=>d.addEventListener("close",()=>{password.value="";resolve(d.returnValue==="ok");},{once:true}));
}
// The same public course ID resumes the learner's work from older student-only ZIPs.
const recordKey=key=>key.replace(/^preview\./,"local.");
function register(key,pkg,h){
 protectedViews.delete(key);
 const secured=!!protectionOf(pkg)?.teacher;
 if(secured)protectedViews.set(key,pkg);
 courses.set(key,pkg);sources.set(key,h);
 const preview=counterparts.get(key);
 if(preview){
   courses.delete(preview);sources.delete(preview);counterparts.delete(preview);counterparts.delete(key);
 }
 if(key.startsWith("teacher.")&&(secured||sharedCourse(pkg))){
   const view="preview."+digest(pkg.id+"/student");
   const publicCourse=secured?pkg:studentCopy(pkg);
   courses.set(view,publicCourse);sources.set(view,digest(serializeCourse(publicCourse)));
   counterparts.set(key,view);counterparts.set(view,key);
 }
}
let imports={};
// A bundled course and a student view share their content with another role.
// Only change visibility in this library when removing either of those.
let shelf={};
const shelfId=(key,teacher)=>(teacher?"teacher/":"student/")+key;
export const courseShelf=(key,teacher)=>shelf[shelfId(key,teacher)]||"active";
export const viewOnly=key=>builtins.includes(courses.get(key))||key.startsWith("preview.");
async function updateShelf(changes){
 const next={...shelf};
 for(const [id,status] of changes){
   if(status==="active")delete next[id];else next[id]=status;
 }
 await save("course-shelf",next);
 shelf=next;
}
export async function moveCourse(key,teacher,status){
 if(!courses.has(key)||!["active","archived","removed"].includes(status))return;
 if(status==="removed"&&!viewOnly(key))return;
 await updateShelf([[shelfId(key,teacher),status]]);
}
function empty(){return {done:[],mistakes:{},notes:{},attempts:{},current:"",updated:0};}
async function restoreState(key){
 const data=await read("progress/"+key,empty());
 if(!data.snapshot)return data;
 const raw=await cached(data.snapshot);
 if(!raw)throw Error(tr("学习记录分片损坏，请检查存储空间"));
 return JSON.parse(raw);
}
export async function restore(){
 shelf=await read("course-shelf",{});
 imports=await read("catalog",{});
 for(const [key,h] of Object.entries(imports)){
  try{const pkg=await openCourse(await cached(h));register(key,pkg,h);}
  catch{notice(tr("本地课程损坏，请重新导入 ")+key);}
 }
 for(const key of courses.keys())await state(key);
}
export async function state(key){
 const record=recordKey(key);
 if(!progress.has(record))progress.set(record,await restoreState(record));
 if(record!==key)progress.set(key,progress.get(record));
 return progress.get(record);
}
const pending=new Map();
export function persist(key){
 key=recordKey(key);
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
export function libraryEntries(teacher=false,section="active"){
 return [...courses].filter(([key,pkg])=>{
   if(section!=="all"&&courseShelf(key,teacher)!==section)return false;
   if(builtins.includes(pkg))return true;
   if(key.startsWith("local.")&&sources.get(key)===sources.get(key.replace("local.","preview.")))return false;
   return key.startsWith("teacher.")===teacher;
 });
}
export function teachingCopy(key){
 const found=libraryEntries(true).find(([id])=>id===key);
 if(!found)throw Error(tr("学生本地课包不能发布到服务器"));
 return studentCopy(found[1]);
}
function confirmReplacement(){
 const {d,body}=dlg(tr("更新课程"));
 el(body,"p","",tr("同一 ID 的本地课程已存在，替换教材并沿用相同课时 ID 的学习进度？"));
 btn(body,tr("替换教材"),()=>d.close("replace"),"primary");
 return new Promise(resolve=>d.addEventListener("close",()=>resolve(d.returnValue==="replace"),{once:true}));
}
export async function addCourse(pkg,teacher=false,editing=null){
 const reuse=credentialFor(editing);
 let envelope=protectionOf(pkg);
 const edited=reuse?parseCourse(pkg):null;
 if(reuse){
   envelope=await sealCourse(edited,"",reuse);
   pkg=await openCourse(envelope);
 }else if(!envelope)pkg=parseCourse(pkg);
 const secured=!!envelope?.teacher;
 const key=(teacher||secured||sharedCourse(pkg)?"teacher.":"local.")+digest([pkg.id,secured?"full":pkg.edition||"full"].join("/"));
 const text=envelope?JSON.stringify(envelope):serializeCourse(pkg);
 const view=key.replace(/^local\./,"preview.");
 if(!teacher&&!secured&&pkg.edition==="student"&&sources.get(view)===digest(serializeCourse(pkg))){
   await moveCourse(view,false,"active");
   return view;
 }
 if(courses.has(key)&&courses.get(key)!==editing&&sources.get(key)!==digest(text)){
   // Randomized encryption changes bytes even if the lesson is unchanged.
   const unchanged=!secured&&!protectedViews.has(key)&&serializeCourse(courses.get(key))===serializeCourse(pkg);
   if(!unchanged&&!await confirmReplacement())return;
 }
 const h=await storePackage(text);
 const old=sources.get(key);
 const next={...imports,[key]:h};await save("catalog",next);imports=next;
 register(key,pkg,h);
 if(reuse){courses.set(key,edited);credentials.set(edited,reuse);}
 await state(key);
 if(otherView(key))await state(otherView(key));
 if(old&&old!==h&&!Object.values(imports).includes(old))await erase(old);
 const target=teacher?key:otherView(key)||key;
 if(!editing&&courseShelf(target,teacher)!=="active")await moveCourse(target,teacher,"active");
 return target;
}
export async function removeCourse(key,teacher){
 if(viewOnly(key)){await moveCourse(key,teacher,"removed");return;}
 if(!imports[key]||key.startsWith("teacher.")!==teacher)throw Error(tr("未找到本地课程。"));
 const view=otherView(key);
 const clear=[[shelfId(key,teacher),"active"]];
 if(view)clear.push([shelfId(view,false),"active"]);
 await updateShelf(clear);
 const next={...imports},h=next[key];delete next[key];await save("catalog",next);
 imports=next;courses.delete(key);sources.delete(key);protectedViews.delete(key);
 if(view){courses.delete(view);sources.delete(view);counterparts.delete(view);counterparts.delete(key);}
 if(!Object.values(imports).includes(h))await erase(h);
}
function sampleButton(parent,style){
 btn(parent,tr("下载示例项目 ZIP"),async()=>{
   notice(tr("正在打包课程…"));
   const bytes=await sampleProjectZip(await fillSamples(starter(locale==="en")));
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
 for(const [file,hint] of [[manifestName,"课程信息、阶段、课时与练习"],["lessons/","每课的正文与代码示例"],["media/","本地图片、音频和视频"],["README.md","编写与导入说明"]]){
   el(files,"dt","",file);el(files,"dd","",tr(hint));
 }
 const plan=step(tr("编排阶段与课时"));
 el(plan,"p","",tr("双击 course.oicourse 编辑课程信息和目录。每课的公开内容存到 lessons/，讲稿、备课、录制脚本、答案与解析存到 teaching/。"));
 const manifest=projectFiles(starter(locale==="en"),{template:true}).get(manifestName);
 example(plan,tr("查看示例课时结构"),JSON.parse(new TextDecoder().decode(manifest)).stages[0].lessons[0]);
 const write=step(tr("编写正文、练习和媒体"));
 for(const [label,hint] of [[tr("正文"),tr("把 UTF-8 编码的 .md 或 .txt 放入 lessons/。每段用 path 引用文件，或用 body 直接写入正文。")],[tr("练习"),tr("在「练习与作业」填写题目、参考答案与解析。编辑器会按课时分开保存。")],[tr("媒体库"),tr("将文件放进 media/，在「页面编辑 → 内容块」下方选择插入图片、音频或视频，点选文件。单个文件最多 32 MiB。")]]){
   const p=el(write,"p");el(p,"strong","",label);p.append(hint);
 }
 example(write,tr("查看音视频引用示例"),{media:[{type:"audio",title:tr("朗读"),path:"media/audio/intro.mp3"},{type:"video",title:tr("演示"),path:"media/video/demo.mp4"}]});
 const test=step(tr("导入并试学"));
 el(test,"p","",tr("保存后点击「导入课程」，选择「当前项目」并允许读取，也可以选择整个文件夹或 ZIP。若正文引用了文件，请连同目录一起导入。"));
 el(test,"p","",tr("打开「我的课程 → 查看课件」，逐课检查正文、媒体播放和练习。修改项目后更新 version，保留原有课程和课时 id，再次导入即可更新本地副本。"));
 btn(test,tr("导入课程"),openImport,"","up");
 const share=step(tr("导出并分享"));
 el(share,"p","",tr("右键课程目录、清单或课程卡片，选择「加密导出课件」。完整课件可设置教师端密码，留空时切换教师端无需验证。仅学生版移除讲师资料、答案和解析。"));
 el(share,"p","muted",tr("接收者可以直接导入 ZIP，无需解压。导入和导出都在本机完成，只有在教室中确认发布后才会上传学生版。"));
}
export function importDialog(done,teacher=false){
 const {d,body}=dlg(tr("导入课程"));
 el(body,"p","",tr("支持加密课件 ZIP、未加密的项目 ZIP 和独立 .oicourse 文件。每个项目 ZIP 只放一份课程清单及其引用的文件，也可直接选择项目目录。"));
 el(body,"p","muted",tr("含讲师资料的课件导入一次，两端自动分开展示。普通课包只存入当前课程库。"));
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
 fileButton(bar,tr("选择课程文件"),".zip,.oicourse",file=>load(()=>importFiles(file)),"primary");
 fileButton(bar,tr("选择课程目录"),"",files=>load(()=>importFiles(files)),"","file",true);
 if(host)btn(bar,tr("当前项目"),()=>load(()=>fromProject(projectRead)),"","book");
 if(host)el(body,"p","muted",tr("读取当前项目需要项目读取权限。仅加载根目录 course.oicourse 及引用的课时、讲师资料、课文、媒体和公开资料。"));
 sampleButton(body,"plain");
}
export async function exportCourse(key){
 if(host){
   const owner=key.startsWith("preview.")?otherView(key):key;
   if(await request("open-export",{key,owner}))return;
 }
 if(await authorizeTeacher(key))exportDialog(courses.get(key));
}
export async function exportFromCatalog(key,owner){
 if(!courses.has(key)){
   const h=(await read("catalog",{}))[owner];
   if(!h)throw Error(tr("未找到本地课程。"));
   register(owner,await openCourse(await cached(h)),h);
 }
 if(!courses.has(key))throw Error(tr("未找到本地课程。"));
 if(await authorizeTeacher(key))return exportDialog(courses.get(key));
}
export function exportDialog(pkg,load){
 const {d,body}=dlg(tr("加密导出课件"),"export-dialog");
 const summary=row(body,"export-summary");
 el(summary,"strong","",courseTitle(pkg));
 el(summary,"span","",flat(pkg).length+tr(" 课"));
 if(load)el(body,"p","muted",tr("按当前编辑内容导出。请另行保存项目。"));
 const student=pkg.edition==="student";
 const edition=select(el(body,"label","field",tr("导出内容")),tr("导出内容"),student?[["student",tr("学生版")]]:[["all",tr("完整课件 · 学生和教师共用")],["student",tr("仅学生版 · 不含讲稿和参考答案")]]);
 const password=input(body,tr("教师端密码（选填）"),tr("留空时切换教师端无需验证"),"","password");
 password.autocomplete="new-password";
 const hint=el(body,"p","export-hint");
 const explain=()=>hint.textContent=edition.value==="student"?tr("学生版不含讲师资料、答案和解析。"):password.value?tr("学生可直接学习。进入教师端需要密码，忘记密码需从原稿重新导出。"):tr("未设置密码，拿到完整课件的人都能进入教师端。");
 password.oninput=explain;
 edition.onchange=()=>{
   const hide=edition.value==="student";
   password.parentElement.hidden=hide;
   password.disabled=hide;
   if(hide)password.value="";
   explain();
 };
 edition.onchange();
 el(body,"p","muted",tr("ZIP 自动加密，不含学习记录、作业记录、密钥和 AI 笔记。"));
 const bar=row(body,"dialog-actions");
 let working=false;
 async function output(){
   if(working)return;
   const pass=password.value;
   if(pass&&!pass.trim())throw Error(tr("密码不能全为空格。"));
   const onlyStudent=edition.value==="student";
   working=true;bar.inert=true;password.readOnly=true;edition.disabled=true;
   try{
     if(load)notice(tr("正在读取项目文件…"));
     const full=load?await load():pkg;
     if(!d.open)return;
     notice(tr("正在加密课程…"));
     const data=await exportZip(onlyStudent?studentCopy(full):full,pass);
     if(!d.open)return;
     if(await fileOut(pkg.id+".zip",data)){d.close();notice(tr("课程已导出"));}
     else notice(tr("已取消保存"));
   }catch(e){if(d.open)throw e;}
   finally{working=false;bar.inert=false;password.readOnly=false;edition.disabled=false;}
 }
 d.addEventListener("close",()=>{password.value="";});
 btn(bar,tr("取消"),()=>d.close());
 btn(bar,tr("导出 ZIP"),output,"primary","down");
 edition.focus();
 return d;
}
