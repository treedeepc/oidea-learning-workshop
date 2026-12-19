import {tr} from "./i18n.js";
import {el,row,btn,details} from "./ui.js";
import {fileOut,host} from "./platform.js";
import {isMedia} from "./atlas-course-format.js";
import {mediaBox} from "./player.js";

const trimNumber=title=>title.replace(/^\d+\s*·\s*/,"");
function slide(parent,title,block,index,total){
 const page=el(parent,"section","slide-page");
 el(page,"small","",title);
 el(page,"h2","",trimNumber(block.title));
 if(isMedia(block)){
   if(!parent.classList.contains("print-pages")||block.type==="image")mediaBox(page,block,false);
   else el(page,"p","prose",block.path);
 }
 else if(["code","diagram"].includes(block.type))el(page,"pre","prose",block.body);
 else for(const part of block.body.split(/\r?\n\s*\r?\n/)){
   if(/^•/.test(part)){
     const points=el(page,"ul");
     for(const line of part.split(/\r?\n/))el(points,"li","",line.replace(/^•\s*/,""));
   }else el(page,"p","prose"+(part.startsWith("想一想")?" thought":""),part);
 }
 el(page,"small","page-count",String(index+1).padStart(2,"0")+"  /  "+total);
}

export function slides({root,main,rail,controls,pages,title,teacher,session,activate}){
 const stage=el(main,"div","slide-stage");
 const nav=row(main,"slide-controls split");
 const outline=details(rail,tr("本课大纲"),"page-outline");outline.open=true;
 const script=el(main,"section","speaker");
 let index=Math.min(session.page||0,pages.length-1);
 const links=pages.map((block,i)=>{
   const b=btn(outline,"",()=>{activate();show(i);stage.scrollIntoView({block:"nearest"});},"lesson-link");
   el(b,"span","num",String(i+1).padStart(2,"0"));
   el(b,"span","",trimNumber(block.title));
   return b;
 });
 const screen=el(root,"dialog","projection");
 const surface=el(screen,"div","slide-stage");
 const dock=row(screen,"slide-controls");
 function pager(container){
   // Use native buttons so the disabled state at each boundary survives a click.
   const prev=el(container,"button","",tr("上一页"));
   const position=el(container,"span");position.setAttribute("aria-live","polite");
   const next=el(container,"button","",tr("下一页"));
   prev.onclick=()=>show(index-1);next.onclick=()=>show(index+1);
   return ()=>{
     prev.disabled=index===0;next.disabled=index===pages.length-1;
     position.textContent=(index+1)+" / "+pages.length;
   };
 }
 const update=pager(nav),updateScreen=pager(dock);
 const exit=btn(dock,tr("退出投屏")+" Esc",()=>screen.close(),"","shrink");
 const launch=btn(controls,tr("投屏"),()=>{
   for(const media of root.querySelectorAll("video,audio"))media.pause();
   window.speechSynthesis?.cancel();
   screen.showModal();show(index);exit.focus();
 },"primary","expand");
 function clear(container){
   for(const media of container.querySelectorAll("video,audio"))media.pause();
   container.replaceChildren();
 }
 screen.onclose=()=>{clear(surface);launch.focus({preventScroll:true});};
 function show(i){
   if(i<0||i>=pages.length)return;
   index=session.page=i;
   for(const container of screen.open?[stage,surface]:[stage]){
     clear(container);slide(container,title,pages[i],i,pages.length);
   }
   links.forEach((b,n)=>b.setAttribute("aria-pressed",String(n===index)));
   update();updateScreen();
   script.replaceChildren();
   script.hidden=!teacher||!pages[i].speakerNotes;
   if(!script.hidden){
     el(script,"h3","",tr("本页讲师讲稿"));
     el(script,"p","prose",pages[i].speakerNotes);
   }
   if(!screen.open&&outline.open){
     const b=links[index];
     if(b.offsetTop+b.offsetHeight>outline.scrollTop+outline.clientHeight||b.offsetTop<outline.scrollTop)outline.scrollTop=b.offsetTop-outline.clientHeight/2;
   }
 }
 show(index);
 const printable=el(root,"div","print-pages");
 pages.forEach((p,i)=>slide(printable,title,p,i,pages.length));
 btn(controls,host?tr("导出打印稿"):tr("打印本课"),()=>{
   if(!host)return window.print();
   const text=pages.map((p,i)=>"# "+title+" · "+(i+1)+" / "+pages.length+"\n\n## "+p.title+"\n\n"+(p.body??p.path));
   return fileOut(title+".md",text.join("\n\n---\n\n"));
 },"plain","file");
 const keyboard=e=>{
   if(e.defaultPrevented||e.ctrlKey||e.metaKey||e.altKey||e.target.closest("input,textarea,select,.player,[contenteditable=true]"))return;
   if(!screen.open&&(!stage.getClientRects().length||document.querySelector("dialog[open]")))return;
   if(screen.open&&e.key==="Escape"){e.preventDefault();screen.close();return;}
   const step=["ArrowRight","PageDown"].includes(e.key)?1:["ArrowLeft","PageUp"].includes(e.key)?-1:0;
   if(step){e.preventDefault();show(index+step);}
 };
 document.addEventListener("keydown",keyboard,{signal:session.signal});
}
