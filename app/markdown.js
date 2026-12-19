import {marked} from "marked";
import {btn,dlg,el,row,notice} from "./ui.js";
import {tr} from "./i18n.js";
import {host,request,fileOut} from "./platform.js";
import {resourceIndex} from "./resources.js";

const markdown=/\.(md|markdown)$/i;
const decode=bytes=>new TextDecoder().decode(bytes);

// Resolve links only against the lesson and the published archive. Never open local paths.
function relativeFile(current,href){
 let value;
 try{value=decodeURIComponent(href.split(/[?#]/)[0]);}catch{return;}
 if(!value||value.startsWith("/")||/[:\\\0]/.test(value))return;
 const parts=current.split("/").slice(0,-1);
 for(const p of value.split("/")){
   if(p===".."){if(!parts.length)return;parts.pop();}
   else if(p&&p!==".")parts.push(p);
 }
 return parts.join("/");
}
export function publicFiles(pkg,lesson){
 return async path=>{
   const file=lesson.files.find(f=>f.path===path);
   if(file)return new TextEncoder().encode(file.content);
   if(pkg.practiceArchive){
     const index=await resourceIndex(pkg);
     const key=path.replace(/^resources\//,"");
     if(index.paths.includes(key))return index.read(key);
   }
 };
}
function link(parent,token,{path,read}){
 const href=token.href;
 if(/^https:\/\//i.test(href)){
   let url;
   try{url=new URL(href);}catch{return parent;}
   if(url.username||url.password)return parent;
   const a=el(parent,"a");
   a.href=url.href;a.title=token.title||url.href;
   a.target="_blank";a.rel="noopener noreferrer";
   if(host)a.onclick=event=>{
     event.preventDefault();
     request("url",{url:url.href}).catch(e=>notice(e.message));
   };
   return a;
 }
 const name=relativeFile(path,href);
 if(!name)return parent;
 const b=btn(parent,"",async()=>{
   const bytes=await read(name);
   if(!bytes)return notice(tr("课件中没有这份公开资料。"));
   if(markdown.test(name))return expand({path:name,read,text:decode(bytes)});
   await fileOut(name.split("/").at(-1),bytes);
 },"md-link");
 b.title=name;
 return b;
}

// Imported Markdown is untrusted. Use the lexer only. No HTML strings or attributes
// from the document are inserted into the page, including inline HTML and SVG.
function render(root,doc){
 let budget=25000;
 const tags={paragraph:"p",strong:"strong",em:"em",del:"del",blockquote:"blockquote",list_item:"li"};
 function draw(parent,tokens,depth=0){
   if(depth>64)throw Error();
   for(const t of tokens){
     if(--budget<0)throw Error();
     const nested=(element,children=t.tokens)=>draw(element,children,depth+1);
     if(Object.hasOwn(tags,t.type)){nested(el(parent,tags[t.type]));continue;}
     switch(t.type){
       case "space":case "def":break;
       case "heading":nested(el(parent,"h"+t.depth));break;
       case "list":{
         const list=el(parent,t.ordered?"ol":"ul");
         if(t.ordered)list.start=t.start;
         nested(list,t.items);
         break;
       }
       case "checkbox":{
         const check=el(parent,"input");
         check.type="checkbox";check.checked=t.checked;check.disabled=true;
         break;
       }
       case "code":el(el(parent,"pre"),"code","",t.text);break;
       case "codespan":el(parent,"code","",t.text);break;
       case "hr":case "br":el(parent,t.type);break;
       case "table":{
         const wrap=el(parent,"div","md-table");
         wrap.tabIndex=0;
         const table=el(wrap,"table");
         function line(group,cells,tag){
           const tr=el(group,"tr");
           for(const cell of cells){
             if(--budget<0)throw Error();
             const td=el(tr,tag);
             if(tag==="th")td.scope="col";
             if(cell.align)td.style.textAlign=cell.align;
             nested(td,cell.tokens);
             if(td.textContent.length<=10||/^\d{4}-\d\d-\d\d \d\d:\d\d$/.test(td.textContent))td.className="md-short";
           }
         }
         line(el(table,"thead"),t.header,"th");
         const body=el(table,"tbody");
         for(const cells of t.rows)line(body,cells,"td");
         break;
       }
       case "link":nested(link(parent,t,doc));break;
       case "image":{
         const name=relativeFile(doc.path,t.href);
         const alt=el(parent,"span","md-alt",t.text||t.href);
         if(name&&/\.(png|jpe?g|webp)$/i.test(name)){
           doc.read(name).then(bytes=>{
             if(!bytes||!alt.isConnected)return;
             const type=name.split(".").pop().toLowerCase().replace(/^jpg$/,"jpeg");
             const url=URL.createObjectURL(new Blob([bytes],{type:"image/"+type}));
             const img=new Image();img.alt=alt.textContent;
             img.onload=()=>{URL.revokeObjectURL(url);alt.replaceWith(img);};
             img.onerror=()=>URL.revokeObjectURL(url);
             img.src=url;
           }).catch(()=>{ /* Keep the alt text for unavailable files. */ });
         }
         break;
       }
       case "text":if(t.tokens)nested(parent);else parent.append(t.text);break;
       default:parent.append(t.text??t.raw);
     }
   }
 }
 if(doc.text.length>512*1024)throw Error();
 draw(root,marked.lexer(doc.text,{gfm:true}));
}

function expand(doc){
 const {d,body}=dlg(doc.path.split("/").pop(),"md-dialog");
 viewer(body,doc,true);
 d.querySelector("button").focus();
}
function viewer(parent,doc,large=false){
 const box=el(parent,"div","md-viewer");
 const bar=row(box,"md-bar");
 bar.setAttribute("role","group");
 bar.setAttribute("aria-label",doc.path);
 const preview=btn(bar,tr("预览"),()=>select(false),"plain","book");
 const source=btn(bar,tr("源码"),()=>select(true),"plain");
 if(!large)btn(bar,tr("放大阅读"),()=>expand(doc),"plain md-expand","expand");
 const article=el(box,"div","md-body");
 const raw=el(box,"pre","md-source");
 function select(code){
   if(code&&!raw.hasChildNodes())raw.textContent=doc.text;
   source.setAttribute("aria-pressed",String(code));
   preview.setAttribute("aria-pressed",String(!code));
   article.hidden=code;raw.hidden=!code;
 }
 try{render(article,doc);select(false);}
 catch{
   article.replaceChildren();preview.disabled=true;
   el(bar,"small","",tr("无法排版此文件，已显示源码。"));select(true);
 }
}

export function filePreview(item,path,load,read,plainClass){
 let loaded=false;
 item.ontoggle=async()=>{
   if(!item.open||loaded)return;
   loaded=true;
   const status=item.querySelector(".file-status")||el(item,"small","file-status");
   status.textContent=tr("正在读取项目文件…");
   try{
     const text=await load();
     status.remove();
     if(!text)el(item,"small","",tr("空文件"));
     else if(markdown.test(path))viewer(item,{path,text,read});
     else el(item,"pre",plainClass,text);
   }catch(e){status.textContent=e.message;loaded=false;}
 };
}
