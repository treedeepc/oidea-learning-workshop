import {editorPage} from "./editor.js";
import {checkManifest} from "./archives.js";
import {tr} from "./i18n.js";
import {btn,el,notice} from "./ui.js";

const api=window.openidea?.document,app=document.querySelector("#app");
let readOnly=false,current=null;
function message(text){
 const card=el(app,"section","box manifest-message");
 el(card,"h2","",tr("无法打开课程清单"));
 el(card,"p","muted",text);
 btn(card,tr("重新读取"),reload);
}
// Keep optional fields, unknown metadata and external paths in the source model.
// An incomplete exercise or a temporarily empty name should still be editable.
function parseForm(text){
 const raw=JSON.parse(text.replace(/^\uFEFF/,""));
 const list=Array.isArray;
 if(raw?.format!=="atlas.course"||raw.schemaVersion!==1)throw Error(tr("需要 atlas.course 格式的 v1 课程包"));
 if(!list(raw.stages)||!raw.stages.length||raw.stages.some(s=>!list(s?.lessons)||!s.lessons.length||s.lessons.some(l=>
    !list(l?.sections)||!list(l.objectives)||!list(l.exercises)||!list(l.media??[])||
    [...l.sections,...l.exercises,...(l.media??[])].some(v=>!v||typeof v!=="object"||list(v))||
    l.exercises.some(e=>e.options!=null&&!list(e.options))
 )))throw Error(tr("请在文本页检查阶段、课时和练习结构。"));
 return raw;
}
function render(snapshot){
 const doc={version:snapshot.version,pending:null,busy:false,conflict:false};
 current=doc;app.replaceChildren();
 let raw;
 try{raw=parseForm(snapshot.text);}
 catch(e){message(e.message+" "+tr("请在底部切回文本页修正，原文件未改动。"));return;}
 const page=el(app,"main","course-editor manifest-editor");
 const bom=snapshot.text.startsWith("\uFEFF")?"\uFEFF":"";
 const indent=snapshot.text.match(/\n([ \t]+)"/)?.[1]??(snapshot.text.includes("\n")?2:0);
 const ending=snapshot.text.match(/(?:\r?\n)+$/)?.[0]||"";
 function conflict(){
   if(doc!==current||doc.conflict)return;
   doc.conflict=true;
   page.querySelector(".editor-body").inert=true;
   const warning=el(page.querySelector("header"),"div","row editor-warning split");
   el(warning,"span","",tr("文件已变化或写入失败。请先导出草稿，再重新读取。"));
   btn(warning,tr("重新读取"),reload);
 }
 async function flush(status){
   if(doc.busy||doc.conflict)return;
   doc.busy=true;
   try{
     while(doc.pending&&doc===current&&!doc.conflict){
       const course=doc.pending;doc.pending=null;
       const json=JSON.stringify(course,null,indent);
       const text=bom+(snapshot.text.includes("\r\n")?json.replaceAll("\n","\r\n"):json)+ending;
       const result=await api.replace(doc.version,text);
       doc.version=result.version;
     }
     if(!doc.conflict)status.textContent=tr("已同步 · 使用 IDE 保存");
   }catch{conflict();}
   finally{doc.busy=false;}
 }
 doc.conflictHandler=conflict;
 editorPage(page,raw,{documentMode:{
   readOnly,message:readOnly?tr("只读"):tr("使用 IDE 保存"),
   change(course,status){
     if(readOnly||doc.conflict||doc!==current)return;
     status.textContent=tr("同步中…");
     doc.pending=course;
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
