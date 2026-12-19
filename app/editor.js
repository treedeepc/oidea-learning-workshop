import {lessonActions} from "./project-assets.js";
import {iconPicker} from "./course-icons.js";
import {blockEditor} from "./block-editor.js";
import {tr} from "./i18n.js";
import {btn,el,input,row,details,select,flat,uid,notice} from "./ui.js";
import {addCourse,builtins,seed,credentialFor} from "./library.js";
import {exportZip,projectDraft} from "./archives.js";
import {fileOut} from "./platform.js";
import {readMedia} from "./atlas-course-format.js";

function textField(parent,label,object,key,type="text"){
 const field=input(parent,label,"",object[key],type);
 field.oninput=()=>object[key]=field.value;
 return field;
}
function choiceField(parent,label,choices,value,update){
 const field=select(el(parent,"label","field",label),label,choices,value);
 field.onchange=()=>update(field.value);
 return field;
}

export function editorPage(root,source,{back,done,documentMode:doc}){
 const course=structuredClone(source);
 const copy=!doc&&(builtins.includes(source)||source.edition==="student");
 if(copy){course.id="copy."+uid();course.title+=tr(" · 副本");}
 let stage=course.stages[0],lesson=stage.lessons[0],tab="sections",dirty=false,reading=0;
 const head=el(root,"header","editor-head");
 const bar=row(head,"editor-toolbar split"),identity=row(bar,"editor-identity");
 if(!doc)btn(identity,tr("返回"),()=>{
   if(!dirty)return back();
   warning.hidden=false;stay.focus();
 },"plain","back");
 el(identity,"h1","",tr("编辑课程")).tabIndex=-1;
 const status=el(identity,"small","",doc?doc.message:copy?tr("编辑副本"):"");
 status.setAttribute("role","status");
 function changed(){
   if(doc){doc.change(course,status,lesson);return;}
   dirty=true;status.textContent=tr("未保存");warning.hidden=true;
 }
 const actions=row(bar,"editor-actions");
 if(doc&&!doc.readOnly)lessonActions(actions);
 const draft=btn(actions,tr("导出草稿"),async()=>{
   const credential=credentialFor(source);
   const data=credential?await exportZip(course,"",credential):doc?.split?await projectDraft(course):JSON.stringify(course,null,2);
   if(await fileOut(credential||doc?.split?"draft.zip":"draft.oicourse",data))notice(tr("草稿已导出"));
 },"","down");
 const save=doc?btn(actions,tr("校验清单"),()=>doc.check(course),"","check")
  :btn(actions,tr("保存并预览"),async()=>{
    warning.hidden=true;content.inert=true;identity.inert=true;draft.disabled=true;
    try{
      const key=await addCourse(course,true,source);
      if(key){done(key);notice(tr("课程已保存"));}
    }finally{content.inert=false;identity.inert=false;draft.disabled=false;}
   },"primary","check");
 if(doc){
   const publish=btn(actions,tr("加密导出课件"),()=>doc.exportCourse(course),"primary","down");
   doc.onExport(()=>publish.click());
 }
 let warning,stay;
 if(!doc){
   warning=row(head,"editor-warning split");warning.hidden=true;
   el(warning,"span","",tr("修改尚未保存，离开会丢失本次修改。"));
   const choices=row(warning);
   stay=btn(choices,tr("继续编辑"),()=>{warning.hidden=true;identity.querySelector("button").focus();});
   btn(choices,tr("放弃修改"),back,"remove");
 }
 const content=el(root,"div","editor-body");
 if(doc?.readOnly)content.classList.add("read-only");
 content.addEventListener("input",e=>{if(!e.target.closest(".asset-slot")&&e.target.matches("textarea,input:not([type=file])"))changed();});
 content.addEventListener("change",e=>{if(!e.target.closest(".asset-slot")&&e.target.tagName==="SELECT")changed();});
 const outline=details(content,tr("课程目录"),"editor-outline");
 outline.open=window.matchMedia("(min-width: 840px)").matches;
 const totals=el(outline.querySelector("summary"),"small");
 const tree=el(outline,"div","editor-tree");
 btn(outline,tr("添加阶段"),()=>{
   const next=seed().stages[0];next.id=uid();next.title=tr("阶段 ")+(course.stages.length+1);
   next.lessons[0].id=uid();course.stages.push(next);changed();
   choose(next,next.lessons[0]);stageName.select();
 },"add-stage","add");
 const pane=el(content,"div","editor-pane");
 const info=details(pane,tr("课程信息"),"editor-panel editor-info");info.open=!doc;
 const caption=el(info.querySelector("summary"),"span","muted",course.title);
 const basics=el(info,"div","editor-fields course-fields");
 textField(basics,tr("课程名称"),course,"title").addEventListener("input",()=>caption.textContent=course.title);
 textField(basics,tr("学科"),course,"subject");
 iconPicker(basics,course,changed);
 textField(basics,tr("课程简介"),course,"description","textarea");
 if(doc){
   const ids=el(info,"div","editor-fields course-fields course-ids");
   textField(ids,tr("课程 ID"),course,"id");
   textField(ids,tr("课程版本"),course,"version");
   const refs=details(info,tr("公开资料")+" · "+(course.resourceFiles?.length||0),"editor-resources");
   el(refs,"p","muted",tr("仅列出允许学生下载的文件。项目导入或导出时会按清单重新读取，保留目录结构。"));
   const published=input(refs,tr("资料路径（每行一项）"),"resources/assignments/TO01.md",(course.resourceFiles||[]).join("\n"),"textarea");
   published.oninput=()=>{
     const paths=published.value.split("\n").map(v=>v.trim().replaceAll("\\","/")).filter(Boolean);
     if(paths.length)course.resourceFiles=paths;else delete course.resourceFiles;
     delete course.practiceArchive;
     delete course.practicePath;
     refs.querySelector("summary").textContent=tr("公开资料")+" · "+paths.length;
   };
 }
 const form=el(pane,"section","editor-panel lesson-form");
 let stageName,lessonName,stageLabel,lessonLabel;
 function choose(s,l){
   stage=s;lesson=l;tab="sections";
   if(!window.matchMedia("(min-width: 840px)").matches)outline.open=false;
   info.open=false;
   renderOutline();renderLesson();
   pane.scrollTop=content.scrollTop=0;
   const selected=tree.querySelector("[aria-current]");
   if(outline.open)selected.scrollIntoView({block:"nearest"});
 }
 function renderOutline(){
   const existing=new Set([...tree.children].filter(d=>d.open).map(d=>d.dataset.stage));
   tree.replaceChildren();
   totals.textContent=course.stages.length+tr(" 阶段 · ")+flat(course).length+tr(" 课");
   let n=0;
   for(const s of course.stages){
     const group=details(tree,"","editor-group");group.dataset.stage=s.id;
     group.open=s===stage||existing.has(s.id);
     const label=el(group.querySelector("summary"),"span","",s.title||tr("阶段"));
     if(s===stage)stageLabel=label;
     for(const l of s.lessons){
       const link=btn(group,"",()=>{choose(s,l);lessonName.focus({preventScroll:true});},"editor-link");
       el(link,"span","num",String(++n).padStart(2,"0"));
       const title=el(link,"span","",l.title||tr("课时"));
       if(l===lesson){link.setAttribute("aria-current","page");lessonLabel=title;}
     }
     btn(group,tr("添加课时"),()=>{
       const next=seed().stages[0].lessons[0];next.id=uid();
       next.title=tr("第 ")+(s.lessons.length+1)+tr(" 课");
       s.lessons.push(next);changed();choose(s,next);lessonName.select();
     },"plain","add");
   }
 }
 function renderLesson(){
   form.replaceChildren();
   const meta=el(form,"div","editor-fields lesson-fields");
   stageName=textField(meta,tr("阶段名"),stage,"title");
   stageName.addEventListener("input",()=>stageLabel.textContent=stage.title||tr("阶段"));
   lessonName=textField(meta,tr("课时名"),lesson,"title");
   lessonName.addEventListener("input",()=>lessonLabel.textContent=lesson.title||tr("课时"));
   const duration=input(meta,tr("时长（分钟）"),"",lesson.minutes,"number");duration.min=1;duration.max=600;
   duration.oninput=()=>lesson.minutes=Number(duration.value);
   const objectives=doc?details(form,tr("学习目标"),"lesson-objectives"):meta;
   const goals=input(objectives,tr("学习目标（每行一项）"),"",lesson.objectives.join("\n"),"textarea");
   goals.oninput=()=>lesson.objectives=goals.value.split("\n").filter(Boolean);
   const tabs=row(form,"editor-tabs"),panels=el(form,"div","editor-items");
   const buttons=new Map();
   for(const [key,title] of [["sections",tr("内容块")],["media",tr("媒体库")],["exercises",tr("练习与作业")]]){
     const b=btn(tabs,title,()=>{tab=key;renderItems();},"plain");
     buttons.set(key,[b,el(b,"span")]);
   }
   function renderItems(focus){
     for(const [key,[b,count]] of buttons){
       b.setAttribute("aria-pressed",String(tab===key));
       count.textContent=(lesson[key]?.length||0)+(key==="sections"?lesson.media?.length||0:0);
     }
     panels.replaceChildren();
     if(tab!=="exercises"){
       const readFile=async file=>{
         reading++;save.disabled=draft.disabled=content.inert=true;
         try{return await readMedia(file);}
         finally{if(!--reading)save.disabled=draft.disabled=content.inert=false;}
       };
       blockEditor({panels,lesson,course,doc,mediaOnly:tab==="media",changed,renderItems,readFile,textField,choiceField,focus});
       return;
     }
     const tools=row(panels,"editor-tools");
     const list=el(panels,"div","editor-list");
     const entries=lesson[tab]||[];
     function add(item){
       lesson[tab]=entries;entries.push(item);changed();renderItems();
       const next=panels.querySelector(".editor-list").lastElementChild;
       next.scrollIntoView({block:"nearest"});next.querySelector("input,textarea")?.focus({preventScroll:true});
     }
     function remove(parent,label,index){
       btn(parent,label,()=>{entries.splice(index,1);changed();renderItems();},"plain remove");
     }
     for(const type of ["choice","practice"]){
       btn(tools,type==="choice"?tr("添加选择题"):tr("添加实践题"),()=>add(type==="choice"
         ?{type,prompt:"",options:["",""],answer:0,explanation:""}:{type,prompt:"",answer:"",explanation:""}),"","add");
     }
     if(!entries.length)el(list,"p","muted",tr("本课还没有练习。"));
     entries.forEach((e,i)=>{
       const item=el(list,"div","editor-item");
       const line=row(item,"split");
       el(line,"strong","",tr("题目 ")+(i+1));remove(line,tr("移除题目"),i);
       textField(item,tr("题干"),e,"prompt","textarea");
       if(e.options){
         const options=el(item,"div","editor-fields option-fields");
         e.options.forEach((_,j)=>textField(options,tr("选项 ")+(j+1),e.options,j));
       }
       if(course.edition!=="student"){
         if(e.options)choiceField(item,tr("正确选项"),e.options.map((_,j)=>[j,tr("正确选项 ")+(j+1)]),e.answer,v=>e.answer=Number(v));
         else textField(item,tr("参考答案"),e,"answer","textarea");
         textField(item,tr("解析"),e,"explanation","textarea");
       }
     });
   }
   renderItems();
 }
 renderOutline();renderLesson();
 if(doc?.readOnly){
   function lock(){
     for(const control of content.querySelectorAll("input,textarea,select,button:not(.editor-link,.editor-tabs button)"))if(!control.closest(".asset-slot"))control.disabled=true;
   }
   lock();
   new MutationObserver(lock).observe(content,{childList:true,subtree:true});
 }
}
