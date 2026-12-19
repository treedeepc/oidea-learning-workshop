import {tr} from "./i18n.js";
import {btn,el,row,details,input,meter,select,flat} from "./ui.js";
import {courseTitle} from "./library.js";
import {fileOut,host,request} from "./platform.js";
import {lessonFilesZip} from "./archives.js";
import {filePreview,publicFiles} from "./markdown.js";

export function directory(grid,pkg,lesson,s,go,{filters,signal}){
 const all=flat(pkg),stage=pkg.stages.find(g=>g.lessons.includes(lesson));
 const nav=details(grid,tr("课程目录"),"lesson-nav");
 const wide=matchMedia("(min-width: 901px)");
 nav.open=wide.matches;
 wide.addEventListener("change",()=>{nav.open=wide.matches;},{signal});
 const head=el(nav,"div","directory-head");
 const search=input(head,"",tr("搜索课号、标题或主题"),filters.query||"","search");
 search.setAttribute("aria-label",search.placeholder);
 const track=select(head,tr("选择课程类别"),[["",tr("全部阶段")],...pkg.stages.map(g=>[g.id,courseTitle(pkg,g)])],filters.stage);
 const progress=el(head,"div");
 const list=el(nav,"nav","directory-list");
 function draw(){
   const q=search.value.trim().toLowerCase();
   filters.query=search.value;filters.stage=track.value;
   progress.replaceChildren();
   meter(progress,all.filter(l=>s.done.includes(l.id)).length,all.length);
   list.replaceChildren();
   let index=0,count=0;
   for(const group of pkg.stages){
     const container=details(list,courseTitle(pkg,group),"directory-group");
     container.open=group===stage||!!q||!!track.value;
     for(const item of group.lessons){
       const n=String(++index).padStart(2,"0"),title=courseTitle(pkg,item);
       if(track.value&&group.id!==track.value)continue;
       if(q&&![n,item.id,title,courseTitle(pkg,group),...item.objectives,...item.sections.map(x=>x.title)].join(" ").toLowerCase().includes(q))continue;
       count++;
       const b=btn(container,"",()=>go(item.id),"lesson-link");
       el(b,"span","num",s.done.includes(item.id)?"✓":n);
       el(b,"span","",title);
       if(item===lesson)b.setAttribute("aria-current","step");
     }
     if(container.children.length===1)container.remove();
   }
   if(!count)el(list,"p","muted",tr("没有符合条件的课时。"));
   if(q||track.value)btn(progress,tr("清除筛选")+" · "+count,()=>{search.value=track.value="";draw();},"plain");
   if(!q&&!track.value)requestAnimationFrame(()=>{
     const link=list.querySelector("[aria-current]");
     if(nav.open&&link&&link.offsetTop+link.offsetHeight>list.clientHeight)list.scrollTop=link.offsetTop-list.clientHeight/3;
   });
 }
 search.oninput=track.onchange=draw;
 draw();
 return draw;
}

// Plain text only. Keep numbered instructions, scoring rows and headings distinct.
export function paragraphs(parent,text){
 for(const part of text.trim().split(/\r?\n\s*\r?\n/)){
   if(!part)continue;
   const [head,...lines]=part.split(/\r?\n/);
   if(/^#{2,3} /.test(head))el(parent,head.startsWith("###")?"h4":"h3","",head.replace(/^#+ /,""));
   else if(lines.length&&lines.every(x=>/^\d+\s*分\s+\S/.test(x))){
     el(parent,"h3","",head);
     const table=el(parent,"dl","rubric");
     for(const line of lines){
       const [,points,meaning]=line.match(/^(\d+\s*分)\s+(.+)$/);
       el(table,"dt","",points);el(table,"dd","",meaning);
     }
   }else if(lines.length&&lines.every(x=>/^\d+[.、]\s*/.test(x))){
     el(parent,"h4","",head);
     const list=el(parent,"ol");
     for(const line of lines)el(list,"li","",line.replace(/^\d+[.、]\s*/,""));
   }else el(parent,"p","prose",part);
 }
}

export function materials(parent,l,pkg){
 if(l.files.length){
   const read=publicFiles(pkg,l);
   const line=row(parent,"split");
   el(line,"h3","",tr("项目文件 · ")+l.files.length+tr(" 份"));
   btn(line,tr("下载本课文件 ZIP"),async()=>fileOut(l.id+".zip",await lessonFilesZip(l.files)),"","down");
   el(parent,"p","muted",tr("按相对路径保存，工作台不会运行课程中的代码。"));
   for(const f of l.files){
     const line=row(parent,"file-row");
     const file=details(line,f.path);
     filePreview(file,f.path,()=>f.content,read,"code");
     btn(line,tr("另存文件"),()=>fileOut(f.path.split("/").pop(),f.content),"plain","down");
   }
 }
 if(l.sources.length){
   el(parent,"h3","",tr("工具与来源"));
   const links=row(parent);
   for(const source of l.sources)btn(links,source.title+" ↗",()=>{
     if(host)return request("url",{url:source.url});
     window.open(source.url,"_blank","noopener,noreferrer");
   });
 }
}

export function teacherPanels(tab,l){
 const {preparation,recording,cover}=l.teaching||{};
 if(preparation)paragraphs(tab(tr("备课与演示")),preparation);
 if(recording)paragraphs(tab(tr("录制脚本")),recording);
 if(cover){
   const panel=tab(tr("视频封面"));
   // Treat imported SVG as an image. Never insert its markup into the document.
   const img=el(panel,"img","video-cover");
   img.alt=l.title;img.src="data:image/svg+xml;charset=utf-8,"+encodeURIComponent(cover);
   btn(panel,tr("下载封面 PNG"),async()=>{
     await img.decode();
     const canvas=document.createElement("canvas");
     canvas.width=1920;canvas.height=1080;
     canvas.getContext("2d").drawImage(img,0,0,1920,1080);
     const blob=await new Promise(resolve=>canvas.toBlob(resolve));
     await fileOut(l.id+".png",new Uint8Array(await blob.arrayBuffer()));
   },"","down");
 }
}
