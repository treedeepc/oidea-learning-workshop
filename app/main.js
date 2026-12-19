import {tr,locale,preference,setLocale} from "./i18n.js";
import {btn,el,select,icon,row,notice,error,input,dlg,flat,heading,meter,fileButton} from "./ui.js";
import {host,request,save,read} from "./platform.js";
import {projectGuide,courseTitle,courses,libraryEntries,builtins,progress,state,persist,restore,moveCourse,addCourse,importDialog,exportCourse,seed,otherView,authorizeTeacher,lockTeachers,locked} from "./library.js";
import {courseMenu,closeCourseMenu} from "./course-menu.js";
import {teacherSettings,restoreRooms,rooms,roomDialog,classroom,guard,stopLesson,stopSharing} from "./classroom.js";
import {editorPage} from "./editor.js";
import {lessonPage} from "./reader.js";
import {sendPersonal,receivePersonal} from "./personal.js";
import {digest} from "./peers.js";
import {courseBadge,iconPicker} from "./course-icons.js";

const app=document.querySelector("#app");
let teacher=false, view="home",current,readerEvents;
async function changeRole(key){
 if(!teacher&&!await authorizeTeacher(key))return false;
 if(teacher)lockTeachers();
 teacher=!teacher;stopSharing();return true;
}
async function switchRole(){
 if(await changeRole())home();
}
function frame(page,title,refresh=home){
 closeCourseMenu();
 readerEvents?.abort();
 current=refresh;
 window.speechSynthesis?.cancel();stopLesson();
 for(const node of app.querySelectorAll("video,audio"))node.pause();
 view=page;app.replaceChildren();
 const shell=el(app,"div","shell"+(page==="reader"?" focus":""));
 const side=el(shell,"aside","side");
 const logo=row(side,"logo");const brand=el(logo,"img","brand");brand.alt="";brand.src="__WORKSHOP_BRAND__";el(logo,"strong","",tr("学习工坊"));
 const links=el(side,"nav");
 function tab(name,symbol,key,fn){
   const b=btn(links,name,fn,"nav"+(view===key?" active":""),symbol);
   if(view===key)b.setAttribute("aria-current","page");
 }
 tab(teacher?tr("教师工作台"):tr("学习首页"),"home","home",home);
 tab(tr("我的课程"),"book","library",libraryPage);
 tab(tr("我的教室"),"school","rooms",roomPage);
 if(teacher)tab(tr("创建课程包"),"edit","guide",guidePage);
 else tab(tr("错题复习"),"review","review",reviewPage);
 const foot=el(side,"div","side-bottom");
 btn(foot,tr("设置"),settings,"nav","settings");
 btn(foot,teacher?tr("切换学生端"):tr("切换教师端"),switchRole,"nav","school");
 const main=el(shell,"main");
 const top=row(main,"split top");
 el(top,"strong","crumb",(teacher?tr("教师端"):tr("学生端"))+"　/　"+title);
 const actions=row(top);
 btn(actions,tr("导入课程"),()=>importDialog(k=>k?showCourse(k):home(),teacher),"","up");
 if(page==="reader")btn(actions,tr("设置"),settings,"","settings");
 else if(page==="home")btn(actions,tr("添加材料"),materials,"","file");
 else if(page!=="guide")btn(actions,teacher?tr("创建教室"):tr("输入邀请码"),()=>roomDialog(teacher,showRoom),"primary",teacher?"add":"school");
 const root=el(main,"div","workspace");window.scrollTo(0,0);
 return root;
}
function guidePage(){
 projectGuide(frame("guide",tr("创建课程包"),guidePage),()=>importDialog(showCourse,true));
}
function settings(){
 const {d,body}=dlg(tr("学习设置"));
 const line=row(body);
 const language=select(line,tr("界面语言"),[["auto",tr("跟随系统")],["zh-CN","简体中文"],["en","English"]],preference);
 btn(line,tr("保存语言设置"),async()=>{
   await save("locale",language.value);
   setLocale(language.value);d.close();await current();
 });
 if(teacher)teacherSettings(body);
 else el(body,"p","muted",tr("导入课程和自学记录保存在本机。加入教室时使用老师提供的服务地址和教室码或课程码。"));
 if(!host){el(body,"p","",tr("浏览器端可离线阅读已加载的课程。AI 由 OpenIDEA 插件使用宿主密钥调用。"));return;}
 const url=input(body,tr("模型服务地址"),"https://…/v1/responses");
 const model=input(body,tr("模型名称"),tr("填写服务支持的模型"));
 const key=input(body,tr("API 密钥"),tr("留空沿用原密钥"),"","password");
 el(body,"p","muted",tr("Responses 使用 web_search。Chat Completions 的检索能力取决于服务商。仅在课内点击检索时发送公开主题。"));
 request("config").then(v=>{url.value=v.endpoint||"";model.value=v.model||"";}).catch(error);
 btn(body,tr("保存模型设置"),async()=>{await request("configure",{endpoint:url.value,model:model.value,key:key.value});key.value="";notice(tr("设置已保存"));},"primary");
}
function sortedCourses(section="active"){
 return libraryEntries(teacher,section).sort(([a],[b])=>(progress.get(b)?.updated||0)-(progress.get(a)?.updated||0));
}
function home(){
 const root=frame("home",teacher?tr("教师工作台"):tr("学习首页"));
 const intro=row(root,"split");
 heading(intro,teacher?tr("教师工作台"):tr("今天学点什么？"),teacher?tr("准备教材，发布课程，查看学生提交的作业。"):tr("在教室里跟随老师，或按自己的节奏离线学习。"));
 const active=sortedCourses();
 const dual=el(root,"div","dual");
 const hero=el(dual,"section","hero");
 if(teacher){
   el(hero,"div","kicker",tr("备课中心"));
   el(hero,"h2","",tr("新建课程项目"));
   el(hero,"p","",tr("从 OpenIDEA 的「文件 → 新建项目」选择「Learning Workshop」，编写课件后在此导入。"));
   btn(hero,tr("课程项目指南"),guidePage,"light","edit");
 }else if(active.length){
   const [key,pkg]=active[0],s=progress.get(key),lessons=flat(pkg),resume=lessons.find(l=>l.id===s.current)||lessons[0];
   el(hero,"div","kicker",s.current?tr("继续学习"):tr("推荐课程"));
   el(hero,"h2","",courseTitle(pkg));
   el(hero,"p","",tr("第 ")+(lessons.indexOf(resume)+1)+tr(" 课 · ")+courseTitle(pkg,resume)+"　/　"+resume.minutes+tr(" 分钟"));
   meter(hero,s.done.filter(id=>lessons.some(l=>l.id===id)).length,lessons.length);
   btn(hero,s.current?tr("继续学习"):tr("开始学习"),()=>openLocal(key,resume.id),"light","arrow");
 }else{
   el(hero,"h2","",tr("当前没有课程"));
   el(hero,"p","",tr("可以导入新课，或从课程库恢复课程。"));
   btn(hero,tr("课程库"),libraryPage,"light","book");
 }
 const room=el(dual,"section","box join");
 const title=row(room);title.append(icon("school"));el(title,"h3","",teacher?tr("我的教室"):tr("进入教室"));
 if(teacher){
  el(room,"p","muted",tr("创建教室后可分别分享 24 小时教室码或课程有效期内的课程码。"));
  btn(room,tr("创建教室"),()=>roomDialog(true,showRoom),"primary","add");
 }else{
  const code=input(room,tr("教室码或课程码"),tr("输入 J 或 K 开头的邀请码"));
  const join=btn(room,tr("下一步"),()=>roomDialog(false,showRoom,code.value.trim()),"primary","arrow");code.onkeydown=e=>{if(e.key==="Enter")join.click();};
 }
 const recent=rooms.find(r=>r.teacher===teacher);
 if(recent)btn(room,recent.title+" ↗",()=>showRoom(recent),"plain");
 const line=row(root,"split subhead");el(line,"h2","",tr("我的课程"));btn(line,tr("全部课程"),libraryPage,"plain","arrow");
 if(active.length)cards(root,active.slice(0,4),"active",home);
}
function cards(root,items,section,refresh){
 const list=el(root,"div","cards");
 if(!items.length)el(list,"p","muted",tr("没有符合条件的课程。"));
 for(const [key,pkg] of items){
   const lessons=flat(pkg), s=progress.get(key), panel=el(list,"section","box course");
   const line=row(panel,"split course-header");
   courseBadge(line,pkg,builtins.includes(pkg)?tr(pkg.subject):pkg.subject);
   const meta=row(line,"course-meta");
   el(meta,"small","",pkg.stages.length+tr(" 阶段 · ")+lessons.length+tr(" 课"));
   el(panel,"h3","",courseTitle(pkg));el(panel,"p","muted",(builtins.includes(pkg)?tr(pkg.description):pkg.description));
   meter(panel,s.done.filter(id=>lessons.some(l=>l.id===id)).length,lessons.length);
   const actions=row(panel,"split");
   if(section!=="active")btn(actions,tr("恢复课程"),async()=>{
     await moveCourse(key,teacher,"active");refresh();notice(tr("课程已恢复"));
   },"","restore");
   if(section==="removed")continue;
   const open=()=>showCourse(key);
   const edit=teacher?async()=>{if(await authorizeTeacher(key))editCourse(courses.get(key));}:null;
   courseMenu(panel,meta,key,teacher,{open,edit,refresh});
   btn(actions,tr("查看课件"),open,section==="active"?"":"plain","book");
   if(section!=="active")continue;
   if(teacher)btn(actions,tr("编辑"),edit,"plain","edit");
   else btn(actions,s.current?tr("继续学习"):tr("开始学习"),()=>openLocal(key,s.current),"plain","arrow");
 }
}
function libraryPage(){
 const root=frame("library",tr("我的课程"),libraryPage);
 const bar=row(root,"split");heading(bar,tr("我的课程"),tr("内置与自己导入的课程可以离线学习。教室课程从「我的教室」进入。"));
 const tabs=row(root,"shelf-tabs");
 let section="active";
 const toolbar=row(root,"toolbar");
 const search=input(toolbar,"",tr("搜索课程或学科"));
 if(!teacher)btn(toolbar,tr("局域网接收"),()=>receivePersonal(showCourse),"","link");
 btn(toolbar,tr("添加材料"),materials,"","file");
 const list=el(root,"div");
 const render=()=>{
  tabs.replaceChildren();list.replaceChildren();
  for(const [id,title] of [["active",tr("当前课程")],["archived",tr("已归档")],["removed",tr("已移除")]]){
    const count=libraryEntries(teacher,id).length;
    if(id==="removed"&&!count&&section!==id)continue;
    const b=btn(tabs,title,()=>{section=id;render();tabs.querySelector('[aria-pressed="true"]').focus({preventScroll:true});});
    b.setAttribute("aria-pressed",String(section===id));
    el(b,"span","",String(count)).setAttribute("aria-hidden","true");
  }
  const items=sortedCourses(section);
  if(!items.length){
    el(list,"p","box muted",section==="active"?tr("当前没有课程"):section==="archived"?tr("暂无已归档的课程。"):tr("暂无可恢复的已移除课程。"));
    return;
  }
  if(section==="removed")el(list,"p","shelf-hint muted",tr("这里可以恢复内置课程和共用课件的学生端副本。已移除的本地课包需重新导入。"));
  cards(list,items.filter(([,p])=>(p.subject+" "+p.title+" "+courseTitle(p)).toLowerCase().includes(search.value.trim().toLowerCase())),section,render);
 };
 search.oninput=render;
 render();
}
function materials(){
 const {d,body}=dlg(tr("添加学习材料"));
 const subject=input(body,tr("学科"),tr("摄影、历史、Go…"),tr("通识"));
 const settings={icon:"book"};
 iconPicker(body,settings);
 const title=input(body,tr("课名"),"",tr("我的材料"));
 const content=input(body,tr("正文"),tr("粘贴文字、Markdown 或代码"),"","textarea");
 const actions=row(body,"dialog-actions");
 fileButton(actions,tr("读取文本"),".txt,.md,.markdown,.rs",async f=>{
   if(f.size>1024*1024)throw Error(tr("材料超过 1 MiB，请拆分"));
   title.value=f.name;content.value=await f.text();
   if(f.name.endsWith(".rs"))subject.value="Rust";
 });
 btn(actions,tr("添加到课程库"),async()=>{
   const p=seed(subject.value,title.value);const chunks=content.value.trim().match(/[\s\S]{1,3600}/gu);
   if(!chunks)throw Error(tr("请输入正文"));
   p.description=tr("个人导入材料");p.icon=settings.icon;
   p.stages[0].lessons=[];
   for(let i=0;i<chunks.length;i+=6)p.stages[0].lessons.push({id:"part"+i,title:title.value+" · "+(1+i/6),minutes:20,objectives:[tr("阅读与批注")],sections:chunks.slice(i,i+6).filter(t=>t.trim()).map((body,j)=>({title:locale==="en"?"Section "+(i+j+1):"第 "+(i+j+1)+" 部分",body,type:subject.value==="Rust"?"code":"text"}))});
   const key=await addCourse(p,teacher);d.close();showCourse(key);
 },"primary");
}
function editCourse(pkg){
 const previous=app.firstElementChild,scroll=window.scrollY,trigger=document.activeElement;
 const page=el(null,"main","course-editor");
 editorPage(page,pkg,{back:()=>{
   app.replaceChildren(previous);
   trigger?.focus({preventScroll:true});
   window.scrollTo(0,scroll);
 },done:showCourse});
 app.replaceChildren(page);
 window.scrollTo(0,0);
 page.querySelector("h1").focus({preventScroll:true});
}
async function showCourse(key){
 if(locked(key)&&!await authorizeTeacher(key)){home();return;}
 const pkg=courses.get(key),s=progress.get(key);
 const root=frame("library",tr("课程详情"),()=>showCourse(key));
 const bar=row(root,"split");
 btn(bar,tr("课程库"),libraryPage,"plain","back");
 const actions=row(bar);
 if(!teacher&&(key.startsWith("local.")||otherView(key)))btn(actions,tr("局域网分享"),()=>sendPersonal(key),"primary","link");
 if(otherView(key)){
   const swap=async()=>{if(await changeRole(otherView(key)))await showCourse(otherView(key));};
   root.closest(".shell").querySelector(".side-bottom button:last-child").onclick=swap;
   btn(actions,teacher?tr("切换学生端"):tr("切换教师端"),swap,"","school");
 }
 btn(actions,tr("导出课程"),()=>exportCourse(key),"","down");
 if(teacher)btn(actions,tr("编辑课程"),()=>editCourse(pkg),"","edit");
 heading(root,courseTitle(pkg),(builtins.includes(pkg)?tr(pkg.description):pkg.description));
 const flatList=flat(pkg),box=el(root,"div","box course-detail");
 courseMenu(box,actions,key,teacher,{refresh:libraryPage});
 meter(box,s.done.filter(id=>flatList.some(l=>l.id===id)).length,flatList.length);
 const tools=row(box,"course-search");
 const search=input(tools,"",tr("搜索课号、标题或主题"),"","search");
 search.setAttribute("aria-label",search.placeholder);
 const recent=flatList.some(l=>l.id===s.current)?s.current:flatList[0].id;
 btn(tools,teacher?tr("进入授课"):s.current?tr("继续学习"):tr("开始学习"),()=>openLocal(key,recent),"primary","arrow");
 const layout=el(box,"div","stage-layout");
 const stageBar=row(layout,"stage-bar");
 const body=el(layout,"div","course-list");
 let selected=0;
 function stage(n){
   const q=search.value.trim().toLowerCase();
   selected=n;
   body.replaceChildren();
   [...stageBar.children].forEach((b,i)=>b.setAttribute("aria-pressed",String(!q&&i===n)));
   const visible=q?flatList.filter(l=>[l.id,courseTitle(pkg,l),...l.objectives,...l.sections.map(b=>b.title)].join(" ").toLowerCase().includes(q)):pkg.stages[n].lessons;
   if(!visible.length)el(body,"p","muted",tr("没有符合条件的课时。"));
   for(const l of visible){
    const link=btn(body,"",()=>openLocal(key,l.id),"item"+(l.id===recent?" recent":""));
    el(link,"span","num",String(flatList.indexOf(l)+1).padStart(2,"0"));
    const part=el(link,"div");el(part,"strong","",courseTitle(pkg,l));
    el(part,"small","",l.minutes+tr(" 分钟 · ")+l.exercises.length+tr(" 道练习")+(l.media.length?tr(" · 含媒体"):""));
    if(s.done.includes(l.id))link.append(icon("check"));else link.append(icon("arrow"));
   }
 }
 search.oninput=()=>stage(selected);
 pkg.stages.forEach((g,i)=>btn(stageBar,courseTitle(pkg,g),()=>{search.value="";stage(i);}));
 stage(Math.max(0,pkg.stages.findIndex(g=>g.lessons.some(l=>l.id===recent))));
 const active=stageBar.children[selected];
 stageBar.scrollTop=active.offsetTop-stageBar.clientHeight/3;
 stageBar.scrollLeft=active.offsetLeft-stageBar.clientWidth/3;
}
function reviewPage(){
 const root=frame("review",tr("错题复习"),reviewPage);
 heading(root,tr("错题复习"),tr("选择题答错后会出现在这里，重新答对后自动移出。"));
 let count=0;
 for(const [key,pkg] of libraryEntries(false)){
  const s=progress.get(key);
  for(const l of flat(pkg))if(Object.values(s.mistakes).includes(l.id)){
   count++;btn(root,courseTitle(pkg)+" · "+courseTitle(pkg,l),()=>openLocal(key,l.id,true),"item","review");
  }
 }
 if(!count)el(root,"p","box",tr("目前没有需要复习的错题。"));
}
const openLocal=(key,id,review)=>reader(key,courses.get(key),id,()=>showCourse(key),null,review);
async function reader(key,pkg,id,back,ctx,review,session={filters:{}}){
 const s=await state(key);
 if(ctx&&ctx.until<=Date.now())throw Error(tr("课程已到期"));
 const root=frame("reader",courseTitle(pkg),()=>reader(key,pkg,s.current,back,ctx,false,session));
 readerEvents=new AbortController();
 session.signal=readerEvents.signal;
 const go=n=>reader(key,pkg,n,back,ctx,false,{filters:session.filters});
 const counterpart=otherView(key);
 const swap=counterpart?async()=>{
   if(!await changeRole(counterpart))return;
   return reader(counterpart,courses.get(counterpart),s.current,()=>showCourse(counterpart),null,false,session);
 }:null;
 s.current=lessonPage(root,key,pkg,id||s.current,go,back,ctx,{review,teacher,swap,session});
 if(ctx)guard(ctx,()=>{stopSharing();roomPage();});
 await persist(key);
}
function roomPage(){
 const root=frame("rooms",tr("我的教室"),roomPage);
 heading(root,tr("我的教室"),teacher?tr("建室后可发布学生版教材并批改作业。"):tr("教室码在 24 小时内可用于加入，课程码以课程开放时间为准。"));
 const list=rooms.filter(r=>r.teacher===teacher);
 if(!list.length)el(root,"p","box",tr("当前设备还没有教室记录。"));
 for(const room of list)btn(root,room.title+" · "+room.name+(room.scope?tr(" · 单课"):""),()=>showRoom(room),"item","school");
}
async function showRoom(room,code="",prefer=false){
 const root=frame("rooms",tr("我的教室"),()=>showRoom(room));
 btn(root,tr("全部教室"),roomPage,"plain","back");
 const area=el(root,"div");
 try{
 await classroom(area,room,{room:showRoom,home:roomPage,open:(pkg,ctx)=>reader("room."+digest(room.server+"/"+room.code+"/"+ctx.item.hash+"/"+room.token),pkg,null,()=>showRoom(room),ctx)},code,prefer);
 }catch(e){el(area,"p","box",e.message);btn(area,tr("重试"),()=>showRoom(room));}
}
window.addEventListener("unhandledrejection",e=>error(e.reason));
try{setLocale(await read("locale","auto"));await restore();await restoreRooms();window.speechSynthesis?.getVoices();home();}catch(e){el(app,"p","box",tr("本地课程加载失败。")+e.message);}
