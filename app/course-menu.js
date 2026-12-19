import {tr} from "./i18n.js";
import {el,btn,row,icon,dlg,notice} from "./ui.js";
import {courses,courseTitle,courseShelf,viewOnly,otherView,moveCourse,removeCourse,authorizeTeacher,exportCourse} from "./library.js";

let dismiss;
export function closeCourseMenu(){dismiss?.();}

function confirmRemoval(key){
 const {d,body}=dlg(tr("移除课程"),"course-removal",{showClose:false});
 el(body,"strong","",courseTitle(courses.get(key)));
 const message=key.startsWith("preview.")?tr("仅从学生端移除，可在「已移除」中恢复。教师端原稿不受影响。")
   :viewOnly(key)?tr("仅从当前端移除内置课程，可在「已移除」中恢复。")
   :otherView(key)?tr("将从本机教师端和学生端同时移除这套课件。请先确认已保留原稿或课包。")
   :tr("将移除本机课程副本。需要再次使用时，请重新导入原课包。");
 el(body,"p","",message);
 el(body,"p","muted",tr("学习进度、作答和笔记会保留。原文件和教室发布记录不受影响。"));
 const actions=row(body,"dialog-actions");
 const cancel=btn(actions,tr("取消"),()=>d.close());
 btn(actions,tr("确认移除"),()=>d.close("remove"),"danger","trash");
 cancel.focus();
 return new Promise(resolve=>d.addEventListener("close",()=>resolve(d.returnValue==="remove"),{once:true}));
}

export function courseMenu(node,anchor,key,teacher,{open,edit,refresh}){
 const more=el(anchor,"button","course-more");
 more.type="button";more.append(icon("more"));
 more.title=tr("课程操作");
 more.setAttribute("aria-label",more.title);
 more.setAttribute("aria-haspopup","menu");
 more.setAttribute("aria-expanded","false");

 function show(event){
   const context=event.type==="contextmenu";
   if(context&&event.target.closest("textarea,input,select"))return;
   event.preventDefault();
   const toggling=more.getAttribute("aria-expanded")==="true"&&!context;
   closeCourseMenu();
   if(toggling)return;
   const menu=el(document.body,"div","course-menu");
   menu.setAttribute("role","menu");
   menu.setAttribute("aria-label",courseTitle(courses.get(key)));
   more.setAttribute("aria-expanded","true");
   const events=new AbortController();
   const {signal}=events;
   function close(focus=false){
     events.abort();menu.remove();
     more.setAttribute("aria-expanded","false");
     dismiss=null;
     if(focus)more.focus({preventScroll:true});
   }
   dismiss=close;
   const items=[];
   function action(label,symbol,fn,cls=""){
     const entry=btn(menu,label,()=>{close(true);return fn();},cls,symbol);
     entry.setAttribute("role","menuitem");entry.tabIndex=-1;items.push(entry);
   }
   const status=courseShelf(key,teacher);
   if(open)action(tr("查看课件"),"book",open);
   if(edit)action(tr("编辑课程"),"edit",edit);
   action(tr("加密导出课件"),"down",()=>exportCourse(key));
   const restore=status!=="active";
   action(restore?tr("恢复课程"):tr("归档课程"),restore?"restore":"archive",async()=>{
     await moveCourse(key,teacher,restore?"active":"archived");
     refresh();
     notice(restore?tr("课程已恢复"):tr("课程已归档，可在「我的课程 → 已归档」中恢复。"));
   });
   if(status!=="removed"){
     el(menu,"hr");
     action(tr("移除课程"),"trash",async()=>{
       if(!await authorizeTeacher(key)||!await confirmRemoval(key))return;
       await removeCourse(key,teacher);
       refresh();notice(tr("课程已移除，学习记录已保留。"));
     },"remove-course");
   }

   const r=more.getBoundingClientRect(),w=menu.offsetWidth,h=menu.offsetHeight;
   const pointer=context&&(event.clientX||event.clientY);
   const x=pointer?event.clientX:r.right-w;
   const y=pointer?event.clientY:r.bottom+5;
   const above=pointer?event.clientY-h:r.top-h-5;
   menu.style.left=Math.max(8,Math.min(x,innerWidth-w-8))+"px";
   menu.style.top=Math.max(8,y+h+8<=innerHeight?y:above)+"px";
   items[0].focus({preventScroll:true});
   document.addEventListener("pointerdown",e=>{
     if(!menu.contains(e.target)&&!more.contains(e.target))close();
   },{capture:true,signal});
   document.addEventListener("focusin",e=>{
     if(!menu.contains(e.target)&&!more.contains(e.target))close();
   },{signal});
   const width=innerWidth,height=innerHeight;
   window.addEventListener("resize",()=>{if(innerWidth!==width||innerHeight!==height)close();},{signal});
   window.addEventListener("blur",()=>close(),{signal});
   window.addEventListener("scroll",e=>{
     if(menu.contains(e.target))return;
     // A pending scroll event may arrive after the menu has already opened.
     const now=more.getBoundingClientRect();
     if(now.top!==r.top||now.left!==r.left||node.contains(e.target))close();
   },{capture:true,signal});
   menu.oncontextmenu=e=>e.preventDefault();
   menu.onkeydown=e=>{
     const i=items.indexOf(document.activeElement);
     if(e.key==="Tab"){close(true);return;}
     if(e.key==="Escape"){e.preventDefault();close(true);return;}
     const next={ArrowDown:(i+1)%items.length,ArrowUp:(i+items.length-1)%items.length,Home:0,End:items.length-1}[e.key];
     if(next!=null){e.preventDefault();items[next].focus();}
   };
 }
 more.onclick=show;
 for(const target of node.contains(more)?[node]:[node,more]){
   target.oncontextmenu=show;
   target.addEventListener("keydown",e=>{
     if((e.key==="ContextMenu"||e.shiftKey&&e.key==="F10")&&!e.target.closest("input,textarea,select"))show(e);
   });
 }
}
