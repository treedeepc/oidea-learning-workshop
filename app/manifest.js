import {editorPage} from "./editor.js";
import {checkManifest,fromProject} from "./archives.js";
import {manifestName} from "./template.js";
import {lessonDrafts} from "./project-assets.js";
import {exportDialog} from "./library.js";
import {lessonBlocks} from "./atlas-course-format.js";
import {tr} from "./i18n.js";
import {btn,el,notice} from "./ui.js";
import {host,request,projectRead} from "./platform.js";
import {expandProject,splitProject} from "./project-format.js";

const api=window.openidea?.document,app=document.querySelector("#app");
let readOnly=false,current=null;
async function takeExport(){
 const doc=current;
 if(!host||!doc?.publish)return;
 try{
   if(await request("take-export")&&current===doc)doc.publish();
 }catch(e){notice(e.message);}
}
window.addEventListener("study-export",takeExport);
function message(text){
 const card=el(app,"section","box manifest-message");
 el(card,"h2","",tr("无法打开课程清单"));
 el(card,"p","muted",text);
 btn(card,tr("重新读取"),reload);
}
// Keep optional fields, unknown metadata and external paths in the source model.
// An incomplete exercise or a temporarily empty name should still be editable.
function parseForm(raw){
 const list=Array.isArray;
 if(raw?.resourceFiles!==undefined&&!list(raw.resourceFiles))throw Error(tr("练习资料包格式无效。"));
 if(raw?.format!=="atlas.course"||raw.schemaVersion!==1)throw Error(tr("需要 atlas.course 格式的 v1 课程包"));
 if(!list(raw.stages)||!raw.stages.length||raw.stages.some(s=>!list(s?.lessons)||!s.lessons.length||s.lessons.some(l=>
    !list(l?.sections)||!list(l.objectives)||!list(l.exercises)||!list(l.media??[])||
    [...l.sections,...l.exercises,...(l.media??[])].some(v=>!v||typeof v!=="object"||list(v))||
    l.exercises.some(e=>e.options!=null&&!list(e.options))
 )))throw Error(tr("课程的阶段、课时或练习结构不完整。"));
 for(const stage of raw.stages)for(const lesson of stage.lessons)lessonBlocks(lesson);
 return raw;
}
async function render(snapshot){
 const doc={version:snapshot.version,pending:null,busy:false,conflict:false,dirty:new Set()};
 current?.dialog?.close();
 current=doc;app.replaceChildren();
 let raw,manifest;
 const originals=new Map(),saved=new Map(),known=new Set();
 try{
   manifest=JSON.parse(snapshot.text.replace(/^\uFEFF/,""));
   if(manifest?.projectVersion!==undefined){
     const loading=el(app,"p","muted",tr("正在读取课时资料…"));
     let size=0;
     raw=await expandProject(manifest,async path=>{
       if(doc!==current)throw Error();
       const {text}=await request("read-lesson",{path});
       if(!text)throw Error(tr("找不到课程文件")+" "+path);
       if((size+=new Blob([text]).size)>48*1024*1024)throw Error(tr("课包过大或文件过多"));
       originals.set(path,text);
       return JSON.parse(text.replace(/^\uFEFF/,""));
     });
     if(doc!==current)return;
     loading.remove();
     splitProject(raw,(path,text)=>saved.set(path,text));
     for(const stage of raw.stages)for(const lesson of stage.lessons)known.add(lesson.id);
   }else raw=manifest;
   parseForm(raw);
 }catch(e){if(doc===current)message(e.message+" "+tr("请检查课程文件或从备份恢复。原文件未改动。"));return;}
 const split=manifest.projectVersion===2;
 let outline=JSON.stringify(manifest),outlineChanged=false;
 const page=el(app,"main","course-editor manifest-editor");
 const bom=snapshot.text.startsWith("\uFEFF")?"\uFEFF":"";
 const indent=snapshot.text.match(/\n([ \t]+)"/)?.[1]??(snapshot.text.includes("\n")?2:0);
 const ending=snapshot.text.match(/(?:\r?\n)+$/)?.[0]||"";
 function conflict(reason){
   if(doc!==current||doc.conflict)return;
   doc.conflict=true;
   page.querySelector(".editor-body").inert=true;
   const warning=el(page.querySelector("header"),"div","row editor-warning split");
   el(warning,"span","",[reason?.message,tr("文件已变化或写入失败。请先导出草稿，再重新读取。")].filter(Boolean).join(" "));
   btn(warning,tr("重新读取"),reload);
 }
 async function flush(status){
   if(doc.busy||doc.conflict)return;
   doc.busy=true;
   try{
     while(doc.pending&&doc===current&&!doc.conflict){
       const course=doc.pending;doc.pending=null;
       const changes=[];
       const next=split?splitProject(course,(path,text)=>{
         if(saved.get(path)!==text)changes.push({path,text,original:originals.get(path)??null});
       },l=>known.has(l.id)&&!doc.dirty.has(l)):course;
       doc.dirty.clear();
       // Verify both records before a structural edit. The host checks again on each write.
       if(changes.length>1)for(const file of changes){
         const {text}=await request("read-lesson",{path:file.path});
         if(text!==file.original)throw Error(tr("课文已在其他位置修改，请复制草稿后重新读取")+" · "+file.path);
       }
       for(const file of changes){
         if(doc.conflict||doc!==current)return;
         await request("save-lesson",file);
         originals.set(file.path,file.text);saved.set(file.path,file.text);
       }
       if(split){
         for(const stage of next.stages)for(const lesson of stage.lessons)known.add(lesson.id);
         if(JSON.stringify(next)===outline)continue;
       }
       const json=JSON.stringify(next,null,indent);
       const text=bom+(snapshot.text.includes("\r\n")?json.replaceAll("\n","\r\n"):json)+ending;
       if(doc.conflict||doc!==current)return;
       const result=await api.replace(doc.version,text);
       doc.version=result.version;
       if(split){outline=JSON.stringify(next);outlineChanged=true;}
     }
     if(!doc.conflict)status.textContent=split&&!outlineChanged?tr("课时资料已保存"):tr("已同步 · 使用 IDE 保存");
   }catch(e){conflict(e);}
   finally{doc.busy=false;}
 }
 doc.conflictHandler=conflict;
 editorPage(page,raw,{documentMode:{
   onExport(publish){doc.publish=publish;void takeExport();},
   exportCourse(course){
     if(doc.dialog?.open)return;
     const ensureCurrent=()=>{
       if(doc.conflict||doc!==current)throw Error(tr("文件已变化或写入失败。请先导出草稿，再重新读取。"));
     };
     ensureCurrent();
     const dialog=exportDialog(course,async()=>{
       ensureCurrent();
       const drafts=lessonDrafts(),encoder=new TextEncoder();
       drafts.set(manifestName,JSON.stringify(course));
       const pkg=await fromProject((path,max)=>{
         ensureCurrent();
         if(!dialog.open)throw Error(tr("已取消保存"));
         return drafts.has(path)?encoder.encode(drafts.get(path)):projectRead(path,max,"read-editor-file");
       });
       ensureCurrent();
       return pkg;
     });
     doc.dialog=dialog;
   },
   readOnly,split,message:readOnly?tr("只读"):split?tr("课时资料自动保存，目录修改请按 Ctrl+S"):tr("使用 IDE 保存"),
   change(course,status,lesson){
     if(readOnly||doc.conflict||doc!==current)return;
     status.textContent=tr("同步中…");
     doc.pending=course;
     if(split)doc.dirty.add(lesson);
     void flush(status);
   },
   check(course){
     checkManifest(structuredClone(course));
     notice(tr("清单结构通过校验，外部文件请在导入时检查。"));
   }
 }});
}
async function reload(){
 try{
   const snapshot=await api.get();
   if(current&&snapshot.version<current.version)return;
   readOnly=!!snapshot.readOnly;render(snapshot);
 }catch(e){notice(e.message);}
}
if(api){
 api.onChange(snapshot=>{
   if(!current||snapshot.version<=current.version)return;
   if(current.busy||current.conflict)current.conflictHandler();
   else render(snapshot);
 });
 await reload();
}else message(tr("请从 OpenIDEA 打开课程清单。"));
