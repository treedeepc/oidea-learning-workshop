import {tr} from "./i18n.js";
import {fileOut,request,host} from "./platform.js";
import {btn,el,row,details,flat,notice,error,input,meter} from "./ui.js";
import {mediaBox} from "./player.js";
import {courseTitle,persist,progress} from "./library.js";
import {submit} from "./classroom.js";

function speak(text,rate=1){
 if(!window.speechSynthesis)throw Error(tr("当前窗口没有语音服务"));
 const voice=speechSynthesis.getVoices().find(v=>v.localService&&v.lang.startsWith("en"));
 if(!voice)throw Error(tr("请安装本机英语语音"));
 speechSynthesis.cancel();
 const s=new SpeechSynthesisUtterance(text);s.lang=voice.lang;s.voice=voice;s.rate=rate;speechSynthesis.speak(s);
}
export function lessonPage(root,key,pkg,active,go,back,ctx,review=false){
 const s=progress.get(key),all=flat(pkg),index=Math.max(0,all.findIndex(l=>l.id===active)),l=all[index];
 const stage=pkg.stages.find(x=>x.lessons.includes(l));
 const isStudent=pkg.edition==="student";
 const nav=row(root,"split");
 btn(nav,ctx?tr("返回教室"):tr("我的课程"),back,"plain","back");
 const controls=row(nav);
 if(ctx){
  const b=btn(controls,ctx.sharing()?tr("停止共享"):tr("共享给局域网同学"),()=>{
   if(ctx.sharing())ctx.stop();else if(confirm(tr("同一课程的在线成员可经 WebRTC 从本机获取学生版课程包，会交换网络地址。是否开启？")))ctx.share();
   b.textContent=ctx.sharing()?tr("停止共享"):tr("共享给局域网同学");
  },"","link");
 }
 const done=btn(controls,s.done.includes(l.id)?tr("已完成"):tr("标记完成"),async()=>{
  s.done=s.done.includes(l.id)?s.done.filter(k=>k!==l.id):[...s.done,l.id];
  await persist(key);done.textContent=s.done.includes(l.id)?tr("已完成"):tr("标记完成");
  draw();notice(tr("进度已保存"));
 },"","check");
 const grid=el(root,"div","lesson-grid");
 const menu=details(grid,tr("课程目录"),"box lesson-nav");
 menu.open=innerWidth>855;
 const list=el(menu,"div");
 function draw(){
   list.replaceChildren();el(list,"h3","",courseTitle(pkg));meter(list,s.done.filter(id=>all.some(x=>x.id===id)).length,all.length);
   let n=0;
   for(const group of pkg.stages){
    const container=details(list,courseTitle(pkg,group));container.open=group===stage;
    for(const item of group.lessons){
     const b=btn(container,String(++n).padStart(2,"0")+"　"+courseTitle(pkg,item),()=>go(item.id),"lesson-link"+(item===l?" active":""));
     if(s.done.includes(item.id))b.append(document.createTextNode(" ✓"));
     if(item===l)b.setAttribute("aria-current","step");
    }
   }
 }
 draw();
 const body=el(grid,"article","box lesson");
 el(body,"small","eyebrow",courseTitle(pkg,stage)+tr("　/　第 ")+(index+1)+tr(" 课　·　约 ")+l.minutes+tr(" 分钟"));
 el(body,"h1","",courseTitle(pkg,l));
 el(body,"div","goals",l.objectives.join("　·　"));
 const jumps=row(body,"jumps");
 if(l.prerequisites.length)for(const id of l.prerequisites)btn(jumps,tr("先修 · ")+courseTitle(pkg,all.find(v=>v.id===id)),()=>go(id),"plain");
 const anchor=btn(jumps,tr("课后练习 ↓"),()=>practice.scrollIntoView(),"plain");
 if(!l.exercises.length)anchor.hidden=true;
 btn(jumps,tr("笔记 ↓"),()=>notes.scrollIntoView(),"plain");
 for(const m of l.media)mediaBox(body,m);
 for(const block of l.sections){
   const line=row(body,"section-label");
   el(line,"h3","",block.title);
   if(["dialogue","reading"].includes(block.type)){
    for(const [label,rate] of [[tr("慢速"),.72],[tr("朗读"),1]])btn(line,label,()=>speak(block.body,rate),"plain");
    btn(line,tr("停止"),()=>window.speechSynthesis?.cancel(),"plain");
   }
   el(body,["code","diagram"].includes(block.type)?"pre":"p","prose "+block.type,block.body);
 }
 for(const v of l.vocabulary)el(body,"p","vocab",v.term+"  "+v.ipa+"  "+v.meaning+"　"+v.formation);
 if(l.files.length){
  const box=details(body,tr("项目文件 · ")+l.files.length+tr(" 份"));
  el(box,"p","muted",tr("按相对路径保存，工作台不会运行课程中的代码。"));
  for(const f of l.files){
    const line=row(box,"split");el(line,"strong","",f.path);btn(line,tr("另存文件"),()=>fileOut(f.path.split("/").pop(),f.content),"","down");
    el(box,"pre","code",f.content);
  }
 }
 for(const source of l.sources)btn(body,source.title+" ↗",()=>{
  if(host)return request("url",{url:source.url});
  window.open(source.url,"_blank","noopener,noreferrer");
 },"plain");
 const practice=el(body,"section","practice");
 const answers=s.attempts[l.id]??={};
 if(l.exercises.length){
  el(practice,"h2","",tr("课后练习 · ")+l.exercises.length);
  if(isStudent)el(practice,"p","muted",tr("学生版由教师批改，答案只在提交后发送。"));
  l.exercises.forEach((q,i)=>{
   const block=el(practice,"div","question");
   el(block,"strong","",(i+1)+". "+q.prompt);
   const aid=l.id+":"+i;
   if(q.options){
    const opts=row(block);
    const response=el(block,"div");
    const mark=async j=>{
     answers[i]=j;
     for(const [n,b] of [...opts.children].entries())b.setAttribute("aria-pressed",String(n===j));
     if(!isStudent){
      const correct=q.answer===j;
      response.className=correct?"feedback":"incorrect";response.textContent=(correct?tr("答对了。"):tr("再试试。"))+q.explanation;
      if(correct)delete s.mistakes[aid];else s.mistakes[aid]=l.id;
     }
     await persist(key);
    };
    q.options.forEach((t,j)=>btn(opts,t,()=>mark(j)).setAttribute("aria-pressed",String(answers[i]===j)));
   }else{
    const draft=input(block,tr("作答"),tr("写下答案，留在本机"),answers[i]||"","textarea");draft.maxLength=4000;
    draft.oninput=()=>{answers[i]=draft.value;};
    draft.onchange=()=>persist(key).catch(error);
    if(!isStudent){
      const explanation=details(block,tr("参考答案与解析"));
      el(explanation,q.type==="code"?"pre":"p","prose",q.answer);el(explanation,"p","muted",q.explanation);
    }
   }
  });
  if(ctx&&!ctx.room.teacher)btn(practice,tr("提交本课作业"),async()=>{await persist(key);await submit(ctx,l,answers);},"primary","up");
  else btn(practice,tr("保存练习"),async()=>{await persist(key);notice(tr("已保存到本机"));},"primary");
 }
 const notes=el(body,"section","note");
 el(notes,"h2","",tr("学习笔记"));
 const memo=input(notes,tr("个人记录"),tr("记录自己的理解或疑问"),s.notes[l.id]||"","textarea");
 memo.onchange=()=>{s.notes[l.id]=memo.value;persist(key).catch(error);};
 btn(notes,tr("保存笔记"),async()=>{s.notes[l.id]=memo.value;await persist(key);notice(tr("已保存笔记"));});
 const extra=details(notes,tr("AI 联网补充"));
 const topic=input(extra,tr("只发送以下公开主题，不发送作业、笔记或音视频"), "",pkg.subject+" "+l.title);
 el(extra,"p","muted",tr("使用已配置的模型服务，可能计费。请核对来源。")+(host?"":tr("请在 OpenIDEA 插件中使用。")));
 const result=el(extra,"p","prose",s.research?.[l.id]||"");
 btn(extra,tr("检索并保存"),async()=>{
   const a=await request("research",{topic:topic.value});
   result.textContent=(a.searched?tr("已调用网页搜索"):tr("未确认联网，请核对资料"))+"\n"+a.content;
   (s.research??={})[l.id]=result.textContent;await persist(key);
 },"primary").disabled=!host;
 const next=row(body,"foot split");
 if(index)btn(next,tr("上一课"),()=>go(all[index-1].id),"","back");
 if(index+1<all.length)btn(next,tr("下一课"),()=>go(all[index+1].id),"primary","arrow");
 else btn(next,tr("返回"),back,"primary");
 if(review)requestAnimationFrame(()=>practice.scrollIntoView());
 return l.id;
}
