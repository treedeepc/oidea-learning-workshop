import {tr} from "./i18n.js";
import {el,btn,row,input,details,fileButton,dlg,notice} from "./ui.js";
import {request} from "./platform.js";
import {lessonEditor,mediaPreview} from "./project-assets.js";
import {lessonBlocks,setLessonBlocks,isMedia,mediaAccept,mediaType,path} from "./atlas-course-format.js";

const label=type=>({image:tr("图片"),audio:tr("音频"),video:tr("视频")})[type]||tr("段落");
function projectPicker(type,select){
 const {d,body}=dlg(tr("选择项目文件"),"media-picker");
 const accept=mediaAccept(type).split(",");
 el(body,"p","muted",tr("从课程的 media/ 文件夹选择")+label(type)+" · "+accept.join("  "));
 const search=input(body,"",tr("搜索文件名"));
 search.setAttribute("aria-label",search.placeholder);
 const list=el(body,"div","media-options");
 let files=[];
 const choose=file=>{
   const name=path(file.trim().replaceAll("\\","/"));
   if(!name.startsWith("media/")||name.endsWith("/"))throw Error(tr("媒体请放到 media/ 下"));
   mediaType({type,path:name});
   d.close();select(name);
 };
 function draw(){
   list.replaceChildren();
   for(const file of files.filter(x=>x.toLowerCase().includes(search.value.trim().toLowerCase()))){
     btn(list,file,()=>choose(file),"plain",type);
   }
   if(!list.childElementCount)el(list,"p","muted",tr("没有匹配的文件。将素材放入 media/ 后刷新，或手动填写相对路径。"));
 }
 async function load(){
   list.replaceChildren();el(list,"p","muted",tr("正在读取项目文件…"));
   try{
     const paths=await request("list-media");
     files=paths.filter(x=>accept.some(ext=>x.toLowerCase().endsWith(ext))).sort((a,b)=>a.localeCompare(b,undefined,{numeric:true}));
     draw();
   }catch(e){list.replaceChildren();el(list,"p","muted",e.message);}
 }
 search.oninput=draw;
 const actions=row(body,"split");
 const manual=details(actions,tr("手动填写路径"));
 const field=input(manual,tr("媒体文件路径"),"media/example"+accept[0]);
 btn(manual,tr("使用此文件"),()=>choose(field.value));
 btn(actions,tr("刷新列表"),load,"plain");
 search.focus();void load();
}

// Pointer capture works in embedded views that reserve native file drops for the IDE.
function dragHandle(handle,card,list,move){
 handle.onpointerdown=e=>{
   if(e.button!==0||!e.isPrimary||handle.disabled)return;
   e.preventDefault();
   handle.setPointerCapture(e.pointerId);
   const cards=[...list.children],from=cards.indexOf(card);
   const pane=list.closest(".editor-pane");
   const scroll=getComputedStyle(pane).overflowY==="auto"?pane:pane.closest(".editor-body");
   let y=e.clientY,to=from,active=false,frame,mark;
   const events=new AbortController(),opts={signal:events.signal};
   function update(){
     mark?.classList.remove("drop-before","drop-after");
     const bounds=scroll.getBoundingClientRect();
     if(y<bounds.top+35)scroll.scrollTop-=14;
     if(y>bounds.bottom-35)scroll.scrollTop+=14;
     to=0;
     for(const c of cards){
       const r=c.getBoundingClientRect();
       if(c!==card&&y>r.top+r.height/2)to++;
     }
     mark=cards[to];
     if(to!==from)mark.classList.add(to<from?"drop-before":"drop-after");
   }
   function tick(){
     if(!handle.isConnected)return finish(false);
     update();frame=requestAnimationFrame(tick);
   }
   function finish(commit){
     events.abort();cancelAnimationFrame(frame);
     if(handle.hasPointerCapture(e.pointerId))handle.releasePointerCapture(e.pointerId);
     card.classList.remove("moving");
     mark?.classList.remove("drop-before","drop-after");
     if(commit&&active&&to!==from)move(to);
   }
   handle.addEventListener("pointermove",v=>{
     y=v.clientY;
     if(!active&&Math.abs(y-e.clientY)>4){active=true;card.classList.add("moving");tick();}
   },opts);
   handle.addEventListener("pointerup",v=>{y=v.clientY;if(active)update();finish(true);},opts);
   handle.addEventListener("lostpointercapture",()=>finish(false),opts);
   window.addEventListener("blur",()=>finish(false),opts);
   window.addEventListener("keydown",v=>{if(v.key==="Escape")finish(false);},opts);
 };
}

