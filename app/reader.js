import {tr} from "./i18n.js";
import {fileOut,request,host} from "./platform.js";
import {btn,el,row,details,flat,notice,error,input} from "./ui.js";
import {mediaBox} from "./player.js";
import {isMedia,lessonBlocks} from "./atlas-course-format.js";
import {courseTitle,persist,progress} from "./library.js";
import {slides} from "./slides.js";
import {resourceIndex} from "./resources.js";
import {resourcePanel} from "./resource-panel.js";
import {directory,materials,paragraphs,teacherPanels} from "./lesson-panels.js";
import {submit} from "./classroom.js";

function speak(text,rate=1){
 if(!window.speechSynthesis)throw Error(tr("当前窗口没有语音服务"));
 const voice=speechSynthesis.getVoices().find(v=>v.localService&&v.lang.startsWith("en"));
 if(!voice)throw Error(tr("请安装本机英语语音"));
 speechSynthesis.cancel();
 const s=new SpeechSynthesisUtterance(text);s.lang=voice.lang;s.voice=voice;s.rate=rate;speechSynthesis.speak(s);
}
export function lessonPage(root,key,pkg,active,go,back,ctx,{review,teacher,swap,session}){
 const s=progress.get(key),all=flat(pkg),index=Math.max(0,all.findIndex(l=>l.id===active)),l=all[index];
 const stage=pkg.stages.find(x=>x.lessons.includes(l));
 const isStudent=pkg.edition==="student";
 const bar=root.parentElement.querySelector(".top");
 bar.prepend(btn(null,ctx?tr("返回教室"):tr("我的课程"),back,"plain","back"));
 const controls=bar.querySelector(".row");
 if(swap)btn(controls,teacher?tr("切换学生端"):tr("切换教师端"),swap,"","school");
 if(ctx){
  const b=btn(controls,ctx.sharing()?tr("停止共享"):tr("共享给局域网同学"),()=>{
   if(ctx.sharing())ctx.stop();else if(confirm(tr("同一课程的在线成员可经 WebRTC 从本机获取学生版课程包，会交换网络地址。是否开启？")))ctx.share();
   b.textContent=ctx.sharing()?tr("停止共享"):tr("共享给局域网同学");
  },"","link");
 }
 const done=btn(controls,s.done.includes(l.id)?tr("已完成"):tr("标记完成"),async()=>{
  s.done=s.done.includes(l.id)?s.done.filter(k=>k!==l.id):[...s.done,l.id];
  await persist(key);done.lastChild.textContent=s.done.includes(l.id)?tr("已完成"):tr("标记完成");
  draw();notice(tr("进度已保存"));
 },"","check");
 const grid=el(root,"div","lesson-grid");
 const draw=directory(grid,pkg,l,s,go,session);
 const content=el(grid,"div","lesson-content");
 const body=el(content,"article","lesson");
 const rail=el(content,"aside","lesson-tools");
 const header=row(body,"split lesson-heading");
 const identity=el(header,"div");
 el(identity,"small","eyebrow",courseTitle(pkg,stage)+tr("　/　第 ")+(index+1)+tr(" 课　·　约 ")+l.minutes+tr(" 分钟"));
 el(identity,"h1","",courseTitle(pkg,l));
 const commands=row(header,"lesson-commands");
 const tabs=el(body,"nav","lesson-tabs");
 const sections=[];
 function tab(label){
   const pane=el(body,"section","lesson-pane");
   const control=btn(tabs,label,()=>activate(pane));
   sections.push({pane,control});return pane;
 }
 function activate(current){
   session.tab=sections.findIndex(x=>x.pane===current);
   for(const {pane,control} of sections){
     pane.hidden=pane!==current;control.setAttribute("aria-pressed",String(!pane.hidden));
     if(pane.hidden)for(const node of pane.querySelectorAll("video,audio"))node.pause();
   }
   window.speechSynthesis?.cancel();
   body.scrollTop=content.scrollTop=0;
   if(tabs.getBoundingClientRect().top<0)tabs.scrollIntoView();
 }
 const numbered=l.sections.filter(b=>/^\d+\s*·/.test(b.title));
 const blocks=l.blockOrder?lessonBlocks(l):l.sections;
 const pages=numbered.length&&!l.blockOrder?numbered:blocks;
 const deck=tab(tr("逐页课件"));
 const reading=tab(tr("连续阅读"));
 const homework=l.sections.find(b=>/^作业与评分/.test(b.title));
 const practice=l.exercises.length||homework?tab(tr("练习与作业")):null;
 const resource=l.sources.length||l.files.length||pkg.practiceArchive?tab(tr("资料与工具")):null;
 if(teacher)teacherPanels(tab,l);
 const notes=el(null,"section","note");
 btn(tabs,tr("笔记 ↓"),()=>{notes.scrollIntoView({block:"nearest"});memo.focus();},"plain");
 const focus=()=>activate(deck);
 slides({root,main:deck,rail,controls:commands,pages,title:courseTitle(pkg,l),teacher,session,activate:focus});
 const intro=details(deck,tr("学习目标与准备"),"intro");
 const goals=el(intro,"ul");
 for(const goal of l.objectives)el(goals,"li","",goal);
 if(numbered.length)for(const block of l.sections){
   if(!pages.includes(block)&&block!==homework){el(intro,"h3","",block.title);paragraphs(intro,block.body);}
 }
 for(const id of l.prerequisites)btn(intro,tr("先修 · ")+courseTitle(pkg,all.find(v=>v.id===id)),()=>go(id),"plain");
 if(!l.blockOrder&&l.media.length){
   const media=el(null,"div","lesson-media");
   for(const m of l.media)mediaBox(media,m);
   tabs.after(media);
 }
 const goalList=el(reading,"ul","goals");
 for(const goal of l.objectives)el(goalList,"li","",goal);
 for(const block of blocks){
   if(isMedia(block)){mediaBox(reading,block);continue;}
   const line=row(reading,"section-label");
   el(line,"h3","",block.title);
   if(["dialogue","reading"].includes(block.type)){
     for(const [label,rate] of [[tr("慢速"),.72],[tr("朗读"),1]])btn(line,label,()=>speak(block.body,rate),"plain");
     btn(line,tr("停止"),()=>window.speechSynthesis?.cancel(),"plain");
   }
   el(reading,["code","diagram"].includes(block.type)?"pre":"p","prose "+block.type,block.body);
   if(teacher&&block.speakerNotes)el(details(reading,tr("本页讲师讲稿")),"p","prose",block.speakerNotes);
 }
 for(const v of l.vocabulary)el(reading,"p","vocab",v.term+"  "+v.ipa+"  "+v.meaning+"　"+v.formation);
 if(pkg.practiceArchive)resourcePanel(resource,pkg,l);
 if(resource)materials(resource,l,pkg);
 if(homework){
   const line=row(practice,"split");
   el(line,"h3","",homework.title);
   btn(line,tr("下载作业单"),async()=>{
     const original="assignments/"+l.id+".md";
     const archive=pkg.practiceArchive?await resourceIndex(pkg):null;
     const data=archive?.paths.includes(original)?await archive.read(original)
       :["# "+l.title,homework.body,...l.exercises.map((q,i)=>"## "+(i+1)+". "+q.prompt+(q.options?"\n"+q.options.join("\n"):""))].join("\n\n");
     return fileOut(l.id+".md",data);
   },"","down");
   paragraphs(practice,homework.body);
 }
 const answers=s.attempts[l.id]??={};
 if(l.exercises.length){
   const heading=row(practice,"split practice-heading");
   el(heading,"h2","",tr("课后练习 · ")+l.exercises.length);
   const counter=el(heading,"small");
   function updateCount(){
     counter.textContent=tr("已作答 ")+l.exercises.filter((q,i)=>String(answers[i]??"").trim()).length+" / "+l.exercises.length;
   }
   updateCount();
   if(isStudent)el(practice,"p","muted",ctx?tr("学生版由教师批改，答案只在提交后发送。"):tr("练习保存在本机，进入教室后可向教师提交作业。"));
   l.exercises.forEach((q,i)=>{
     const block=el(practice,"div","question");
     const [first,...more]=q.prompt.split(/\r?\n\s*\r?\n/);
     el(block,"strong","prose",(i+1)+". "+first);
     paragraphs(block,more.join("\n\n"));
   const aid=l.id+":"+i;
   if(q.options){
    const opts=row(block);
    const response=el(block,"div");
    const mark=async j=>{
     answers[i]=j;updateCount();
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
    draft.oninput=()=>{answers[i]=draft.value;updateCount();};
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
 rail.append(notes);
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
 // Free-form courses keep the reading, practice and media in one continuous view.
 if(!numbered.length){
   if(resource)reading.append(resource);
   if(practice)reading.append(practice);
   for(const item of sections.filter(x=>x.pane===resource||x.pane===practice)){
     sections.splice(sections.indexOf(item),1);
     item.control.onclick=()=>{activate(reading);item.pane.scrollIntoView();};
   }
 }
 activate(sections[session.tab]?.pane||(numbered.length?deck:reading));
 if(review&&practice){
   if(numbered.length)activate(practice);
   requestAnimationFrame(()=>practice.scrollIntoView());
 }
 return l.id;
}
