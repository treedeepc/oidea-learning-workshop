import {tr} from "./i18n.js";
import {request,projectRead} from "./platform.js";
import {btn,el,input,row,notice} from "./ui.js";
import {mediaType,readMedia} from "./atlas-course-format.js";
import {mediaBox} from "./player.js";
import {fillSamples} from "./samples.js";

// External text never enters the manifest model. Keep drafts across lesson
// switches, and share one draft if two sections reference the same file.
const drafts=new Map();
const normalize=text=>(text??"").replace(/\r\n?/g,"\n");
function dirty(file){return file.value!==normalize(file.original);}
export function lessonDrafts(){
 return new Map([...drafts].filter(([,file])=>dirty(file)).map(([path,file])=>[path,file.value]));
}
function refresh(){
 for(const [path,file] of drafts){
   for(const view of file.views){
     if(!view.area.isConnected){file.views.delete(view);continue;}
     if(view.area.value!==file.value)view.area.value=file.value;
     view.status.textContent=file.error||(file.saving?tr("保存中…"):dirty(file)?tr("关闭前，请保存课文"):file.original===null?tr("保存后将创建课文文件"):tr("课文已同步"));
     view.reload.hidden=!file.error;
     view.save.hidden=!dirty(file);
     view.save.disabled=!!file.saving;
   }
   if(!file.views.size&&!dirty(file)&&!file.saving)drafts.delete(path);
 }
 const action=document.querySelector(".save-lessons");
 if(action){
   const count=[...drafts.values()].filter(dirty).length;
   action.hidden=!count;
   action.textContent=tr("保存全部课文")+" ("+count+")";
 }
}
async function saveFile(file){
 if(file.saving)return file.saving;
 if(!dirty(file))return;
 const text=file.original?.includes("\r\n")?file.value.replaceAll("\n","\r\n"):file.value;
 file.error="";
 file.saving=request("save-lesson",{path:file.path,original:file.original,text});
 refresh();
 try{
   await file.saving;
   file.original=text;
   notice(tr("已保存课文")+" · "+file.path);
 }catch(e){file.error=e.message;throw e;}
 finally{file.saving=null;refresh();}
}
export function lessonActions(actions){
 const save=btn(actions,"",async()=>{
   for(const file of drafts.values())await saveFile(file);
 },"save-lessons");
 save.hidden=true;
 refresh();
}
function bindPath(parent,field,render){
 const slot=el(parent,"div","asset-slot");
 function load(){
   slot.replaceChildren();
   const target=el(slot,"div","asset-preview");
   render(target).catch(e=>{
     if(!target.isConnected)return;
     target.replaceChildren();
     el(target,"small","",e.message);
     btn(target,tr("重新读取"),load);
   });
 }
 field?.addEventListener("input",()=>slot.replaceChildren());
 field?.addEventListener("change",load);
 load();
}
export function lessonEditor(parent,field,readOnly){
 bindPath(parent,field,async target=>{
   const path=field.value;
   if(!/^lessons\/.+\.(md|txt)$/i.test(path))throw Error(tr("请输入 lessons/ 下的 Markdown 或 TXT 文件路径"));
   const status=el(target,"small","",tr("正在读取课文…"));
   if(!drafts.has(path)){
     const {text}=await request("read-lesson",{path});
     if(!target.isConnected)return;
     if(!drafts.has(path))drafts.set(path,{path,original:text,value:normalize(text),views:new Set()});
   }
   const file=drafts.get(path);
   const area=input(target,tr("课文内容"),"",file.value,"textarea");
   area.className="editor-text";area.readOnly=readOnly;
   const bar=row(target,"split");
   bar.append(status);
   const save=btn(bar,tr("保存课文"),()=>saveFile(file),"primary");
   const reload=btn(bar,tr("重新读取"),async()=>{
     const snapshot=file.value;
     const {text}=await request("read-lesson",{path});
     if(snapshot!==file.value||file.saving)return;
     file.original=text;file.value=normalize(text);file.error="";
     refresh();
   });
   if(readOnly){save.remove();reload.remove();}
   file.views.add({area,status,save,reload});
   area.oninput=()=>{file.value=area.value;file.error="";refresh();};
   area.onkeydown=e=>{
     if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==="s"&&!readOnly){
       e.preventDefault();e.stopPropagation();save.click();
     }
   };
   refresh();
 });
}

// The host streams a single project file in bounded chunks.
let queue=Promise.resolve();
export function mediaPreview(parent,field,media,samples){
 bindPath(parent,field,async target=>{
   const item={...media,path:String(media.path||"").replaceAll("\\","/")};
   if(!["audio","video","image"].includes(item.type)||!/^media\/.+[^/]$/.test(item.path))
     throw Error(tr("请选择 media/ 下的具体文件，例如 media/test.mp3。"));
   mediaType(item);
   const status=el(target,"small","",tr("正在载入媒体…"));
   if(!item.base64&&samples)await fillSamples({stages:[{lessons:[{media:[item]}]}]});
   if(!item.base64&&field){
     const read=queue.then(async()=>{
       if(!target.isConnected)return;
       const bytes=await projectRead(item.path,16*1024*1024,"read-media");
       return readMedia(new Blob([bytes]));
     });
     queue=read.catch(()=>{});
     try{item.base64=await read;}
     catch(e){
       if(!target.isConnected)return;
       status.textContent=e.message;
       mediaBox(target,item,false);
       return;
     }
   }
   if(!target.isConnected)return;
   status.remove();
   mediaBox(target,item,false);
 });
}