export function blockEditor({panels,lesson,course,doc,mediaOnly,changed,renderItems,readFile,textField,choiceField,focus}){
 const blocks=lessonBlocks(lesson);
 if(!mediaOnly&&!doc?.readOnly)el(panels,"p","block-hint muted",doc
   ?tr("在每块下方插入段落或选择 media/ 中的素材。拖动左侧六点手柄调整顺序。")
   :tr("在每块下方插入段落或选择本机素材。拖动左侧六点手柄调整顺序。"));
 const tools=mediaOnly?row(panels,"editor-tools"):null;
 const list=el(panels,"div","editor-list block-list");
 function commit(target){
   if(!list.isConnected||doc?.readOnly)return;
   setLessonBlocks(lesson,blocks);changed();renderItems(target);
 }
 function insert(index,value){
   if(isMedia(value)?(lesson.media?.length||0)>=12:lesson.sections.length>=60){
     notice(tr("每课最多 60 个段落和 12 个媒体文件。"));return;
   }
   blocks.splice(index,0,value);commit(value);
 }
 function pick(parent,type,title,index,replace){
   const use=(file,base64)=>{
     const name=file.split("/").at(-1);
     const value={type,path:file,title:name.slice(0,120)};
     if(base64)value.base64=base64;
     if(replace){
       if(replace.title&&replace.title!==label(type)&&replace.title!==replace.path?.split("/").at(-1))value.title=replace.title;
       blocks[index]=value;commit(value);
     }else insert(index,value);
   };
   if(doc)return btn(parent,title,()=>projectPicker(type,use),"",type);
   return fileButton(parent,title,mediaAccept(type),async file=>{
     const name=path("media/"+file.name);
     mediaType({type,path:name});
     use(name,await readFile(file));
   },"",type);
 }
 function insertion(parent,index){
   const bar=row(parent,"editor-tools block-insert");
   const last=index===blocks.length;
   btn(bar,last?tr("添加段落"):tr("插入段落"),()=>insert(index,{type:"text",title:tr("新段落"),body:""}),"","add");
   pick(bar,"image",tr("插入图片"),index);
   pick(bar,"audio",tr("插入音频"),index);
   pick(bar,"video",tr("插入视频"),index);
   if(doc)btn(bar,tr("引用课文文件"),()=>insert(index,{type:"reading",title:tr("新段落"),path:"lessons/"}),"","file");
 }
 if(mediaOnly){
   pick(tools,"audio",tr("添加音频"),blocks.length);
   pick(tools,"video",tr("添加视频"),blocks.length);
   pick(tools,"image",tr("添加图片"),blocks.length);
   if(!lesson.media?.length)el(list,"p","muted",tr("暂无媒体。也可以在内容块下方插入图片、音频和视频。"));
 }
 let selected;
 blocks.forEach((block,i)=>{
   const media=isMedia(block);
   if(mediaOnly&&!media)return;
   const card=el(list,"div","block-card");
   const item=el(card,"div","editor-item");
   if(block===focus)selected=item;
   const line=row(item,"block-heading");
   function move(to){
     blocks.splice(i,1);blocks.splice(to,0,block);commit(block);
   }
   function control(name,symbol,action){
     const b=btn(line,"",action,"plain",symbol);
     b.title=name;b.setAttribute("aria-label",name);return b;
   }
   if(!mediaOnly){
     const grip=control(tr("拖动排序"),"grip",()=>{});
     grip.classList.add("block-grip");grip.tabIndex=-1;grip.disabled=blocks.length<2;
     dragHandle(grip,card,list,move);
   }
   el(line,"strong","",String(i+1).padStart(2,"0")+"  "+label(block.type));
   if(!mediaOnly){
     control(tr("上移"),"moveUp",()=>move(i-1)).disabled=i===0;
     control(tr("下移"),"moveDown",()=>move(i+1)).disabled=i===blocks.length-1;
   }
   if(media||lesson.sections.length>1)btn(line,media?tr("移除"):tr("移除段落"),()=>{
     blocks.splice(i,1);commit(blocks[i]||blocks[i-1]);
   },"plain remove");
   if(media){
     const fields=row(item,"block-source");
     textField(fields,tr("媒体标题"),block,"title");
     pick(fields,block.type,doc?tr("选择项目文件"):tr("替换文件"),i,block);
     const field=doc&&!block.base64?textField(item,tr("媒体文件路径"),block,"path"):null;
     if(field){
       field.oninput=()=>{block.path=field.value.replaceAll("\\","/");};
       field.onchange=()=>{field.value=block.path;};
     }else el(item,"small","",block.path);
     mediaPreview(item,field,block,course.workshopSamples===true);
   }else{
     const fields=el(item,"div","editor-fields section-fields");
     choiceField(fields,tr("内容类型"),[["text",tr("正文")],["dialogue",tr("对话")],["code",tr("代码")],["diagram",tr("图示")],["reading",tr("阅读")]],block.type,v=>block.type=v);
     textField(fields,tr("段落标题"),block,"title");
     if(doc&&block.path!==undefined){
       const field=textField(item,tr("课文文件路径"),block,"path");
       lessonEditor(item,field,doc.readOnly);item.append(field.parentElement);
     }else{
       const body=textField(item,tr("内容"),block,"body","textarea");
       body.className="editor-text";
       const warning=el(item,"small","block-warning",tr("正文为空，请填写内容或移除该段落。"));
       const check=()=>{warning.hidden=!!body.value.trim();body.setAttribute("aria-invalid",String(!warning.hidden));};
       body.addEventListener("input",check);check();
     }
     if(course.edition!=="student"){
       const notes=details(item,tr("本页讲师讲稿"));
       textField(notes,tr("仅教师端可见，投屏和学生版不显示"),block,"speakerNotes","textarea");
     }
   }
   if(!mediaOnly)insertion(card,i+1);
 });
 if(!blocks.length&&!mediaOnly)insertion(panels,0);
 if(!mediaOnly&&course.edition!=="student"){
   const extra=details(panels,tr("讲师资料"));
   for(const [key,name] of [["preparation",tr("备课与演示")],["recording",tr("录制脚本")]]){
     const field=input(extra,name,"",lesson.teaching?.[key]||"","textarea");
     field.oninput=()=>{(lesson.teaching??={})[key]=field.value;};
   }
 }
 if(selected){
   selected.parentElement.scrollIntoView({block:"nearest"});
   selected.querySelector('input:not([type=file]),textarea')?.focus({preventScroll:true});
 }
}
