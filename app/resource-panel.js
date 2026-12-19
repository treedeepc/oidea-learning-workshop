import {tr} from "./i18n.js";
import {el,row,btn,details,input,select} from "./ui.js";
import {resourceIndex} from "./resources.js";
import {fileOut} from "./platform.js";
import {filePreview} from "./markdown.js";

export function resourcePanel(parent,pkg,lesson){
 const panel=el(parent,"section","resource-catalog");
 const bar=row(panel,"split");
 const title=el(bar,"strong","",tr("全课程资料"));
 const ready=resourceIndex(pkg);
 btn(bar,tr("下载全课程练习资料"),async()=>fileOut(pkg.id+"-resources.zip",(await ready).bytes),"primary","down");
 ready.then(({paths,read})=>{
   if(!panel.isConnected)return;
   title.textContent+=" · "+paths.length;
   const assignment="assignments/"+lesson.id+".md";
   const relevant=new Set([assignment,...lesson.files.map(f=>f.path.replace(/^resources\//,""))]);
   function group(name){
     if(name.startsWith("assignments/"))return "tasks";
     if(name.startsWith("materials/"))return "materials";
     return "other";
   }
   const filters=row(panel,"resource-filter");
   const choices=[["all",tr("全部资料")],["lesson",tr("本课相关")],["tasks",tr("独立作业单")],["materials",tr("练习素材")],["other",tr("指南与工具")]];
   const match=(name,id)=>id==="all"||id==="lesson"&&relevant.has(name)||group(name)===id;
   const options=choices.map(([id,t])=>[id,t,paths.filter(k=>match(k,id)).length]).filter(x=>x[2]);
   const pick=select(filters,tr("资料分类"),options.map(([id,t,n])=>[id,t+" ("+n+")"]),"all");
   const search=input(filters,"",tr("搜索课号、文件名或目录"),"","search");
   search.setAttribute("aria-label",search.placeholder);
   const list=el(panel,"div","resource-list");
   const names=paths.slice().sort((a,b)=>priority(a)-priority(b));
   function priority(k){return k===assignment?0:relevant.has(k)?1:!k.includes("/")?2:3;}
   function draw(){
     const q=search.value.trim().toLowerCase();
     list.replaceChildren();list.scrollTop=0;
     for(const name of names){
       if(!match(name,pick.value)||!name.toLowerCase().includes(q))continue;
       const line=row(list,"file-row");
       const caption=name===assignment?tr("本课原始作业单")+" · "+name:name;
       if(/\.(md|txt|csv|json|py|gitignore|keep)$/i.test(name)){
         const item=details(line,caption);
         filePreview(item,name,async()=>new TextDecoder().decode(await read(name)),
           path=>paths.includes(path)?read(path):undefined,"prose");
       }else el(line,"span","resource-name",caption);
       const save=btn(line,tr("另存文件"),async()=>fileOut(name.split("/").at(-1),await read(name)),"plain","down");
       save.title=name;
     }
     if(!list.childElementCount)el(list,"p","muted",tr("没有匹配的资料。"));
   }
   pick.onchange=search.oninput=draw;draw();
   el(panel,"small","",tr("完整下载保留文件夹结构。网页和练习工程请解压后使用。"));
 }).catch(e=>el(panel,"p","muted",e.message));
}
