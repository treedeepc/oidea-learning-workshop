import {tr} from "./i18n.js";
import {digest,Peers,download,chunks} from "./peers.js";
import {host,remote,origin,apiFor,read,save,storePackage,cached} from "./platform.js";
import {parseCourse,serializeCourse} from "./atlas-course-format.js";
import {btn,el,input,row,dlg,notice,flat,date,localTime,select,error} from "./ui.js";
import {courseTitle,libraryEntries,teachingCopy,otherView,sources,authorizeTeacher} from "./library.js";
export let rooms=[];
let peers,sharing,live,interval;
export function stopSharing(){peers?.stop();peers=null;sharing=null;clearInterval(interval);}
window.addEventListener("pagehide",stopSharing);
let defaultServer="";
export async function restoreRooms(){
 rooms=await read("rooms",[]);
 defaultServer=await read("teacherServer","");
}
function serverFor(owner){
 const sameOrigin=!host&&location.protocol.startsWith("http")?location.origin:"";
 return (owner&&defaultServer)||rooms.find(r=>r.teacher===owner)?.server||sameOrigin;
}
export function teacherSettings(body){
 el(body,"h3","",tr("教室服务器"));
 const field=input(body,tr("默认中转服务地址"),"https://study.example.org",serverFor(true));
 el(body,"p","muted",tr("用于新建教室。更改地址不会转移已发布的课程或教室。留空可恢复默认。"));
 btn(body,tr("保存服务器设置"),async()=>{
   const server=field.value.trim()?origin(field.value.trim()):"";
   if(!host&&server&&server!==location.origin)throw Error(tr("浏览器请直接打开目标服务地址，跨服务器配置请使用插件"));
   await save("teacherServer",server);defaultServer=server;field.value=server;
   notice(tr("教室服务器设置已保存"));
 },"primary");
}
export function roomDialog(owner,done,invite=""){
 const {d,body}=dlg(owner?tr("创建教室"):tr("加入教室或课程"));
 const server=input(body,tr("中转服务地址"),"https://study.example.org",serverFor(owner));
 const name=input(body,tr("显示名称"),tr("老师或学生昵称"),rooms.find(r=>r.teacher===owner)?.name||"");
 const field=input(body,owner?tr("教室名称"):tr("教室码 / 课程码"),owner?tr("例：周五编程班"):tr("输入 J 开头的教室码或 K 开头的课程码"),invite);
 const prefer=el(null,"input");prefer.type="checkbox";
 if(!owner){
   const label=el(body,"label","line",tr("优先从局域网同学获取 · 直连会交换网络地址"));
   label.prepend(prefer);
 }
 const key=owner?input(body,tr("教师建室密钥"),tr("由服务管理员提供"),"","password"):null;
 el(body,"p","muted",owner?tr("建室密钥仅用于本次请求。教室码有效期为签发后 24 小时。"):tr("教室码加入整个教室。课程码仅开放指定课程，在课程有效期内可重复使用。"));
 btn(body,owner?tr("创建教室"):tr("进入"),async()=>{
   if(!field.value.trim()||!name.value.trim())throw Error(tr("请输入显示名称和")+(owner?tr("教室名"):tr("邀请码")));
   const url=origin(server.value),code=field.value.trim().toUpperCase();
   const nickname=name.value.trim();
   let room;
   if(!owner){
     if(!/^[JK][A-F0-9]+$/.test(code))throw Error(tr("请输入教室码或课程码"));
     const known=rooms.filter(r=>!r.teacher&&r.server===url&&r.name===nickname);
     room=known.find(r=>r.invite===code);
     if(!room&&code.startsWith("J")){
       // The same student on this device can renew a room without losing work.
       for(const prior of known.filter(r=>!r.scope)){
         try{await apiFor({...prior,invite:code})("list");}catch{continue;}
         prior.invite=code;room=prior;
         await save("rooms",rooms);break;
       }
     }
   }
   if(!room){
     const data=await remote(url,owner?"create":"join",{name:name.value.trim(),...(owner?{title:field.value.trim(),key:key.value}:{code})});
     room={...data,server:url,invite:owner?"":code};
     rooms=[room,...rooms];await save("rooms",rooms);
   }
   d.close();await done(room,code,prefer.checked);
 }, "primary",owner?"school":"arrow");
}
function share(room,item,text){
 stopSharing();
 const api=apiFor(room);
 const pipe=(op,body)=>api(op,{...body,hash:item.hash});
 peers=new Peers(pipe,new Map([[item.hash,text]]),notice);sharing={room,item};
 interval=setInterval(async()=>{
  const old=peers;
  try{await api("access",{hash:item.hash});}catch{if(old===peers)stopSharing();}
 },15000);
}
async function getBook(room,item,p2p){
 const api=apiFor(room),h=item.hash;
 if((await api("access",{hash:h}))?.allowed!==true)throw Error(tr("课程授权无效"));
 let source=tr("本机缓存"), text=await cached(h), receiver;
 if(!text){
  if(p2p){
   try{
     receiver=new Peers((op,body)=>api(op,{...body,hash:h}),new Map(),notice);
     await new Promise(r=>setTimeout(r,850));
   }catch{notice(tr("直连不可用，改用服务器"));}
  }
  try{
   const result=await download(item,api,receiver,notice);
   source=result.via;text=result.text;await storePackage(text);
  }finally{receiver?.stop();}
 }
 let pkg=parseCourse(text);
 if(pkg.edition!=="student")throw Error(tr("教室仅支持学生版"));
 // Restore private notes only on the instructor's own machine and only for this exact publication.
 if(room.teacher){
   const master=libraryEntries(true,"all").find(([key,p])=>p.id===pkg.id&&sources.get(otherView(key))===h);
   if(master&&await authorizeTeacher(master[0]))pkg=libraryEntries(true,"all").find(([k])=>k===master[0])[1];
 }
 const access=await api("access",{hash:h});
 if(access?.allowed!==true)throw Error(tr("访问授权失效"));
 return {pkg,text,source,until:Date.now()+1000*(item.ends-access.now)};
}
function publish(room,reload){
 const {d,body}=dlg(tr("发布课程"));
 if(!libraryEntries(true).length){
   el(body,"p","muted",tr("暂无可发布的课程。请先导入课程或恢复已归档的课程。"));
   return;
 }
 const pick=select(body,tr("课程"),libraryEntries(true).map(([k,p])=>[k,courseTitle(p)]));
 const now=new Date();
 const start=input(body,tr("开始时间（本地）"),"",localTime(now),"datetime-local");
 const end=input(body,tr("结束时间（本地）"),"",localTime(new Date(now.getTime()+30*86400000)),"datetime-local");
 el(body,"p","muted",tr("将课程正文、题面、项目文件与内嵌媒体上传到当前教室。练习答案、解析、学习记录和密钥不上传。再次发布相同内容会更新开放时间。"));
 btn(body,tr("发布学生版"),async()=>{
   if(!room.teacher)throw Error(tr("只有教师可发布课程"));
   if(!await authorizeTeacher(pick.value))return;
   const pkg=teachingCopy(pick.value),api=apiFor(room);
   const starts=start.valueAsNumber?Date.parse(start.value)/1000:NaN,ends=Date.parse(end.value)/1000;
   if(!Number.isFinite(starts)||!Number.isFinite(ends)||starts>=ends)throw Error(tr("请检查起止时间"));
   if(flat(pkg).some(l=>l.media.some(m=>!m.base64)))throw Error(tr("请先通过课程目录导入缺失的音视频"));
   const text=serializeCourse(pkg), hash=digest(text),exists=(await api("probe",{hash})).known;
   if(!exists){
    const data=chunks(text);
    for(const [part,chunk] of data.entries()){
     notice(tr("上传课程 ")+(part+1)+" / "+data.length);
     await api("upload",{hash,part,data:chunk});
    }
   }
   await api("publish",{hash,starts,ends});
   d.close();notice(exists?tr("服务器已复用课程，无需重复上传"):tr("课程已发布"));await reload();
 },"primary","up");
}
export function stopLesson(){if(live){clearInterval(live);live=null;}}
export function guard(ctx,exit){
 stopLesson();
 if(!ctx)return;
 const timer=live=setInterval(async()=>{
   try{
    if(Date.now()>=ctx.until)throw Error(tr("已到课程结束时间"));
    await apiFor(ctx.room)("access",{hash:ctx.item.hash});
   }catch(e){
     if(timer!==live)return;
     stopLesson();exit();notice(tr("授权检查未通过，课程已关闭。")+e.message);
   }
 },Math.min(30000,Math.max(500,ctx.until-Date.now())));
}
export async function submit(ctx,lesson,answers){
 const body=JSON.stringify({course:ctx.item.title,lesson:lesson.title,answers:lesson.exercises.map((e,i)=>({question:e.prompt,response:e.type==="choice"?e.options[answers[i]]:answers[i]}))});
 if(!Object.values(answers).some(v=>String(v).trim()))throw Error(tr("请先完成练习"));
 if(new Blob([body]).size>24000)throw Error(tr("作业超过 24 KB，请精简"));
 await apiFor(ctx.room)("submit",{hash:ctx.item.hash,body});notice(tr("作业已提交，可在教室中查看反馈"));
}
export async function classroom(root,room,callbacks,code="",prefer=false){
 const api=apiFor(room),reload=()=>callbacks.room(room);
 const data=await api("list");
 if(!root.isConnected)return;
 const box=el(root,"section","box");
 const bar=row(box,"split");
 el(bar,"h2","",room.title);btn(bar,tr("刷新"),reload,"","review");
 el(box,"p","muted",room.name+" · "+(room.teacher?tr("教师"):room.scope?tr("单课访问"):tr("学生"))+" · "+room.server);
 if(room.teacher){
   const line=row(box);
   el(line,"strong","code",tr("教室码 ")+data.invite);el(line,"small","",date(data.expires)+tr(" 到期"));
   btn(line,tr("换码"),async()=>{if(confirm(tr("旧教室码将立即失效。用教室码进入的学生需输入新码，已有作业保留。"))){await api("rotate");await reload();}},"plain");
   btn(line,tr("发布课程"),()=>publish(room,reload),"primary","up");
 }
 const opt=el(box,"label","line",tr("优先从局域网同学获取 · 仅同课程，直连会交换网络地址"));
 const p2p=el(null,"input");p2p.type="checkbox";p2p.checked=prefer;opt.prepend(p2p);
 if(sharing&&sharing.room===room)btn(box,tr("停止局域网共享 · ")+sharing.item.title,()=>{stopSharing();reload();},"plain");
 el(root,"h2","subhead",tr("教室课程"));
 if(!data.courses.length)el(root,"p","muted",tr("暂无开放的课程。"));
 for(const item of data.courses){
   const panel=el(root,"section","box");
   const header=row(panel,"split");el(header,"h3","",item.title);
   const open=async()=>{
    const {pkg,text,source,until}=await getBook(room,item,p2p.checked);
    if(!root.isConnected)return;
    notice(tr("已通过")+source+tr("获取 · 校验通过"));
    await callbacks.open(pkg,{room,item,until,share:()=>{share(room,item,text);notice(tr("已共享本课程，保持当前窗口在线"));},stop:stopSharing,sharing:()=>sharing?.room===room&&sharing?.item.hash===item.hash});
   };
   const active=data.now>=item.starts&&data.now<item.ends;
   if(active)btn(header,tr("进入课程"),open,"primary","arrow");
   else el(header,"small","",item.starts>data.now?tr("未开始"):tr("已到期"));
   el(panel,"p","muted",date(item.starts)+tr(" 至 ")+date(item.ends)+" · "+(item.bytes/1048576).toFixed(2)+" MiB");
   if(room.teacher){
    const actions=row(panel,"split");
    el(actions,"strong","code",tr("课程码 ")+item.invite);
    btn(actions,tr("下架"),async()=>{if(confirm(tr("停止该教室中这门课的访问？"))){await api("withdraw",{hash:item.hash});stopSharing();await reload();}},"plain");
   }
   if(code.startsWith("K")&&room.scope===code&&active){await open();return;}
 }
 el(root,"h2","subhead",room.teacher?tr("作业批改"):tr("我的作业与反馈"));
 if(!data.work.length)el(root,"p","muted",tr("暂未收到作业。"));
 for(const w of data.work){
  const item=el(root,"details","box");let task;
  try{task=JSON.parse(w.body);}catch{}
  el(item,"summary","",w.name+" · "+(task?.lesson||tr("作业"))+" · "+(w.feedback?tr("已批改"):tr("待批改")));
  if(Array.isArray(task?.answers)){
   el(item,"p","",task.course);
   for(const a of task.answers){el(item,"strong","",a?.question);el(item,"p","prose",a?.response??tr("未作答"));}
  }else el(item,"p","prose",w.body);
  if(room.teacher){
   const f=input(item,tr("反馈与评分"),tr("填写具体反馈"),w.feedback,"textarea");
   btn(item,tr("发回反馈"),async()=>{await api("grade",{id:w.id,feedback:f.value});await reload();},"primary");
  }else if(w.feedback)el(item,"p","feedback",w.feedback);
 }
 if(room.teacher)btn(root,tr("关闭教室"),async()=>{if(confirm(tr("关闭后教室和课程码均不可用。确认关闭？"))){await api("close");stopSharing();rooms=rooms.filter(r=>r!==room);await save("rooms",rooms);callbacks.home();}},"plain");
}
